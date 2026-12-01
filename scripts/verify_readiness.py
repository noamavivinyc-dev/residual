#!/usr/bin/env python3
"""No model generation, no searches with credentials, no surveys or spend.
--probe checks the public authentication boundary, not account access.
"""
import argparse, concurrent.futures, json, sys, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from settings import load_env
from integrations import configuration

def probe(name,url,payload=None):
    headers={'Content-Type':'application/json','User-Agent':'Sideways-readiness/1.0'}
    if name=='anthropic':headers['anthropic-version']='2023-06-01'
    req=urllib.request.Request(url,headers=headers,data=json.dumps(payload).encode() if payload is not None else None)
    try:
        with urllib.request.urlopen(req,timeout=15) as r:code=r.status
    except urllib.error.HTTPError as e:code=e.code
    except Exception as e:return name,{'status':'unreachable','detail':type(e).__name__}
    return name,{'http_status':code,'status':'authentication boundary reached' if code in (401,403) else 'unexpected response','authenticated':False}

def main():
    p=argparse.ArgumentParser();p.add_argument('--probe',action='store_true');a=p.parse_args()
    load_env();report={'checked_at':datetime.now(timezone.utc).isoformat(),'configuration':configuration(),'model_calls':0,'search_calls':0,'survey_calls':0,'notice':'Configuration and public transport checks do not establish authenticated live operation.'}
    if a.probe:
        targets=[('anthropic','https://api.anthropic.com/v1/models',None),('tavily','https://api.tavily.com/search',{'query':'Sideways connectivity check','max_results':1}),('flashpoint','https://api.flashpoint.ai/mcp',{'jsonrpc':'2.0','id':1,'method':'initialize','params':{'protocolVersion':'2025-03-26','capabilities':{},'clientInfo':{'name':'Sideways-readiness','version':'1.0'}}})]
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor: report['public_probes']=dict(executor.map(lambda args:probe(*args),targets))
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
