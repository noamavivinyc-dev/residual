import unittest,threading,json,urllib.request,urllib.error,tempfile
import server
from storage import Store
from http.server import ThreadingHTTPServer
from server import Handler
from engine import DEMO
class HttpTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory();cls.old_store=server.STORE;server.STORE=Store(cls.temp.name+'/workspace.sqlite3')
  cls.server=ThreadingHTTPServer(('127.0.0.1',0),Handler);cls.url='http://127.0.0.1:'+str(cls.server.server_address[1]);cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()
 @classmethod
 def tearDownClass(cls):cls.server.shutdown();cls.server.server_close();cls.thread.join();server.STORE=cls.old_store;cls.temp.cleanup()
 def get(self,path):
  with urllib.request.urlopen(self.url+path,timeout=5) as r:return r.read()
 def post(self,path,obj):
  req=urllib.request.Request(self.url+path,data=json.dumps(obj).encode(),headers={'Content-Type':'application/json'});
  with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
 def test_home_config(self):
  self.assertIn(b'Legwork',self.get('/'));self.assertIn(b'Residual',self.get('/residual'));self.assertIn(b'The Missing Edition',self.get('/missing-edition'));self.assertIn(b'Close the loop',self.get('/studio'));self.assertEqual(json.loads(self.get('/api/config'))['demo'],DEMO)
 def test_workflow(self):
  r=self.post('/api/run',{'mode':'replay','question':DEMO,'budget':6,'strategy':'adaptive'});b=self.post('/api/run',{'mode':'replay','question':DEMO,'budget':6,'strategy':'baseline'});self.assertEqual(r['used'],b['used']);idea=next(i for i in r['ideas'] if i['title']=='The garment fit record');p=self.post('/api/experiment',{'question':DEMO,'idea':idea})['plan'];a=self.post('/api/analyze',{'experiment_id':p['experiment_id'],'counts':{'A':{'n':300,'yes':60},'B':{'n':300,'yes':108}},'provenance':'simulation'});self.assertIn('Rehearsal',a['decision']);self.assertAlmostEqual(a['absolute_lift'],.16)
 def test_flashpoint_requires_approval(self):
  with self.assertRaises(urllib.error.HTTPError) as e:self.post('/api/flashpoint',{'experiment_id':'invalid'})
  self.assertEqual(e.exception.code,400)
 def test_unknown_experiment(self):
  with self.assertRaises(urllib.error.HTTPError) as e:self.post('/api/analyze',{'experiment_id':'invalid'})
  self.assertEqual(e.exception.code,400)
 def test_legwork_stage(self):
  page=self.get('/legwork/abc123/stage');self.assertIn(b'/stage.js',page);self.assertIn(b'/stage.css',page);self.assertNotIn(b'<script>',page)
  self.assertIn(b'one paid Flashpoint read',self.get('/stage.js'));self.assertIn(b'.composer',self.get('/stage.css'))
 def test_legwork_demo_is_the_front_door(self):
  # The demo plays at / and at /legwork/<id>; the working pages moved to /assignments and /legwork/<id>/story.
  for path in ('/','/legwork/abc123'):
   page=self.get(path);self.assertIn(b'/stage.js',page);self.assertIn(b'id="messages"',page);self.assertIn(b'id="approve"',page)
  for path in ('/assignments','/legwork/abc123/story','/legwork/abc123/room'):self.assertIn(b'/legwork.js',self.get(path))

 def test_legwork_scan(self):
  page=self.get('/legwork/abc123/scan');self.assertIn(b'/scan.js',page);self.assertIn(b'/scan.css',page);self.assertNotIn(b'<script>',page)
  self.assertIn(b'flashpointopinions',self.get('/scan.js'));self.assertIn(b'.sc-btn',self.get('/scan.css'))
