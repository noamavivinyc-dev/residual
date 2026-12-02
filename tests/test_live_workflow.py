"""Regressions for live citations, fieldwork continuity, and payment ceilings."""
import asyncio, json, os, tempfile, unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from storage import Store
from engine import anthropic_search, replay, experiment, DEMO
from study import receipt_fields, arguments_for, perform
from wallet import payment_policy, reserve_payment, budget, USDC

def receipt(obj,error=False):
    return {'isError':error,'structuredContent':{'conversation_id':'conversation-1','result':{'survey_id':'survey-1','final_text':'Audit complete.\n```json\n'+json.dumps(obj)+'\n```'}},'content':[]}

class LiveCitationTests(unittest.TestCase):
    def test_native_search_keeps_only_cited_http_sources(self):
        response={'content':[{'type':'web_search_tool_result','content':[{'url':'https://uncited.example','title':'Not evidence'}]},
            {'type':'text','text':'Digest','citations':[
                {'url':'https://source.example/a','title':'Primary','cited_text':'Actual excerpt.'},
                {'url':'https://source.example/a#section','title':'Duplicate','cited_text':'Second excerpt.'},
                {'url':'javascript:alert(1)','cited_text':'Unsafe'},
                {'url':'https://empty.example','title':'No excerpt'}]}]}
        with patch.dict(os.environ,{'ANTHROPIC_API_KEY':'fixture','ANTHROPIC_MODEL':'fixture'}),patch('engine.http_json',return_value=response) as transport:
            result=anthropic_search('fixture')
            self.assertEqual(len(result),1);self.assertEqual(result[0]['text'],'Actual excerpt. Second excerpt.')
            self.assertEqual(transport.call_args.args[1]['tools'][0]['max_uses'],1)
    def test_search_errors_are_not_silently_presented_as_evidence(self):
        with patch.dict(os.environ,{'ANTHROPIC_API_KEY':'fixture','ANTHROPIC_MODEL':'fixture'}),patch('engine.http_json',return_value={'content':[{'type':'web_search_tool_result','content':{'error_code':'unavailable'}}]}):
            with self.assertRaisesRegex(ValueError,'unavailable'):anthropic_search('fixture')

class FieldworkTests(unittest.TestCase):
    def session(self):
        return {'adaptive':replay(),'experiment':{'plan':experiment(DEMO,replay()['ideas'][0])},
                'study':{'conversation_id':'conversation-1','survey_id':'survey-1','history':[],'phase':'draft_received'}}
    def test_provider_json_inside_prose_retains_authoritative_conversation(self):
        result=receipt_fields(receipt({'conversation_id':'not_exposed_by_platform','design_verified':True,'status':'draft','response_count':0}))
        self.assertEqual(result['conversation_id'],'conversation-1');self.assertIs(result['design_verified'],True)
        self.assertEqual(result['response_count'],0);self.assertEqual(result['status'],'draft')
    def test_publication_requires_verified_design(self):
        s=self.session()
        with self.assertRaisesRegex(ValueError,'design'):arguments_for('publish',s)
        s['study']['design_verified']=True
        self.assertEqual(arguments_for('publish',s)['survey_id'],'survey-1')
        self.assertIn('Do not email',arguments_for('publish',s)['brief'])
    def test_waiting_does_not_create_results_or_a_followup(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');store.put('session',self.session(),'session')
            async def fake_call(args):
                self.assertEqual(args['conversation_id'],'conversation-1')
                self.assertIn('actual collected response',args['brief'])
                return receipt({'response_count':0,'status':'waiting'})
            with patch('study.call',fake_call):result=perform(store,'session','review')
            self.assertEqual(result['phase'],'waiting_for_responses');self.assertNotIn('followup_survey_id',result)
            self.assertEqual(len(store.get('session','session')['study']['history']),1)
    def test_advancing_a_wave_preserves_history_and_requires_new_qa(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');s=self.session();s['study'].update(design_verified=True,followup_survey_id='survey-2',response_count=5,public_url='https://app.flashpoint.ai/s/one')
            store.put('session',s,'session')
            with patch('study.call') as network:r=perform(store,'session','advance');network.assert_not_called()
            self.assertEqual(r['survey_id'],'survey-2');self.assertFalse(r['design_verified']);self.assertNotIn('public_url',r)
            self.assertEqual(r['previous_waves'][0]['response_count'],5)
    def test_rejects_external_response_links_and_untyped_counts(self):
        r=receipt_fields(receipt({'public_url':'https://flashpoint.ai.evil.example/?token=secret','response_count':True}))
        self.assertNotIn('public_url',r);self.assertNotIn('response_count',r)
    def test_official_response_runner_link_is_preserved(self):
        url='https://flashpointopinions.com/survey-1'
        self.assertEqual(receipt_fields(receipt({'public_url':url}))['public_url'],url)
    def test_followup_response_cannot_replace_the_current_wave_implicitly(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');store.put('session',self.session(),'session')
            result=receipt({'followup_survey_id':'survey-2','response_count':3})
            result['structuredContent']['result']['survey_id']='survey-2'
            async def fake_call(args):return result
            with patch('study.call',fake_call):s=perform(store,'session','review')
            self.assertEqual(s['survey_id'],'survey-1');self.assertEqual(s['followup_survey_id'],'survey-2')
    def test_response_review_does_not_reopen_publication(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');s=self.session();s['study'].update(published=True,phase='waiting_for_responses')
            store.put('session',s,'session')
            with self.assertRaisesRegex(ValueError,'already published'):perform(store,'session','publish')

class PaymentTests(unittest.TestCase):
    def requirement(self,amount=500000,network='eip155:8453',asset=USDC):
        return SimpleNamespace(network=network,scheme='exact',asset=asset,pay_to='0xrecipient',get_amount=lambda:str(amount))
    def test_only_capped_base_usdc_authorizations_are_allowed(self):
        for requirement in [self.requirement(600001),self.requirement(network='eip155:1'),self.requirement(asset='other'),self.requirement(0)]:
            self.assertEqual(payment_policy(2,[requirement]),[])
        self.assertEqual(len(payment_policy(1,[self.requirement(network='base')])),1)
    def test_budget_survives_restarts_and_refuses_overrun_before_signing(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{'SIDEWAYS_DATA_DIR':folder,'FLASHPOINT_MAX_USDC':'1'}):
            context=SimpleNamespace(selected_requirements=self.requirement())
            self.assertIsNone(asyncio.run(reserve_payment(context)))
            self.assertIsNone(asyncio.run(reserve_payment(context)))
            self.assertIsNotNone(asyncio.run(reserve_payment(context)))
            self.assertEqual(budget()['authorizations'],2);self.assertEqual(budget()['remaining_usdc'],'0')
            self.assertEqual(Path(folder,'wallet-payments.jsonl').stat().st_mode & 0o777,0o600)

if __name__=='__main__':unittest.main()
