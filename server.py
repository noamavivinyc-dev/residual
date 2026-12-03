"""Sideways local application: research jobs, durable workspaces, draft-only handoff."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
import json, os, urllib.parse, threading, asyncio, uuid, mimetypes
from concurrent.futures import ThreadPoolExecutor
from engine import replay, live, experiment, flashpoint_draft, DEMO
from validation import analyze
from flashpoint import submit
from settings import load_env
from integrations import configuration, check_connections
from storage import Store
from study import perform as perform_study, study_state
from rehearsal import perform as perform_rehearsal
import missions
from residual import pipeline as residual, fieldwork
import legwork
import atlas

ROOT = Path(__file__).parent
STATIC_FILES = ('/app.js','/brief.js','/study.js','/style.css','/mission.js','/mission.css','/edition.css',
                '/residual.js','/residual.css','/eagle.js','/eagle.css','/room.js','/room.css','/charts.js','/qr.js','/legwork.js','/legwork.css','/stage.js','/stage.css','/scan.js','/scan.css')

def wallet_headroom():
    """Local spending cap and what is left under it (no secrets)."""
    try:
        from wallet import budget
        b=budget();return {'cap_usdc':float(b['cap_usdc']),'remaining_usdc':float(b['remaining_usdc'])}
    except Exception:return None

def power_for(s):
    """Detectable gaps by sample size for the wave-1 questions (shown before anyone pays)."""
    from residual import stats
    w1=next((w for w in s.get('waves',[]) if w.get('number')==1),None)
    qs={q['id']:q for q in s.get('questions',[])}
    k=len([i for i in (w1 or {}).get('question_ids',[]) if qs.get(i,{}).get('kind')!='open']) if w1 else \
      len((s.get('allocation') or {}).get('buy',[]))+len((s.get('allocation') or {}).get('controls',[]))
    return {'k':k,'table':stats.power_table(k)} if k else None

def study_card(r):
    b=r['body'];waves=b.get('waves') or [];alloc=b.get('allocation') or {}
    return {'id':r['id'],'kind':b.get('kind'),'objective':b['objective'],'population':b['population'],
            'stage':b['stage'],'status':b['status'],'updated':r['updated'],'created':b.get('created_at'),
            'questions':len([q for q in b.get('questions',[]) if not q.get('drilldown') and q.get('kind')!='open']),
            'asking':len(alloc.get('buy',[])),'answers':sum(w.get('n') or 0 for w in waves),
            'rehearsal':any(w.get('source')=='rehearsal' for w in waves) or b['objective'].startswith('[REHEARSAL'),
            'sealed':any(x.get('label')=='baseline' for x in b.get('seals',[])),'edition':bool(b.get('edition')),
            'spent':round(sum(x.get('usdc') or 0 for x in b.get('spend',[])),2)}

def legwork_card(r):
    a=r['body'];story=(a.get('pick') or {}).get('story') or {}
    head=(a.get('filed') or a.get('draft') or {}).get('headline') or story.get('headline')
    return {'id':r['id'],'headline':head,'status':a['status'],'stage':a['stage'],'rehearsal':a.get('rehearsal'),
            'filed':bool(a.get('filed')),'real':len((a.get('room') or {}).get('rows') or []),'updated':r['updated'],
            'spent':legwork.spent(a)}

def legwork_get(handler,path):
    parts=[p for p in path.split('/') if p]
    def page(name):handler.reply((ROOT/'static'/name).read_bytes(),kind='text/html');return True
    # The demo is the front door: / plays the newest assignment, /legwork/<id> plays that one.
    # The working pages (start, watch it report, publish the room) live at /assignments and /legwork/<id>/story.
    if path=='/' or (len(parts)==2 and parts[0]=='legwork') or (len(parts)==3 and parts[0]=='legwork' and parts[2]=='stage'):return page('stage.html')
    if len(parts)==3 and parts[0]=='legwork' and parts[2]=='scan':return page('scan.html')
    if path=='/assignments' or (parts and parts[0]=='legwork' and len(parts)<=3):return page('legwork.html')
    if path=='/api/legwork':
        handler.reply([legwork_card(r) for r in STORE.records('assignment') if not r['body'].get('archived')]);return True
    if len(parts)==3 and parts[:2]==['api','legwork']:
        a=STORE.get('assignment',parts[2])
        if not a:handler.reply({'error':'Assignment not found'},404);return True
        handler.reply({**legwork.public(a),'wallet':wallet_headroom(),'busy':legwork.RUN_LOCK.locked()});return True
    return False

def legwork_post(handler,path,d):
    parts=[p for p in path.split('/') if p]
    if parts[:2]!=['api','legwork']:return False
    if legwork.RUN_LOCK.locked():raise ValueError('Another Legwork step is running. Wait for it to finish.')
    rehearsal=d.get('rehearsal') is True
    if path=='/api/legwork':
        if not configuration()['live']:raise ValueError('Connect the Anthropic key first.')
        if not rehearsal:
            if d.get('approve') is not True:raise ValueError('Approve the Flashpoint spending ceiling first.')
            if not configuration()['flashpoint']:raise ValueError('Connect the Flashpoint wallet first.')
        a=legwork.create(STORE,rehearsal=rehearsal,limit_usdc=d.get('limit_usdc'))
        legwork.background(legwork.run,STORE,a['id']);handler.reply({'id':a['id']},202);return True
    if len(parts)!=4:raise ValueError('Unknown Legwork action.')
    a=legwork.get(STORE,parts[2]);action=parts[3]
    paid_step=not a.get('rehearsal')
    if action=='acknowledge':handler.reply(legwork.public(legwork.acknowledge(STORE,a['id'])));return True
    if action=='archive':
        a['archived']=True;STORE.put('assignment',a,a['id']);handler.reply({'ok':True});return True
    if action=='redraft':legwork.background(legwork.redraft,STORE,a['id']);handler.reply({'id':a['id']},202);return True
    if paid_step and d.get('approve') is not True:raise ValueError('Approve this paid Flashpoint step first.')
    if action=='resume':
        if a['status'] not in ('needs_attention','queued'):raise ValueError('This assignment is not waiting to resume.')
        if a.get('draft'):raise ValueError('The draft is done; continue with the room steps.')
        legwork.background(legwork.run,STORE,a['id']);handler.reply({'id':a['id']},202);return True
    if action=='room':
        if d.get('step') not in ('build','publish','read','file'):raise ValueError('Unknown room step.')
        legwork.background(legwork.room_step,STORE,a['id'],d['step'],d.get('params') or {})
        handler.reply({'id':a['id']},202);return True
    raise ValueError('Unknown Legwork action.')

def residual_get(handler,path):
    """Read-only Residual routes. Returns True when handled."""
    parts=[p for p in path.split('/') if p]
    if path=='/residual': handler.reply((ROOT/'static/residual.html').read_bytes(),kind='text/html');return True
    if len(parts)==2 and parts[0] in ('eagle','room','s'):
        page={'eagle':'eagle.html','room':'room.html','s':'residual.html'}[parts[0]]
        handler.reply((ROOT/'static'/page).read_bytes(),kind='text/html');return True
    if path=='/api/residual':
        handler.reply([study_card(r) for r in STORE.records('residual') if not r['body'].get('archived')]);return True
    if len(parts)>=3 and parts[:2]==['api','residual']:
        s=STORE.get('residual',parts[2])
        if not s:handler.reply({'error':'Study not found'},404);return True
        if len(parts)==4 and parts[3]=='export':handler.reply(residual.public(s),download='residual-'+s['id']+'.json');return True
        handler.reply({**residual.public(s),'steps':fieldwork.STEPS,'wallet':wallet_headroom(),'power':power_for(s)});return True
    if len(parts)==2 and parts[0]=='sealed' and parts[1].endswith('.json'):
        file=(ROOT/'sealed'/parts[1]).resolve()
        if (ROOT/'sealed').resolve() in file.parents and file.is_file():
            handler.reply(file.read_bytes(),kind='application/json');return True
    return False

def residual_post(handler,path,d):
    parts=[p for p in path.split('/') if p]
    if path=='/api/residual':
        if not configuration()['live']:raise ValueError('Connect the Anthropic key first; forecasts need the model.')
        s=residual.create(STORE,d.get('objective') or residual.DEFAULT_OBJECTIVE,
                          d.get('population') or {'room':residual.ROOM_POPULATION,'invited':residual.INVITED_POPULATION}.get(d.get('kind'),residual.DEFAULT_POPULATION),
                          d.get('kind') if d.get('kind') in residual.KINDS else 'main')
        census=d.get('census') is True and d.get('approve') is True
        if census and not configuration()['flashpoint']:raise ValueError('Connect the Flashpoint wallet to fetch Census context.')
        residual.run_background(STORE,s['id'],'census_prepare' if census else 'prepare')
        handler.reply({'id':s['id']},202);return True
    if len(parts)!=4 or parts[:2]!=['api','residual']:return False
    sid,action=parts[2],parts[3];s=residual.get(STORE,sid)
    wave=int(d.get('wave',1))
    if wave not in (1,2):raise ValueError('Wave must be 1 or 2.')
    if action in ('prepare','learn','edition'):
        residual.run_background(STORE,sid,action);handler.reply({'id':sid},202);return True
    if action=='plan':
        residual.ensure_wave(STORE,s,wave);handler.reply(residual.public(s));return True
    if action=='replan':
        with residual.RUN_LOCK:residual.replan(STORE,s,wave)
        handler.reply(residual.public(s));return True
    if action=='rehearse':
        n=int(d.get('n',50))
        if not 10<=n<=200:raise ValueError('Rehearse with 10–200 simulated answers.')
        with residual.RUN_LOCK:residual.rehearse(STORE,s,wave,n)
        handler.reply(residual.public(s));return True
    if action=='import':
        with residual.RUN_LOCK:residual.import_rows(STORE,s,wave,str(d.get('text','')),d.get('source'))
        handler.reply(residual.public(s));return True
    if action=='fieldwork':
        if d.get('approve') is not True:raise ValueError('Approve this paid Flashpoint step first.')
        if not configuration()['flashpoint']:raise ValueError('Connect the Flashpoint wallet first.')
        fieldwork.run_background(STORE,sid,d.get('step'),wave,d.get('params') or {})
        handler.reply({'id':sid},202);return True
    if action=='acknowledge':
        fieldwork.acknowledge(STORE,s);handler.reply(residual.public(s));return True
    raise ValueError('Unknown Residual action.')
STORE = Store(Path(os.environ.get('SIDEWAYS_DATA_DIR', ROOT / 'data')) / 'workspace.sqlite3')
PLANS = {}; JOBS = {}; DRAFTING = set(); LOCK = threading.Lock()
EXECUTOR = ThreadPoolExecutor(max_workers=2)
ACTIVE = threading.BoundedSemaphore(2)

def validate_run(d):
    q = d.get('question', DEMO); budget = d.get('budget', 6)
    mode = d.get('mode', 'replay'); strategy = d.get('strategy', 'adaptive')
    if not isinstance(q,str) or not q.strip() or len(q)>1000: raise ValueError('Question must be 1–1000 characters.')
    q = q.strip()
    if mode not in ('live','replay'): raise ValueError('Invalid mode.')
    if strategy not in ('adaptive','baseline'): raise ValueError('Invalid strategy.')
    if type(budget) is not int or not (2 if mode=='live' else 1)<=budget<=10: raise ValueError('Budget must be an integer from '+('2' if mode=='live' else '1')+' to 10.')
    if mode=='replay' and q!=DEMO: raise ValueError('Curated demo uses its bundled brief. Choose live research for a new question.')
    if mode=='live' and not configuration()['live']: raise ValueError('Live research needs the Anthropic key and enabled model ID in .env.')
    return q,budget,mode,strategy

def run_job(id,d):
    adaptive = None
    try:
        q,budget,mode,_ = validate_run(d)
        fn = live if mode=='live' else replay
        with LOCK: JOBS[id].update(status='running',phase='Exploring adjacent evidence')
        adaptive = fn(q,budget,'adaptive')
        baseline = None; warning = None
        if d.get('compare',True):
            with LOCK: JOBS[id]['phase']='Running the direct-only comparison'
            try: baseline=fn(q,budget,'baseline')
            except Exception: warning='Comparison failed. Adaptive research has been preserved; check provider access before retrying.'
        session={'adaptive':adaptive,'baseline':baseline,'experiment':None,'analysis':None,'receipt':None,'warning':warning}
        session_id=STORE.put('session',session)
        with LOCK: JOBS[id].update(status='complete',phase='Research saved',session_id=session_id)
    except Exception:
        with LOCK: JOBS[id].update(status='failed',phase='Research could not finish',error='Research failed. Check connection diagnostics and credentials. You can retry with a smaller budget.')
    finally: ACTIVE.release()

def get_plan(id):
    if not isinstance(id,str): raise ValueError('Experiment ID must be a string.')
    with LOCK: plan=PLANS.get(id)
    return plan or STORE.get('plan',id)

def run_study_job(id,d):
    try:
        def phase(message):
            with LOCK:JOBS[id].update(status='running',phase=message)
        if d.get('action')=='solo_rehearsal':perform_rehearsal(STORE,d['session_id'],d.get('create_draft') is True,phase)
        else:perform_study(STORE,d['session_id'],d['action'],phase)
        with LOCK:JOBS[id].update(status='complete',phase='Fieldwork response saved',session_id=d['session_id'])
    except ValueError as e:
        with LOCK:JOBS[id].update(status='failed',error=str(e)[:300])
    except Exception:
        with LOCK:JOBS[id].update(status='failed',error='Flashpoint could not complete this step. Inspect Connections and the saved response before retrying.')
    finally:
        with LOCK:DRAFTING.discard('study:'+d['session_id'])
        ACTIVE.release()

def update_session(id,key,value):
    if id:
        with LOCK:
            session=STORE.get('session',id)
            if not session: raise ValueError('Workspace not found.')
            session[key]=value
            if key=='experiment':
                if session.get('study'):session.setdefault('previous_studies',[]).append(session['study'])
                session['analysis']=None;session['receipt']=None;session['study']=None
                session['rehearsal']=None
            STORE.put('session',session,id)

def session_for_plan(session_id,plan_id):
    if not session_id: return None
    session=STORE.get('session',session_id)
    if not session or (session.get('experiment') or {}).get('plan',{}).get('experiment_id')!=plan_id:
        raise ValueError('This experiment does not belong to the selected discovery. Reopen its saved plan.')
    return session

class Handler(BaseHTTPRequestHandler):
    def reply(self,data,status=200,kind='application/json',download=None):
        if kind=='application/json': data=json.dumps(data,ensure_ascii=False,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind+('; charset=utf-8' if kind.startswith('text/') or kind=='application/json' else ''))
        self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store')
        if download:self.send_header('Content-Disposition','attachment; filename="'+download+'"')
        self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers();self.wfile.write(data)
    def allowed_host(self):
        host=urllib.parse.urlsplit('//'+self.headers.get('Host','')).hostname
        return host in ('localhost','127.0.0.1','::1')
    def do_GET(self):
        if not self.allowed_host(): return self.reply({'error':'Localhost access only'},403)
        path=urllib.parse.urlparse(self.path).path
        if path=='/api/atlas':
            load_env()
            return self.reply({'defaults':{'city_ids':atlas.DEFAULT_CITIES,'prompt':atlas.DEFAULT_PROMPT},
                'wallet':wallet_headroom(),'busy':atlas.RUN_LOCK.locked(),
                'studies':[atlas.public(r['body']) for r in STORE.records('atlas')]})
        if path.startswith('/api/atlas/'):
            sid=path.split('/')[3]
            s=STORE.get('atlas',sid)
            return self.reply({**atlas.public(s),'busy':atlas.RUN_LOCK.locked(),'wallet':wallet_headroom()} if s else {'error':'Study not found'},200 if s else 404)
        if legwork_get(self,path): return
        if residual_get(self,path): return
        if path=='/missing-edition': return self.reply((ROOT/'static/mission.html').read_bytes(),kind='text/html')
        if path=='/studio': return self.reply((ROOT/'static/index.html').read_bytes(),kind='text/html')
        if path.startswith('/assets/') or path in STATIC_FILES:
            file=(ROOT/'static'/path.lstrip('/')).resolve()
            if (ROOT/'static').resolve() in file.parents and file.is_file():
                return self.reply(file.read_bytes(),kind=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
        if path=='/api/config':
            load_env();return self.reply({**configuration(),'demo':DEMO,'application':'sideways','version':'5.0','editorial_objective':missions.DEFAULT_OBJECTIVE})
        if path=='/api/missions':
            items=[{'id':r['id'],'objective':r['body']['objective'],'status':r['body']['status'],'stage':r['body']['stage'],'updated':r['updated']} for r in STORE.records('mission')]
            if not items and (ROOT/'docs/examples/editorial-mission.json').exists():items=[{'id':'demo','objective':missions.DEFAULT_OBJECTIVE,'status':'complete','stage':'edition','recorded':True}]
            return self.reply(items)
        if path.startswith('/api/missions/') or path.startswith('/edition/'):
            id=path.split('/')[3] if path.startswith('/api/') else path.split('/')[2]
            data=STORE.get('mission',id)
            if id=='demo' and (ROOT/'docs/examples/editorial-mission.json').exists():
                data=json.loads((ROOT/'docs/examples/editorial-mission.json').read_text());data['recorded']=True;data['id']='demo'
            if not data:return self.reply({'error':'Mission not found'},404)
            if path.startswith('/edition/'):
                try:
                    page=missions.edition_html(data)
                    if path.endswith('/download'):
                        page=page.replace('<link rel="stylesheet" href="/edition.css">','<style>'+(ROOT/'static/edition.css').read_text()+'</style>')
                    return self.reply(page.encode(),kind='text/html',download='missing-edition.html' if path.endswith('/download') else None)
                except ValueError as e:return self.reply({'error':str(e)},400)
            if path.endswith('/export'):return self.reply(data,download='sideways-editorial-mission.json')
            return self.reply(missions.public(data))
        if path=='/api/sessions': return self.reply(STORE.sessions())
        if path.startswith('/api/sessions/'):
            s=STORE.get('session',path.rsplit('/',1)[-1])
            if s:s['study']=study_state(s)
            return self.reply(s if s else {'error':'Workspace not found'},200 if s else 404)
        if path.startswith('/api/jobs/'):
            with LOCK: job=JOBS.get(path.rsplit('/',1)[-1]);job=dict(job) if job else None
            return self.reply(job or {'error':'Research job not found'},200 if job else 404)
        return self.reply({'error':'Not found'},404)
    def do_POST(self):
        if not self.allowed_host(): return self.reply({'error':'Localhost access only'},403)
        try:
            if self.headers.get('Origin') and self.headers['Origin'] not in ('http://'+self.headers.get('Host',''),'https://'+self.headers.get('Host','')): return self.reply({'error':'Cross-origin request rejected'},403)
            if self.headers.get_content_type()!='application/json': return self.reply({'error':'JSON required'},415)
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=65536: return self.reply({'error':'Invalid request size'},400)
            d=json.loads(self.rfile.read(n),parse_constant=lambda x: (_ for _ in ()).throw(ValueError('Non-finite JSON value')))
            if not isinstance(d,dict): raise ValueError('Expected a JSON object.')
            load_env();path=self.path
            if path=='/api/atlas':
                if d.get('approve') is not True:raise ValueError('Approve creating and publishing the real public survey first.')
                if not configuration()['live'] or not configuration()['flashpoint']:raise ValueError('Anthropic and Flashpoint must be configured.')
                with LOCK:
                    s=atlas.create(STORE,d.get('city_ids'),d.get('prompt'),d.get('limit_usdc',2.4),d.get('request_id'))
                    if s['status']=='queued':atlas.start(STORE,s['id'])
                return self.reply(atlas.public(s),202)
            if path.startswith('/api/atlas/'):
                parts=path.strip('/').split('/')
                if len(parts)!=4 or parts[3] not in ('read','resume'):raise ValueError('Unknown research action.')
                if d.get('approve') is not True:raise ValueError('Approve the paid Flashpoint action first.')
                s=atlas.get(STORE,parts[2])
                if parts[3]=='resume' and s['status']!='needs_attention':raise ValueError('This study is not waiting to resume.')
                atlas.start(STORE,s['id'],'read' if parts[3]=='read' else 'launch')
                return self.reply({'id':s['id']},202)
            if legwork_post(self,path,d): return
            if residual_post(self,path,d): return
            if path=='/api/connections': return self.reply(check_connections())
            if path=='/api/missions':
                if d.get('approve') is not True:raise ValueError('Approve the bounded synthetic mission first.')
                if not configuration()['live'] or not configuration()['flashpoint']:raise ValueError('Anthropic and Flashpoint must both be connected.')
                if any(r['body']['status'] in ('queued','running') for r in STORE.records('mission')):return self.reply({'error':'An editorial mission is already running. Open its saved progress.'},409)
                m=missions.create(STORE,d.get('objective',missions.DEFAULT_OBJECTIVE),d.get('limit_usdc',6));EXECUTOR.submit(missions.run,STORE,m['id'])
                return self.reply({'mission_id':m['id']},202)
            if path.startswith('/api/missions/'):
                id=path.split('/')[3];m=STORE.get('mission',id)
                if not m:raise ValueError('Mission not found.')
                if path.endswith('/pause'):
                    m['pause_requested']=True;STORE.put('mission',m,id);return self.reply({'status':'pause_requested'})
                if path.endswith('/resume'):
                    if m['status'] not in ('paused','needs_attention'):raise ValueError('This mission is not waiting to resume.')
                    if m.get('inflight'):raise ValueError('Inspect the unknown outcome of the prior provider call before retrying.')
                    if any(r['body']['status'] in ('queued','running') for r in STORE.records('mission')):raise ValueError('Another mission is already running.')
                    m['pause_requested']=False;m['status']='queued';STORE.put('mission',m,id);EXECUTOR.submit(missions.run,STORE,id)
                    return self.reply({'mission_id':id},202)
            if path in ('/api/study','/api/rehearsal'):
                if path=='/api/rehearsal':d['action']='solo_rehearsal'
                if d.get('approve') is not True:raise ValueError('Review the fieldwork action before proceeding.')
                if d.get('action') not in ('draft','continue','verify','publish','review','advance','solo_rehearsal'):raise ValueError('Unknown fieldwork action.')
                if d['action']=='solo_rehearsal':
                    if not configuration()['live']:raise ValueError('Connect Anthropic for the solo rehearsal.')
                    if d.get('create_draft') is True and not configuration()['flashpoint']:raise ValueError('Connect Flashpoint for the follow-up draft.')
                elif not configuration()['flashpoint']:raise ValueError('Connect Flashpoint first.')
                session_id=d.get('session_id')
                if not isinstance(session_id,str) or not STORE.get('session',session_id):raise ValueError('Saved discovery not found.')
                key='study:'+session_id
                with LOCK:
                    if key in DRAFTING:return self.reply({'error':'Fieldwork is already running for this discovery.'},409)
                    if not ACTIVE.acquire(blocking=False):return self.reply({'error':'Two jobs are running. Wait for one to finish.'},429)
                    DRAFTING.add(key)
                    id=uuid.uuid4().hex;JOBS[id]={'status':'queued','phase':'Preparing fieldwork'}
                EXECUTOR.submit(run_study_job,id,d)
                return self.reply({'job_id':id},202)
            if path=='/api/jobs':
                validate_run(d)
                if not ACTIVE.acquire(blocking=False): return self.reply({'error':'Two research jobs are already running. Wait for one to finish.'},429)
                id=uuid.uuid4().hex
                with LOCK:
                    if len(JOBS)>=100:
                        old=next((key for key,value in JOBS.items() if value['status'] in ('complete','failed')),None)
                        if old: JOBS.pop(old)
                    JOBS[id]={'status':'queued','phase':'Preparing research'}
                EXECUTOR.submit(run_job,id,d)
                return self.reply({'job_id':id},202)
            if path=='/api/run':
                q,budget,mode,strategy=validate_run(d)
                return self.reply((live if mode=='live' else replay)(q,budget,strategy))
            if path=='/api/experiment':
                with LOCK:
                    if 'study:'+str(d.get('session_id')) in DRAFTING:return self.reply({'error':'Wait for fieldwork to finish before changing the experiment.'},409)
                if not isinstance(d.get('idea'),dict): raise ValueError('Choose a hypothesis first.')
                plan=experiment(str(d['question']),d['idea'],d.get('baseline',.2),d.get('lift',.1))
                STORE.put('plan',plan,plan['experiment_id'])
                result={'plan':plan,'flashpoint':flashpoint_draft(plan)}
                update_session(d.get('session_id'),'experiment',result)
                return self.reply(result)
            if path=='/api/flashpoint':
                if d.get('approve_draft') is not True: raise ValueError('Explicit draft approval required.')
                if not configuration()['flashpoint']: raise ValueError('Configure authorized Flashpoint MCP token and SDK first.')
                plan=get_plan(d.get('experiment_id'))
                if not plan: raise ValueError('Experiment not found.')
                session=session_for_plan(d.get('session_id'),plan['experiment_id'])
                if session and session.get('receipt'):
                    return self.reply({'receipt':session['receipt'],'notice':'Restored saved provider response. No additional survey call was made.'})
                with LOCK:
                    if plan['experiment_id'] in DRAFTING: return self.reply({'error':'A draft request is already in progress for this experiment.'},409)
                    DRAFTING.add(plan['experiment_id'])
                try:
                    result=asyncio.run(submit(plan,os.environ.get('FLASHPOINT_ACCESS_TOKEN')))
                    update_session(d.get('session_id'),'receipt',result)
                finally:
                    with LOCK: DRAFTING.discard(plan['experiment_id'])
                return self.reply({'receipt':result,'notice':'Provider response only. Inspect IDs and status; no follow-up confirmation was sent.'})
            if path=='/api/analyze':
                plan=get_plan(d.get('experiment_id'))
                if not plan: raise ValueError('Experiment not found. Recreate the design first.')
                session_for_plan(d.get('session_id'),plan['experiment_id'])
                result=analyze(plan,d['counts'],d['provenance'],d.get('source_note',''))
                update_session(d.get('session_id'),'analysis',result)
                return self.reply(result)
            return self.reply({'error':'Not found'},404)
        except (ValueError,KeyError,TypeError,AttributeError,OverflowError) as e: self.reply({'error':str(e)[:400]},400)
        except Exception: self.reply({'error':'Provider or storage error. Check credentials, network and local storage access.'},502)

if __name__=='__main__':
    load_env();port=int(os.environ.get('PORT','8765'))
    print(f'Sideways: http://127.0.0.1:{port}',flush=True)
    ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
