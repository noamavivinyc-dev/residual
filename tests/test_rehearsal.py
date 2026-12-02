"""Solo demos must preserve the boundary between fictional and human evidence."""
import tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from engine import DEMO,replay,experiment
from storage import Store
from rehearsal import validate_responses,perform

class RehearsalTests(unittest.TestCase):
    def fixture(self):
        return {'label':'SYNTHETIC REHEARSAL — not human feedback','provenance':'synthetic_local_model',
                'responses':[],'counts':{'A':{'n':6,'yes':2},'B':{'n':6,'yes':3}},
                'analysis':{'decision':'Rehearsal only — no real-world demand conclusion.'},'phase':'responses_ready'}
    def test_invalid_assignments_duplicate_people_and_nonbinary_answers_are_rejected(self):
        people=[{'id':'S1','arm':'A'},{'id':'S2','arm':'B'}]
        valid=[{'id':'S1','arm':'A','yes':False},{'id':'S2','arm':'B','yes':True}]
        self.assertEqual(len(validate_responses({'responses':valid},people)),2)
        for rows in ([valid[0],valid[0]],[{**valid[0],'arm':'B'},valid[1]],[{**valid[0],'yes':1},valid[1]],valid[:1]):
            with self.assertRaises(ValueError):validate_responses({'responses':rows},people)
    def test_rehearsal_preserves_live_data_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db')
            study={'response_count':0,'published':True,'survey_id':'real-survey','history':[]}
            store.put('session',{'adaptive':replay(),'experiment':{'plan':experiment(DEMO,replay()['ideas'][0])},'study':study,'analysis':None},'session')
            with patch('rehearsal.generate',return_value=self.fixture()) as generate,patch('rehearsal.adapt',return_value={'question':'What would humans need to trust?','questions':['Neutral question?']}) as adapt:
                first=perform(store,'session',False);second=perform(store,'session',False)
            generate.assert_called_once();adapt.assert_called_once();self.assertEqual(first,second)
            saved=store.get('session','session');self.assertEqual(saved['study'],study);self.assertIsNone(saved['analysis'])
    def test_provider_failure_preserves_the_generated_rehearsal(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');store.put('session',{'adaptive':replay(),'experiment':{'plan':experiment(DEMO,replay()['ideas'][0])}},'session')
            async def fail(args):raise RuntimeError('fixture provider failure')
            with patch('rehearsal.generate',return_value=self.fixture()),patch('rehearsal.adapt',return_value={'question':'Next?','questions':['Why?']}),patch('rehearsal.call',fail):
                result=perform(store,'session',True)
            self.assertEqual(result['phase'],'draft_unavailable');self.assertEqual(store.get('session','session')['rehearsal']['provenance'],'synthetic_local_model')
    def test_partial_rehearsal_resumes_without_regenerating_answers(self):
        with tempfile.TemporaryDirectory() as folder:
            store=Store(Path(folder)/'db');store.put('session',{'adaptive':replay(),'experiment':{'plan':experiment(DEMO,replay()['ideas'][0])},'rehearsal':self.fixture()},'session')
            with patch('rehearsal.generate') as generate,patch('rehearsal.adapt',return_value={'question':'Next?','questions':['Why?']}):
                result=perform(store,'session',False)
            generate.assert_not_called();self.assertEqual(result['phase'],'followup_prepared')

if __name__=='__main__':unittest.main()
