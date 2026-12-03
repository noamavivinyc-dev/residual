import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import atlas
from storage import Store

PLAN={'title':'Local priorities','intro':'Tell us about your experience.',
      'questions':[{'text':'Which issue matters most to you?','options':['Housing','Transport','Something else','Not sure']},
                   {'text':'How often does this affect you?','options':['Daily','Weekly','Rarely','Never']}],
      'open_question':'What practical change would help?'}
SID='00000000-0000-4000-8000-000000000001'
CID='00000000-0000-4000-8000-000000000002'
URL='https://flashpointopinions.com/'+SID
def receipt(data):return {'structuredContent':{'result':data},'content':[{'type':'text','text':json.dumps(data)}]}

class AtlasTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  self.store=Store(Path(self.tmp.name)/'w.sqlite3')
  self.s=atlas.create(self.store,atlas.DEFAULT_CITIES,'Which local problem should we address first?',2.4)
 def questionnaire(self):
  with patch.object(atlas,'model',return_value=PLAN):self.s['questionnaire']=atlas.plan(self.s)
 def test_city_validation_and_idempotency(self):
  with self.assertRaises(ValueError):atlas.create(self.store,['unknown','unknown'],'Some local prompt',2)
  with self.assertRaises(ValueError):atlas.create(self.store,atlas.DEFAULT_CITIES,'tiny',2)
  a=atlas.create(self.store,atlas.DEFAULT_CITIES,'Some local prompt',2,'request-12345')
  b=atlas.create(self.store,atlas.DEFAULT_CITIES,'Some local prompt',2,'request-12345')
  self.assertEqual(a['id'],b['id'])
 def test_real_launch_keeps_one_shared_questionnaire(self):
  calls=[]
  def fake(store,s,key,args):
   calls.append((key,args))
   if key=='build':return receipt({'survey_id':SID,'conversation_id':CID,'status':'draft'})
   if key=='publish_0':return receipt({'status':'needs_confirmation'})
   return receipt({'status':'active','public_url':URL})
  with patch.object(atlas,'model',return_value=PLAN),patch.object(atlas,'paid',side_effect=fake):atlas.launch(self.store,self.s)
  self.assertEqual(self.s['public_url'],URL)
  self.assertEqual([c[0] for c in calls],['build','publish_0','publish_1'])
  self.assertEqual(self.s['questionnaire']['questions'][0]['label'],'CITY')
  self.assertEqual(self.s['questionnaire']['questions'][0]['options']['1'],'Amherst')
  self.assertEqual(self.s['questionnaire']['questions'][0]['options']['2'],'Belchertown')
  with patch.object(atlas,'paid',side_effect=AssertionError('Would duplicate a paid call')):atlas.launch(self.store,self.s)
 def test_grouping_is_self_reported_and_excludes_both_neither(self):
  self.questionnaire()
  self.s['rows']=[{'id':str(i),'answers':{'CITY':c,'Q1':a,'Q2':'2'}} for i,(c,a) in enumerate([('1','1'),('1','2'),('2','2'),('3','1'),('4','1')])]
  a=atlas.analyze(self.s)
  self.assertEqual([g['n'] for g in a['groups']],[2,1]);self.assertEqual(a['other'],2)
  self.assertEqual(a['questions'][0]['groups'][0]['pct']['1'],50)
 def test_real_read_rejects_synthetic_and_preserves_previous_rows(self):
  self.questionnaire();self.s.update(public_url=URL,survey_id=SID,rows=[{'id':'old','answers':{'CITY':'1'}}])
  with patch.object(atlas,'paid',return_value=receipt({'rows':[{'response_id':'bad','source':'synthetic','answers':{'CITY':'1','Q1':'1'}}]})):
   with self.assertRaises(ValueError):atlas.read(self.store,self.s)
  self.assertEqual(self.s['rows'][0]['id'],'old')
 def test_unparseable_read_does_not_erase_data(self):
  self.questionnaire();self.s.update(public_url=URL,survey_id=SID,rows=[{'id':'old','answers':{'CITY':'1'}}])
  with patch.object(atlas,'paid',return_value=receipt({'final_text':'There are several answers.'})):
   with self.assertRaises(ValueError):atlas.read(self.store,self.s)
  self.assertEqual(len(self.s['rows']),1)
 def test_explicit_empty_read_is_honest(self):
  self.questionnaire();self.s.update(public_url=URL,survey_id=SID)
  with patch.object(atlas,'paid',return_value=receipt({'response_count':0,'rows':[]})):atlas.read(self.store,self.s)
  self.assertEqual(self.s['analysis']['total'],0)
  self.assertEqual(self.s['analysis']['questions'][0]['groups'][0]['pct']['1'],None)
 def test_public_does_not_export_responses_or_receipts(self):
  self.s['receipts']={'x':{'private':'internal'}};self.s['rows']=[{'id':'private','answers':{'WHY':'private words'}}]
  out=atlas.public(self.s)
  self.assertNotIn('rows',out);self.assertNotIn('receipts',out)
 def test_share_link_rejects_untrusted_destination(self):
  self.assertIsNone(atlas.url_from(receipt({'public_url':'https://evil.example/survey'})))
  self.assertEqual(atlas.url_from(receipt({'public_url':URL})),URL)

if __name__=='__main__':unittest.main()
