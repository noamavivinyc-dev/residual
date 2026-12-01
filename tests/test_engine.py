import unittest
from unittest.mock import patch
from engine import *
from validation import analyze, power_n, wilson
from flashpoint import request
class EngineTests(unittest.TestCase):
 def test_budget_unique(self):
  for strategy in ('baseline','adaptive'):
   for budget in range(1,11):
    r=replay(budget=budget,strategy=strategy);self.assertEqual(r['used'],budget);self.assertEqual(len({e['id'] for e in r['evidence']}),budget)
 def test_citations_and_parents(self):
  for strategy in ('baseline','adaptive'):
   r=replay(strategy=strategy);ids={e['id'] for e in r['evidence']};past=set()
   for t in r['trace']:
    self.assertTrue(t['parent'] is None or t['parent'] in past);past.add(t['id'])
   for idea in r['ideas']:self.assertTrue(set(idea['evidence_ids'])<=ids)
 def test_case(self):
  a,b=replay(),replay(strategy='baseline');self.assertGreater(a['metrics']['domains'],b['metrics']['domains']);self.assertEqual(a['used'],b['used']);self.assertTrue(any(i['title']=='The garment fit record' for i in a['ideas']));self.assertTrue(any(i['status']=='counterevidence' for i in a['ideas']))
 def test_invalid(self):
  for kw in ({'budget':11},{'strategy':'bogus'},{'question':'other'}):
   with self.assertRaises(ValueError):replay(**kw)
 def test_canonical(self):self.assertEqual(canonical('https://EXAMPLE.com/a/?utm_source=x#hello'),'https://example.com/a')
 def test_live_audit_and_budget(self):
  fake={'title':'Example','url':'https://example.com/','text':'Example excerpt','domain':'example.com','kind':'search excerpt'}
  answers=[{'candidates':[{'query':'first','expected_gain':.8}]},{'candidates':[{'query':'second','expected_gain':.8,'parent_id':'L1'}]},{'ideas':[{'title':'bad','status':'hypothesis','evidence_ids':['L9']},{'title':'good','claim':'hypothesis','evidence_ids':['L1'],'risk':'unverified','status':'hypothesis'}]},{'audits':[{'idea_id':'H1','verdict':'analogy only','reason':'not market evidence'}]}]
  with patch('engine.search',side_effect=lambda q:[dict(fake)]),patch('engine.model',side_effect=answers) as m:
   r=live('test',2);self.assertEqual(m.call_count,4);self.assertEqual(len(r['evidence']),1);self.assertEqual(len(r['ideas']),1);self.assertEqual(r['ideas'][0]['audit']['verdict'],'analogy only')
 def test_flashpoint_draft(self):
  p=experiment(DEMO,replay()['ideas'][0]);d=request(p);self.assertEqual(d['params']['name'],'tool_survey');self.assertIn('UNPUBLISHED DRAFT',d['params']['arguments']['brief']);self.assertIn('Do not publish',d['params']['arguments']['brief'])
class ValidationTests(unittest.TestCase):
 def setUp(self):self.p=experiment(DEMO,replay()['ideas'][0]);self.counts={'A':{'n':500,'yes':100},'B':{'n':500,'yes':180}}
 def test_power(self):self.assertEqual(power_n(.2,.1),294)
 def test_provenance(self):
  for mode in ('simulation','synthetic'):
   r=analyze(self.p,self.counts,mode,'test');self.assertIn('Rehearsal',r['decision']);self.assertAlmostEqual(r['absolute_lift'],.16)
 def test_source_required(self):
  with self.assertRaises(ValueError):analyze(self.p,self.counts,'human_reported')
 def test_human_positive(self):
  r=analyze(self.p,self.counts,'human_reported','hypothetical test fixture');self.assertIn('Advance',r['decision']);self.assertGreater(r['ci95'][0],0)
 def test_human_negative(self):
  r=analyze(self.p,{'A':{'n':500,'yes':100},'B':{'n':500,'yes':50}},'human_reported','test fixture');self.assertIn('Deprioritize',r['decision'])
 def test_small_sample(self):
  r=analyze(self.p,{'A':{'n':5,'yes':0},'B':{'n':5,'yes':5}},'human_reported','test fixture');self.assertIn('Insufficient',r['decision'])
 def test_bad_counts(self):
  for n,k in [(0,0),(1,2),(True,0),(10,1.5)]:
   with self.assertRaises(ValueError):analyze(self.p,{'A':{'n':n,'yes':k},'B':{'n':2,'yes':1}},'simulation')
 def test_boundaries(self):
  for k in (0,10):
   l,u=wilson(k,10);self.assertTrue(0<=l<=u<=1)
if __name__=='__main__':unittest.main()
