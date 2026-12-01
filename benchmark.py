"""Reproducible curated case replay, not an independent generalization benchmark."""
import json
from pathlib import Path
from engine import replay,experiment,DEMO
from validation import analyze
from flashpoint import request
ROOT=Path(__file__).parent
if __name__=='__main__':
 a=replay();b=replay(strategy='baseline');i=next(i for i in a['ideas'] if i['title']=='The garment fit record');p=experiment(DEMO,i)
 simulated=analyze(p,{'A':{'n':300,'yes':60},'B':{'n':300,'yes':108}},'simulation','Invented counts for rehearsal; not consumer evidence.')
 obj={'method':'Curated source replay, six reads per strategy; no external calls. Hand-authored graph and hypotheses.','adaptive':a,'baseline':b,'budget_sweep':[{'budget':n,**{s:replay(budget=n,strategy=s)['metrics'] for s in ('adaptive','baseline')}} for n in range(1,11)],'experiment':p,'flashpoint_request':request(p),'simulation':simulated}
 (ROOT/'benchmark.json').write_text(json.dumps(obj,indent=2,ensure_ascii=False));print('Adaptive:',a['metrics']);print('Baseline:',b['metrics']);print('Simulation:',simulated['decision']);print('Wrote benchmark.json')
