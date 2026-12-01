from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import json,os,urllib.parse,threading,asyncio,importlib.util
from engine import replay,live,experiment,flashpoint_draft,DEMO
from validation import analyze
from flashpoint import submit
ROOT=Path(__file__).parent
PLANS={};LOCK=threading.Lock()
class Handler(BaseHTTPRequestHandler):
    def reply(self,data,status=200,kind='application/json'):
        if kind=='application/json':data=json.dumps(data,ensure_ascii=False,allow_nan=False).encode()
        self.send_response(status);self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY');self.end_headers();self.wfile.write(data)
    def do_GET(self):
        path=urllib.parse.urlparse(self.path).path
        if path=='/':return self.reply((ROOT/'static/index.html').read_bytes(),kind='text/html')
        if path=='/api/config':return self.reply({'live':all(os.environ.get(k) for k in ('ANTHROPIC_API_KEY','ANTHROPIC_MODEL','TAVILY_API_KEY')),'demo':DEMO,'flashpoint':bool(os.environ.get('FLASHPOINT_ACCESS_TOKEN') and importlib.util.find_spec('mcp'))})
        self.reply({'error':'Not found'},404)
    def do_POST(self):
        try:
            if self.headers.get('Origin') and self.headers['Origin'] not in ('http://'+self.headers.get('Host',''),'https://'+self.headers.get('Host','')):return self.reply({'error':'Cross-origin request rejected'},403)
            if self.headers.get_content_type()!='application/json':return self.reply({'error':'JSON required'},415)
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=65536:return self.reply({'error':'Invalid request size'},400)
            d=json.loads(self.rfile.read(n));path=self.path
            if path=='/api/run':
                q=str(d.get('question',DEMO)).strip();budget=d.get('budget',6);mode=d.get('mode','replay');strategy=d.get('strategy','adaptive')
                if not q or len(q)>1000:raise ValueError('Question must be 1–1000 characters.')
                if mode not in ('live','replay'):raise ValueError('Invalid mode.')
                return self.reply((live if mode=='live' else replay)(q,budget,strategy))
            if path=='/api/experiment':
                plan=experiment(str(d['question']),d['idea'],d.get('baseline',.2),d.get('lift',.1))
                with LOCK:
                    if len(PLANS)>=500:PLANS.pop(next(iter(PLANS)))
                    PLANS[plan['experiment_id']]=plan
                return self.reply({'plan':plan,'flashpoint':flashpoint_draft(plan)})
            if path=='/api/flashpoint':
                if d.get('approve_draft') is not True:raise ValueError('Explicit draft approval required.')
                token=os.environ.get('FLASHPOINT_ACCESS_TOKEN')
                if not token or not importlib.util.find_spec('mcp'):raise ValueError('Configure authorized Flashpoint access token and MCP SDK first.')
                with LOCK:plan=PLANS.get(d.get('experiment_id'))
                if not plan:raise ValueError('Experiment not found.')
                result=asyncio.run(submit(plan,token))
                return self.reply({'receipt':result,'notice':'Provider response only; no launch or confirmation was sent. Inspect draft status and IDs.'})
            if path=='/api/analyze':
                with LOCK:plan=PLANS.get(d.get('experiment_id'))
                if not plan:raise ValueError('Experiment not found. Recreate the design first.')
                return self.reply(analyze(plan,d['counts'],d['provenance'],d.get('source_note','')))
            self.reply({'error':'Not found'},404)
        except (ValueError,KeyError,TypeError) as e:self.reply({'error':str(e)[:400]},400)
        except Exception:self.reply({'error':'Research provider or server error. Check credentials, provider availability and local logs.'},502);import traceback;traceback.print_exc()
if __name__=='__main__':
    port=int(os.environ.get('PORT','8765')); print(f'Sideways: http://127.0.0.1:{port}',flush=True);ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
