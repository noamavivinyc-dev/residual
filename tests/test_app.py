"""Regression tests for durable workflows, partial failures and local request boundaries."""
import asyncio, json, os, tempfile, threading, time, unittest, urllib.request, urllib.error
from pathlib import Path
from unittest.mock import patch, AsyncMock, MagicMock
from contextlib import asynccontextmanager
from http.server import ThreadingHTTPServer
import server
from engine import DEMO, replay, experiment
from storage import Store
from settings import load_env

class AppTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.original_store=server.STORE
        server.STORE=Store(Path(self.temp.name)/'workspace.sqlite3')
        self.env_patch=patch('server.load_env');self.env_patch.start()
        self.config_patch=patch('server.configuration',return_value={'live':False,'flashpoint':False,'credentials':{},'mcp_sdk':True});self.config_patch.start()
        self.http=ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        self.thread=threading.Thread(target=self.http.serve_forever,daemon=True);self.thread.start()
        self.url='http://127.0.0.1:'+str(self.http.server_address[1])
    def tearDown(self):
        self.http.shutdown();self.http.server_close();self.thread.join()
        self.env_patch.stop();self.config_patch.stop()
        server.STORE=self.original_store;self.temp.cleanup()
    def post(self,path,obj,headers=None):
        req=urllib.request.Request(self.url+path,data=json.dumps(obj).encode(),headers={'Content-Type':'application/json',**(headers or {})})
        with urllib.request.urlopen(req,timeout=10) as r:return json.load(r)
    def get(self,path):
        with urllib.request.urlopen(self.url+path,timeout=10) as r:return json.load(r)
    def test_complete_durable_workflow(self):
        job=self.post('/api/jobs',{'question':DEMO,'mode':'replay','budget':6,'compare':True})['job_id']
        deadline=time.monotonic()+5
        while True:
            result=self.get('/api/jobs/'+job)
            if result['status'] in ('complete','failed'):break
            self.assertLess(time.monotonic(),deadline);time.sleep(.01)
        self.assertEqual(result['status'],'complete')
        id=result['session_id'];s=self.get('/api/sessions/'+id)
        self.assertEqual(s['adaptive']['used'],s['baseline']['used'])
        idea=next(i for i in s['adaptive']['ideas'] if i['title']=='The garment fit record')
        plan=self.post('/api/experiment',{'question':DEMO,'idea':idea,'session_id':id})['plan']
        decision=self.post('/api/analyze',{'experiment_id':plan['experiment_id'],'session_id':id,'counts':{'A':{'n':300,'yes':60},'B':{'n':300,'yes':108}},'provenance':'simulation'})
        # A new connection/store instance simulates a restarted process. Drop all volatile plan state.
        server.STORE=Store(Path(self.temp.name)/'workspace.sqlite3');server.PLANS.clear()
        restored=self.get('/api/sessions/'+id)
        self.assertEqual(restored['analysis'],decision)
        self.assertEqual(server.get_plan(plan['experiment_id']),plan)
        self.assertEqual(self.get('/api/sessions')[0]['id'],id)
        self.assertIn('Rehearsal',restored['analysis']['decision'])
        # Changing preregistration invalidates the old result and receipt.
        self.post('/api/experiment',{'question':DEMO,'idea':idea,'session_id':id,'lift':.05})
        self.assertIsNone(self.get('/api/sessions/'+id)['analysis'])
    def test_partial_failure_preserves_adaptive(self):
        adaptive=replay()
        with patch('server.replay',side_effect=[adaptive,RuntimeError('provider failure')]):
            job=self.post('/api/jobs',{'question':DEMO})['job_id']
            deadline=time.monotonic()+5
            while True:
                result=self.get('/api/jobs/'+job)
                if result['status'] in ('complete','failed'):break
                self.assertLess(time.monotonic(),deadline);time.sleep(.01)
        self.assertEqual(result['status'],'complete')
        s=self.get('/api/sessions/'+result['session_id'])
        self.assertEqual(s['adaptive'],adaptive);self.assertIsNone(s['baseline']);self.assertIn('preserved',s['warning'])
    def test_invalid_payloads_are_client_errors(self):
        for payload in [[],None,{'budget':True},{'budget':1.5},{'mode':'live'},{'strategy':'invented'},{'question':'Different brief'}]:
            with self.subTest(payload=payload),self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/jobs',payload)
            self.assertEqual(err.exception.code,400)
    def test_non_finite_json_rejected(self):
        with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/experiment',{'baseline':float('nan')})
        self.assertEqual(err.exception.code,400)
    def test_origin_and_host_boundaries(self):
        for headers in [{'Origin':'https://unrelated.example'},{'Host':'unrelated.example'}]:
            with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/run',{},headers)
            self.assertEqual(err.exception.code,403)
    def test_static_assets_and_private_paths(self):
        for path in ['/app.js','/style.css','/assets/geist-sans.woff2']:
            with urllib.request.urlopen(self.url+path) as r:
                self.assertEqual(r.status,200);self.assertIn("script-src 'self'",r.headers['Content-Security-Policy'])
        for path in ['/.env','/data/workspace.sqlite3','/assets/../../.env']:
            with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(self.url+path)
            self.assertEqual(err.exception.code,404)
    def test_analysis_errors(self):
        p=experiment(DEMO,replay()['ideas'][0]);server.STORE.put('plan',p,p['experiment_id'])
        for counts,note in [({'A':{'n':5,'yes':6},'B':{'n':5,'yes':1}},'source'),({'A':{'n':5,'yes':2},'B':{'n':5,'yes':1}},'')]:
            with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/analyze',{'experiment_id':p['experiment_id'],'counts':counts,'provenance':'human_reported','source_note':note})
            self.assertEqual(err.exception.code,400)
    def test_fieldwork_runs_in_background_and_saves_to_its_discovery(self):
        p=experiment(DEMO,replay()['ideas'][0])
        server.STORE.put('session',{'adaptive':replay(),'experiment':{'plan':p}},'fieldwork-session')
        def provider(store,session_id,action,on_phase):
            on_phase('Reading actual responses')
            s=store.get('session',session_id);s['study']={'phase':'waiting_for_responses','response_count':0,'history':[]};store.put('session',s,session_id)
        with patch('server.configuration',return_value={'flashpoint':True}),patch('server.perform_study',provider):
            job=self.post('/api/study',{'session_id':'fieldwork-session','action':'review','approve':True})['job_id']
            deadline=time.monotonic()+5
            while True:
                result=self.get('/api/jobs/'+job)
                if result['status'] in ('complete','failed'):break
                self.assertLess(time.monotonic(),deadline);time.sleep(.01)
        self.assertEqual(result['status'],'complete')
        self.assertEqual(self.get('/api/sessions/fieldwork-session')['study']['response_count'],0)
    def test_fieldwork_requires_review_and_known_action(self):
        for payload in ({'action':'draft'},{'action':'email-everyone','approve':True}):
            with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/study',payload)
            self.assertEqual(err.exception.code,400)
    def test_editorial_mission_requires_scope_and_restores_evidence(self):
        with self.assertRaises(urllib.error.HTTPError) as err:self.post('/api/missions',{'objective':'A local editorial goal'})
        self.assertEqual(err.exception.code,400)
        mission={'id':'editorial','objective':'A local editorial goal','status':'complete','stage':'edition','receipts':{},'events':[],'waves':[]}
        server.STORE.put('mission',mission,'editorial')
        restored=self.get('/api/missions/editorial');self.assertEqual(restored['objective'],mission['objective'])
        self.assertEqual(self.get('/api/missions')[0]['id'],'editorial')
        self.assertEqual(self.get('/api/missions/editorial/export')['status'],'complete')
    def test_recorded_editorial_demo_runs_offline_and_exports_a_portable_edition(self):
        self.assertEqual(self.get('/api/missions')[0]['id'],'demo')
        m=self.get('/api/missions/demo');self.assertTrue(m['recorded'])
        self.assertEqual([w['summary']['n'] for w in m['waves']],[8,8])
        self.assertEqual(m['decision']['branch'],'inconclusive')
        with urllib.request.urlopen(self.url+'/edition/demo/download') as r:
            page=r.read().decode();self.assertIn('attachment',r.headers['Content-Disposition'])
            self.assertIn('<style>',page);self.assertNotIn('href="/edition.css"',page)
            self.assertIn('id="response-'+m['waves'][1]['rows'][0]['id']+'"',page)
            self.assertIn('NOT REPORTED NEWS',page)

class ConfigurationTests(unittest.TestCase):
    def test_env_is_allowlisted_not_executed(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{},clear=True),patch('settings.SHELL_KEYS',set()):
            p=Path(folder)/'.env';p.write_text('ANTHROPIC_MODEL="event-model"\nUNRELATED=ignored\nTAVILY_API_KEY=$(echo never-execute)\n')
            load_env(p)
            self.assertEqual(os.environ['ANTHROPIC_MODEL'],'event-model');self.assertNotIn('UNRELATED',os.environ)
            self.assertEqual(os.environ['TAVILY_API_KEY'],'$(echo never-execute)')
            p.write_text('');load_env(p);self.assertNotIn('TAVILY_API_KEY',os.environ)
    def test_shell_settings_take_precedence(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{'ANTHROPIC_MODEL':'shell-model'}),patch('settings.SHELL_KEYS',{'ANTHROPIC_MODEL'}):
            p=Path(folder)/'.env';p.write_text('ANTHROPIC_MODEL=file-model');load_env(p)
            self.assertEqual(os.environ['ANTHROPIC_MODEL'],'shell-model')
    def test_no_credentials_does_not_contact_providers(self):
        from integrations import check_connections
        with patch.dict(os.environ,{},clear=True),patch('urllib.request.urlopen') as network:
            result=check_connections();network.assert_not_called()
            self.assertTrue(all(r['status']=='missing' for r in result.values()))

class AdapterTests(unittest.TestCase):
    def test_flashpoint_sdk_handshake_and_single_draft_call(self):
        try:import mcp
        except ImportError:self.skipTest('Optional MCP SDK is not installed')
        from flashpoint import submit, ENDPOINT
        session=MagicMock();session.initialize=AsyncMock();session.call_tool=AsyncMock()
        session.call_tool.return_value=MagicMock();session.call_tool.return_value.model_dump.return_value={'isError':False,'content':[{'type':'text','text':'fixture draft receipt'}]}
        @asynccontextmanager
        async def transport(*args,**kwargs):
            self.assertEqual(args[0],ENDPOINT)
            self.assertEqual(kwargs['headers'],{'Authorization':'Bearer fixture-token'})
            yield ('read','write',None)
        @asynccontextmanager
        async def client(*args,**kwargs):yield session
        with patch('mcp.client.streamable_http.streamablehttp_client',transport),patch('mcp.ClientSession',client):
            plan=experiment(DEMO,replay()['ideas'][0]);r=asyncio.run(submit(plan,'fixture-token'))
        session.initialize.assert_awaited_once();session.call_tool.assert_awaited_once()
        args=session.call_tool.await_args.args
        self.assertEqual(args[0],'tool_survey');self.assertIn('UNPUBLISHED DRAFT',args[1]['brief'])
        self.assertFalse(r['isError'])
    def test_research_wire_contracts(self):
        import engine
        with patch.dict(os.environ,{'ANTHROPIC_API_KEY':'fixture','ANTHROPIC_MODEL':'fixture-model','TAVILY_API_KEY':'fixture'}),patch('engine.http_json') as transport:
            transport.return_value={'content':[{'type':'text','text':'{"candidates":[]}'}]}
            self.assertEqual(engine.model('fixture prompt'),{'candidates':[]})
            url,payload,headers=transport.call_args.args
            self.assertEqual(url,'https://api.anthropic.com/v1/messages');self.assertEqual(payload['model'],'fixture-model');self.assertEqual(headers['x-api-key'],'fixture')
            transport.return_value={'results':[{'url':'https://example.org','title':'Source','content':'Search excerpt'},{'url':'javascript:alert(1)','content':'Unsafe source'}]}
            self.assertEqual(len(engine.search('fixture query')),1)
            self.assertEqual(transport.call_args.args[2]['Authorization'],'Bearer fixture')


class SessionIntegrityTests(unittest.TestCase):
    def test_results_cannot_attach_to_another_experiment(self):
        with tempfile.TemporaryDirectory() as folder,patch('server.STORE',Store(Path(folder)/'workspace.sqlite3')):
            server.STORE.put('session',{'adaptive':replay(),'experiment':{'plan':{'experiment_id':'one'}}},'session')
            with self.assertRaises(ValueError):server.session_for_plan('session','two')
    def test_empty_session_is_optional_for_cli_compatibility(self):
        self.assertIsNone(server.session_for_plan(None,'plan'))

if __name__=='__main__':unittest.main()
