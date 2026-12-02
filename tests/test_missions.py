"""Two-wave autonomy, provider provenance, uncertainty selection and safe output."""
import copy, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from contextlib import asynccontextmanager
from storage import Store
from missions import create,run,extract_rows,summarize,rank_questions,edition_html,paid,panel,read_wave

SID1='11111111-1111-4111-8111-111111111111'
SID2='22222222-2222-4222-8222-222222222222'
def receipt(data):return {'isError':False,'structuredContent':data,'content':[]}
def rows(wave=1):return [{'response_id':'R'+str(wave)+'-'+str(i),'source':'synthetic','answers':{'Q1':str((i%3)+1) if wave==1 else '1','Q3':'I need a practical local service.'}} for i in range(8)]

class MissionTests(unittest.TestCase):
    def test_provider_literal_quotes_preserve_actual_answer_text(self):
        text='''```json
{"rows":[{"response_id":"R1","source":"synthetic","answers":{
  "Q1": "2",
  "Q3": "A stronger "what should I do?" angle."
}}]}
```'''
        data=extract_rows(receipt({'result':{'final_text':text}}))
        self.assertEqual(data[0]['answers']['Q3'],'A stronger "what should I do?" angle.')
        with self.assertRaises(ValueError):extract_rows(receipt({'result':{'final_text':text[:-12]}}))
    def test_library_panel_and_analytics_scope_are_distinct(self):
        with tempfile.TemporaryDirectory() as folder,patch('missions.budget',return_value={'reserved_usdc':'0'}):
            store=Store(Path(folder)/'db');m=create(store,'Find an overlooked reader need for a local newspaper.');m['stage']='wave_1'
            response=receipt({'panel_id':'library','run_result':{'result':{'analytics_scope':{'panel_id':'analytics','run_id':'run-12345678'}}}})
            with patch('missions.paid',return_value=response) as network:
                # paid() normally retains this receipt before panel() reads it.
                m['receipts']['panel_1']=response
                info=panel(store,m,'panel_1',SID1,m['objective'])
            self.assertEqual(info['library_panel_id'],'library');self.assertEqual(info['panel_id'],'analytics')
            with patch('missions.paid',return_value=receipt({'rows':rows()})) as network:
                read_wave(store,m,'results_1',{'survey_id':SID1},info)
                brief=network.call_args.args[3]['brief'];self.assertIn('panel analytics',brief);self.assertIn('run_id run-12345678',brief)
            m['waves']=[info];m['receipts']['panel_2']=response
            with patch('missions.paid',return_value=response) as network:
                panel(store,m,'panel_2',SID2,m['objective'])
                self.assertEqual(network.call_args.args[3]['panel_id'],'library')
    def test_synthetic_provenance_is_required_on_each_actual_row(self):
        self.assertEqual(len(extract_rows(receipt({'rows':rows()}))),8)
        for bad in ({'rows':[]},{'rows':[{'response_id':'R','source':'human','answers':{'Q1':'1'}}]},{'rows':[rows()[0],rows()[0]]}):
            with self.assertRaises(ValueError):extract_rows(receipt(bad))
    def test_summaries_keep_unknowns_and_do_not_invent_preferences(self):
        data=extract_rows(receipt({'rows':rows()}));data[0]['answers']['Q1']='unrecognized'
        s=summarize(data,1);self.assertEqual(s['uncoded'],1);self.assertEqual(sum(s['counts'].values()),7)
        with self.assertRaises(ValueError):summarize([{'id':'R','source':'synthetic','answers':{'Q1':'unknown'}}],2)
    def test_question_selection_requires_grounding_and_finite_scores(self):
        q={'question':'Would this help?','response_ids':['R1'],'p_yes':.5,'decision_impact':.8,'coverage_gap':.7}
        self.assertGreater(rank_questions([q],{'R1'})[0]['priority'],0)
        for bad in ({**q,'response_ids':['invented']},{**q,'p_yes':float('nan')}):
            with self.assertRaises(ValueError):rank_questions([bad],{'R1'})
    def test_payment_ceiling_is_checked_before_provider_call(self):
        with tempfile.TemporaryDirectory() as folder,patch('missions.budget',return_value={'reserved_usdc':'2'}):
            store=Store(Path(folder)/'db');m={'id':'id','start_reserved_usdc':'0','limit_usdc':2,'receipts':{}}
            with patch('missions.call') as network,self.assertRaisesRegex(ValueError,'ceiling'):paid(store,m,'new',{})
            network.assert_not_called()
    def test_full_mission_reuses_the_panel_and_commits_branches_before_second_wave(self):
        with tempfile.TemporaryDirectory() as folder,patch('missions.budget',return_value={'reserved_usdc':'0'}):
            store=Store(Path(folder)/'db');m=create(store,'Find an overlooked reader need for a local newspaper.')
            bets={'bets':[{'name':'Concept '+str(i),'promise':'A useful service','reader':'An underserved adult','sections':['One','Two','Three'],'risk':'Unvalidated','evidence_ids':['L1']} for i in range(3)]}
            adaptation={'learned':'A useful disagreement','dissent':'Do not erase the minority','revision':{'name':'Revised','promise':'Useful','sections':['One']},'questions':[{'question':'Would this specific change help?','p_yes':.5,'decision_impact':.8,'coverage_gap':.8,'response_ids':['R1-0'],'if_yes':'Build a service desk','if_no':'Keep exploring'}]}
            story={'headline':'A proposed service','standfirst':'An editorial proposal','section':'Service','response_ids':['R2-0']}
            edition={'masthead':'The Local Desk','deck':'A concept edition','lead':story,'stories':[copy.deepcopy(story) for _ in range(3)],'minority_corner':copy.deepcopy(story),'what_changed':'Added a service','next_human_test':'Ask actual readers'}
            survey_calls=[];panel_actions=[]
            async def fake_call(args,token=None,tool='tool_survey',timeout=620):
                if tool=='panel':
                    panel_actions.append(args)
                    return receipt({'job_id':'job-'+str(len(panel_actions)),'panel_id':'panel-1','status':'running'})
                if args.get('survey_id'):
                    wave=1 if args['survey_id']==SID1 else 2
                    return receipt({'rows':rows(wave)})
                survey_calls.append(args)
                if len(survey_calls)==2:
                    saved=store.get('mission',m['id']);self.assertIn('if_yes',saved['adaptation']['selected_question'])
                    self.assertIn('Would this specific change help?',args['brief'])
                return receipt({'survey_id':SID1 if len(survey_calls)==1 else SID2,'conversation_id':'conversation'})
            class Session:
                async def call_tool(self,tool,args):
                    class Result:
                        def model_dump(self,**kwargs):return receipt({'status':'completed','panel_id':'panel-1','job_id':args['job_id']})
                    return Result()
            @asynccontextmanager
            async def free_connection(**kwargs):yield Session()
            research={'evidence':[{'id':'L1','title':'Source','url':'https://example.org','text':'Evidence','domain':'example.org'}]}
            with patch('missions.live',return_value=research),patch('missions.model',side_effect=[bets,adaptation,edition]),patch('missions.call',fake_call),patch('missions.connection',free_connection):
                result=run(store,m['id'])
            self.assertEqual(result['status'],'complete',result.get('error'));self.assertEqual(len(result['waves']),2)
            self.assertEqual(panel_actions[0]['action'],'create_and_run');self.assertEqual(panel_actions[1]['action'],'run');self.assertEqual(panel_actions[1]['panel_id'],'panel-1')
            self.assertEqual(result['decision']['branch'],'if_yes');self.assertEqual(result['waves'][0]['summary']['n'],8)
            self.assertEqual(len(result['receipts']),8)
            # Completed missions restore without repeating paid/provider work.
            with patch('missions.call') as network:self.assertEqual(run(store,m['id'])['status'],'complete');network.assert_not_called()
    def test_edition_escapes_untrusted_headlines_and_marks_the_prototype(self):
        item={'headline':'<script>alert(1)</script>','standfirst':'A proposal','response_ids':['R1']}
        page=edition_html({'created_at':'2026-12-01','edition':{'masthead':'Paper','lead':item,'stories':[],'minority_corner':item}})
        self.assertNotIn('<script>',page);self.assertIn('&lt;script&gt;',page);self.assertIn('NOT REPORTED NEWS',page)

if __name__=='__main__':unittest.main()
