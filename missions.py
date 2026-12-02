"""The Missing Edition: durable, bounded editorial research through Flashpoint."""
import asyncio, copy, html, json, math, re, threading, time, uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal
from engine import live, model
from flashpoint import call, connection
from study import receipt_fields, receipt_text
from wallet import budget

DEFAULT_OBJECTIVE='Help the Berkshire Eagle earn a place in the lives of younger local non-subscribers. Discover an overlooked reader need and develop a useful editorial product without abandoning existing readers.'
AUDIENCE='Eight FICTIONAL adults in Berkshire County, Massachusetts: a mix of current local-news subscribers and non-subscribers, including younger adults, working parents, renters and older longtime residents. Vary news habits, available time and trust. Do not imply this small synthetic audience represents the county population. No real people or paid recruitment.'
STAGES=['research','concepts','wave_1','adapt','wave_2','edition']
UUID=re.compile(r'^[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,36}$')
RUN_LOCK=threading.Lock()

def object_schema(properties):return {'type':'object','properties':properties,'required':list(properties),'additionalProperties':False}
TEXT={'type':'string'}
TEXTS={'type':'array','items':TEXT}
BET_SCHEMA=object_schema({'bets':{'type':'array','items':object_schema({'name':TEXT,'promise':TEXT,'reader':TEXT,'sections':TEXTS,'risk':TEXT,'evidence_ids':TEXTS})}})
ADAPT_SCHEMA=object_schema({'learned':TEXT,'dissent':TEXT,'revision':object_schema({'name':TEXT,'promise':TEXT,'sections':TEXTS}),
    'questions':{'type':'array','items':object_schema({'question':TEXT,'p_yes':{'type':'number'},'decision_impact':{'type':'number'},'coverage_gap':{'type':'number'},'response_ids':TEXTS,'if_yes':TEXT,'if_no':TEXT})}})
STORY_SCHEMA=object_schema({'headline':TEXT,'standfirst':TEXT,'section':TEXT,'response_ids':TEXTS})
EDITION_SCHEMA=object_schema({'masthead':TEXT,'deck':TEXT,'lead':STORY_SCHEMA,'stories':{'type':'array','items':STORY_SCHEMA},
    'minority_corner':STORY_SCHEMA,'what_changed':TEXT,'next_human_test':TEXT})

def now():return datetime.now(timezone.utc).isoformat()

def parse_document(text):
    try:return json.loads(text)
    except json.JSONDecodeError:
        # The provider sometimes embeds literal quotation marks in one-line Qn
        # answer strings. Escape only those quotes; never complete missing data,
        # change values, or ask another model to reconstruct a response.
        def quote_answer(match):
            value=re.sub(r'(?<!\\)"',r'\\"',match[2])
            return match[1]+value+match[3]
        repaired=re.sub(r'(?m)^(\s*"Q\d+"\s*:\s*")(.+)("\s*,?\s*)$',quote_answer,text)
        if repaired==text:raise
        return json.loads(repaired)

def documents(receipt):
    roots=[]
    if isinstance(receipt.get('structuredContent'),dict):roots.append(receipt['structuredContent'])
    else:
        for block in receipt.get('content',[]):
            if block.get('type')=='text':
                try:roots.append(json.loads(block['text']))
                except ValueError:pass
    output=[]
    def walk(value,depth=0):
        if depth>14:return
        if isinstance(value,dict):
            output.append(value)
            for key,item in value.items():
                if isinstance(item,(dict,list)):walk(item,depth+1)
                elif key in ('final_text','reply') and isinstance(item,str):
                    for text in [item,*re.findall(r'```(?:json)?\s*([\s\S]*?)```',item)]:
                        try:walk(parse_document(text),depth+1)
                        except ValueError:pass
        elif isinstance(value,list):
            for item in value:walk(item,depth+1)
    for root in roots:walk(root)
    return output

def value_from(receipt,key):
    for obj in documents(receipt):
        if key in obj and obj[key] is not None:return obj[key]
    return None

def provider_failed(receipt):
    root=receipt.get('structuredContent') or {}
    return receipt.get('isError') or root.get('error') or root.get('status') in ('failed','error')

def extract_rows(receipt):
    candidates=[]
    for obj in documents(receipt):
        for key in ('rows','responses','records'):
            if isinstance(obj.get(key),list):candidates.append(obj[key])
    for rows in candidates:
        cleaned=[];seen=set()
        for row in rows:
            if not isinstance(row,dict):break
            rid=row.get('response_id') or row.get('id');answers=row.get('answers',row.get('data'))
            if not isinstance(rid,str) or not rid or rid in seen or row.get('source')!='synthetic' or not isinstance(answers,dict):break
            seen.add(rid);cleaned.append({'id':rid,'source':'synthetic','answers':answers})
        else:
            if cleaned:return cleaned
    raise ValueError('Flashpoint has not returned inspectable synthetic response rows. The mission cannot invent the missing data.')

def answer(row,label):
    value=row['answers'].get(label)
    if isinstance(value,dict):value=value.get('value',value.get('answer'))
    if isinstance(value,list):value=value[0] if len(value)==1 else None
    return str(value).strip() if value is not None else ''

def summarize(rows,wave):
    options={'1':'B1','2':'B2','3':'B3','4':'none','B1':'B1','B2':'B2','B3':'B3','none':'none'} if wave==1 else {'1':'yes','2':'no','3':'unsure','yes':'yes','no':'no','unsure':'unsure','Yes':'yes','No':'no','Not sure':'unsure'}
    counts={key:0 for key in (('B1','B2','B3','none') if wave==1 else ('yes','no','unsure'))};unknown=0
    for row in rows:
        chosen=options.get(answer(row,'Q1'))
        if chosen in counts:counts[chosen]+=1
        else:unknown+=1
    total=sum(counts.values());entropy=0
    if total:
        entropy=-sum((n/total)*math.log2(n/total) for n in counts.values() if n)
    if not total:raise ValueError('Provider answer coding does not match the saved questionnaire. Inspect the raw rows before interpreting it.')
    return {'n':len(rows),'counts':counts,'uncoded':unknown,'choice_entropy_bits':round(entropy,3),
            'provenance':'flashpoint_synthetic','note':'Provider-run fictional personas. Exploratory signals, not population estimates or human validation.'}

def rank_questions(candidates,valid_ids):
    ranked=[]
    for item in candidates:
        if not isinstance(item,dict) or not isinstance(item.get('question'),str):continue
        refs=item.get('response_ids',[])
        if not refs or any(r not in valid_ids for r in refs):continue
        try:
            p=float(item['p_yes']);impact=float(item['decision_impact']);gap=float(item['coverage_gap'])
            if not all(math.isfinite(x) and 0<=x<=1 for x in (p,impact,gap)):continue
        except (KeyError,TypeError,ValueError):continue
        entropy=-(p*math.log2(p)+(1-p)*math.log2(1-p)) if 0<p<1 else 0
        ranked.append({**item,'priority':round(entropy*impact*(.6+.4*gap),4),
                       'score_note':'Model-estimated uncertainty and impact; question-selection heuristic, not calibrated information gain.'})
    if not ranked:raise ValueError('No grounded follow-up question was returned.')
    return sorted(ranked,key=lambda item:-item['priority'])

def validate_bets(result,evidence_ids):
    bets=result.get('bets')
    if not isinstance(bets,list) or len(bets)!=3:raise ValueError('The editorial planner must return three competing concepts.')
    for i,bet in enumerate(bets):
        if not isinstance(bet,dict) or not isinstance(bet.get('name'),str) or not isinstance(bet.get('promise'),str):raise ValueError('Invalid editorial concept.')
        bet['id']='B'+str(i+1)
        refs=bet.get('evidence_ids',[])
        if not refs or any(ref not in evidence_ids for ref in refs):raise ValueError('Editorial concept cites an unavailable research source.')
    return bets

def first_questionnaire(bets):
    return {'title':'The Missing Edition / reader needs / synthetic pilot',
        'introduction':'An independent prototype exploring editorial concepts. Synthetic preflight only; no human readership conclusions.',
        'questions':[
            {'label':'Q0','text':'Which best describes your current relationship with paid local news?','type':'single','options':{'1':'Current subscriber','2':'Former subscriber','3':'Non-subscriber'}},
            {'label':'Q1','text':'Which ONE editorial concept would be most useful in your own life?','type':'single','options':{**{str(i+1):b['name']+' — '+b['promise'] for i,b in enumerate(bets)},'4':'None of these'}},
            {'label':'Q2','text':'How useful would the concept you selected be in your own life?','type':'single','options':{'1':'Not useful','2':'Slightly useful','3':'Somewhat useful','4':'Very useful','5':'Extremely useful'}},
            {'label':'Q3','text':'What would stop this concept from becoming something you regularly read?','type':'open'},
            {'label':'Q4','text':'What practical local question do you need help with that existing news rarely answers?','type':'open'}]}

def second_questionnaire(adaptation):
    chosen=adaptation['selected_question']
    return {'title':'The Missing Edition / evidence-driven follow-up / synthetic pilot',
        'introduction':'A follow-up editorial concept test. Synthetic preflight only. Proposed product: '+adaptation['revision']['name']+' — '+adaptation['revision']['promise']+' Recurring sections: '+'; '.join(adaptation['revision']['sections']),
        'questions':[
            {'label':'Q1','text':chosen['question'],'type':'single','options':{'1':'Yes','2':'No','3':'Not sure'}},
            {'label':'Q2','text':'What would have to change for this proposal to become useful enough to read regularly?','type':'open'},
            {'label':'Q3','text':'Which important reader need is still missing from this proposed direction?','type':'open'}]}

def create(store,objective=DEFAULT_OBJECTIVE,limit=6):
    if not isinstance(objective,str) or not 20<=len(objective.strip())<=1000:raise ValueError('Describe the editorial objective in 20–1000 characters.')
    if type(limit) not in (int,float) or not 2<=limit<=6:raise ValueError('Mission ceiling must be between 2 and 6 USDC.')
    data={'objective':objective.strip(),'title':'The Missing Edition','created_at':now(),'status':'queued','stage':'research',
          'provenance':'flashpoint_synthetic','limit_usdc':limit,'start_reserved_usdc':budget()['reserved_usdc'],
          'events':[],'receipts':{},'waves':[],'pause_requested':False}
    id=uuid.uuid4().hex;data['id']=id;store.put('mission',data,id);return data

def save(store,m,stage,message):
    latest=store.get('mission',m['id']) or {}
    m['pause_requested']=latest.get('pause_requested',False)
    m['stage']=stage;m['updated_at']=now()
    if message:m['events'].append({'at':now(),'stage':stage,'message':message})
    m['reserved_usdc']=str(Decimal(budget()['reserved_usdc'])-Decimal(m['start_reserved_usdc']))
    store.put('mission',m,m['id'])
    if m['pause_requested']:raise InterruptedError('Paused after the last completed step. Saved evidence is retained.')

def paid(store,m,key,args,tool='tool_survey'):
    if key in m['receipts']:return m['receipts'][key]
    used=Decimal(budget()['reserved_usdc'])-Decimal(m['start_reserved_usdc'])
    if used+Decimal('.60')>Decimal(str(m['limit_usdc'])):raise ValueError('Mission payment ceiling reached. Saved provider work is retained.')
    save(store,m,m['stage'],'Calling Flashpoint '+tool+' / '+key)
    m['inflight']={'key':key,'tool':tool,'started_at':now()};store.put('mission',m,m['id'])
    receipt=asyncio.run(call(args,tool=tool,timeout=1800 if tool=='panel' else 620))
    m['receipts'][key]=receipt;m.pop('inflight',None);save(store,m,m['stage'],'Saved Flashpoint response / '+key)
    if provider_failed(receipt):raise ValueError('Flashpoint reported a tool error at '+key+'. Inspect its saved receipt.')
    return receipt

def survey(store,m,key,questionnaire):
    brief=('Create and QA-check ONE new UNPUBLISHED DRAFT survey for an explicitly SYNTHETIC exploratory editorial prototype. Planning approval is supplied for the exact instrument below. Build it now. No publishing, emails, real recruitment, paid sample or generated responses in this call. Preserve labels Q0/Q1/etc and option codes exactly; simple single-select and open text only, no routing or quotas. No names or contact information. Return survey_id, conversation_id, status and QA findings as JSON. Specification: '+json.dumps(questionnaire))
    receipt=paid(store,m,key,{'brief':brief})
    fields=receipt_fields(receipt)
    if not fields.get('survey_id') and fields.get('conversation_id'):
        receipt=paid(store,m,key+'_confirm',{'conversation_id':fields['conversation_id'],'brief':'I approve this exact draft plan. Create only the unpublished survey, preserving the provided question labels and codes. No publishing, sample purchase or distribution. Return survey_id and conversation_id.'})
        fields=receipt_fields(receipt)
    if not isinstance(fields.get('survey_id'),str) or not UUID.fullmatch(fields['survey_id']):raise ValueError('Flashpoint did not return a valid survey ID; no audience will be run against an unknown instrument.')
    return fields

def panel(store,m,key,survey_id,objective):
    existing=(m['waves'][0].get('library_panel_id') or m['waves'][0].get('panel_id')) if m['waves'] else None
    args={'action':'run','panel_id':existing,'survey_id':survey_id} if existing else {
        'action':'create_and_run','name':'Missing Edition '+m['id'][:6]+' '+key,
        'num_respondents':8,'survey_id':survey_id,'research_objective':objective,
        'context':AUDIENCE+' This is an illustrative synthetic audience, not representative population data.'}
    result=paid(store,m,key,args,tool='panel')
    job_id=value_from(result,'job_id')
    if job_id:
        async def status():
            # The live tool contract provides a read-only async job status path.
            # No payment signer is attached to status checks.
            async with connection(timeout=30) as session:
                response=await session.call_tool('panel',{'action':'status','job_id':job_id})
                return response.model_dump(mode='json')
        for attempt in range(40):
            result=asyncio.run(status())
            m['receipts'][key+'_status']=result
            statuses=[obj.get('status') for obj in documents(result) if obj.get('status') in ('running','completed','failed','interrupted')]
            state=statuses[-1] if statuses else None
            m['panel_progress']={'job_id':job_id,'status':state,'stage':value_from(result,'stage'),'progress':value_from(result,'progress'),'message':value_from(result,'message')}
            save(store,m,m['stage'],'Flashpoint synthetic cohort: '+str(state or 'checking'))
            if state=='completed':break
            if state in ('failed','interrupted') or provider_failed(result):raise ValueError('Flashpoint synthetic cohort did not complete. Inspect the saved job status.')
            time.sleep(60)
        else:raise ValueError('Synthetic cohort is still running; its job ID and receipts are saved.')
    scope=value_from(result,'analytics_scope') or {}
    if not isinstance(scope,dict):scope={}
    library_id=existing or value_from(m['receipts'][key],'panel_id')
    return {'library_panel_id':library_id,
            'panel_id':scope.get('panel_id') or value_from(result,'panel_id') or library_id,
            'run_id':scope.get('run_id'),'job_id':job_id,
            'provider_status':'completed' if job_id else value_from(result,'status')}

def read_wave(store,m,key,fields,panel_info):
    brief=('Read ONLY actual source=synthetic completed responses for survey '+fields['survey_id']+'. '+
        ('Restrict to panel '+panel_info['panel_id']+'. ' if panel_info.get('panel_id') else '')+
        ('Restrict to run_id '+panel_info['run_id']+'. This is the analytics scope returned by the synthetic worker; use it rather than the library panel ID. ' if panel_info.get('run_id') else '')+
        'Do not generate, simulate, modify or invent responses in this call. Use list_responses/get_response and resolve actual question labels. Return a JSON object with response_count and rows: [{"response_id":"actual persistent ID","source":"synthetic","answers":{"Q0":"stored option code or text","Q1":"stored option code","Q2":"...","Q3":"...","Q4":"..."}}]. Include all completed rows up to 8. Keep the actual answers. If there are none, return rows:[] and report waiting. Do not substitute a narrative summary for the records.')
    scoped_key=key+'_run_'+panel_info['run_id'][:8] if panel_info.get('run_id') else key
    result=paid(store,m,scoped_key,{'survey_id':fields['survey_id'],'conversation_id':fields.get('conversation_id'),'brief':brief})
    return extract_rows(result)

def run(store,id):
    if not RUN_LOCK.acquire(blocking=False):raise ValueError('An editorial mission is already running.')
    m=store.get('mission',id)
    try:
        if not m:raise ValueError('Mission not found.')
        if m.get('status')=='complete':return m
        if m.get('inflight'):raise ValueError('A previous provider call has an unknown outcome. Inspect it before starting another paid request.')
        m['status']='running';m['error']=None
        if 'research' not in m:
            save(store,m,'research','Researching the objective and looking for adjacent mechanisms')
            m['research']=live(m['objective'],2,'adaptive');save(store,m,'research','Saved live research, citations and counterevidence')
        if 'bets' not in m:
            save(store,m,'concepts','Designing three competing editorial products')
            result=model('Develop three distinctive, practical editorial product concepts for this objective. These are proposals, not reported news or validated demand. Tie each to supplied source IDs. Return JSON {"bets":[{"name":"short memorable name","promise":"one reader job this serves","reader":"who is underserved","sections":["three recurring sections"],"risk":"why it might fail","evidence_ids":["L1"]}]}. Avoid generic news summaries. Keep each prose field under 45 words. Preserve the needs of minority audience segments. '+json.dumps({'objective':m['objective'],'research':m['research']}),max_tokens=2200,schema=BET_SCHEMA)
            m['bets']=validate_bets(result,{e['id'] for e in m['research']['evidence']});m['initial_bet']=m['bets'][0]['id']
            save(store,m,'concepts','Saved the initial concepts before seeing audience answers')
        if len(m['waves'])<1:
            save(store,m,'wave_1','Creating the first study, then running a real Flashpoint synthetic audience')
            questionnaire=first_questionnaire(m['bets']);fields=survey(store,m,'survey_1',questionnaire)
            panel_info=panel(store,m,'panel_1',fields['survey_id'],m['objective'])
            rows=read_wave(store,m,'results_1',fields,panel_info)
            m['waves'].append({'number':1,'questionnaire':questionnaire,**fields,**panel_info,'rows':rows,'summary':summarize(rows,1)})
            save(store,m,'wave_1','Saved provider response rows and their synthetic provenance')
        if 'adaptation' not in m:
            save(store,m,'adapt','Choosing the next question from the observed disagreement')
            first=m['waves'][0]
            result=model('You are adapting an editorial research mission from ACTUAL PROVIDER-RUN SYNTHETIC data, not humans. Return JSON {"learned":"what these fictional answers suggest","dissent":"a minority need not to erase","revision":{"name":"revised editorial product","promise":"reader benefit","sections":["3 sections"]},"questions":[{"question":"a neutral yes/no question that could change the editorial decision","p_yes":0.5,"decision_impact":0.8,"coverage_gap":0.7,"response_ids":["actual ID"],"if_yes":"specific editorial change","if_no":"different specific editorial change"}]}. Propose three competing follow-up questions. Keep every prose field under 40 words and each question under 30 words; return compact valid JSON. p_yes/impact/gap are explicitly heuristic guesses, not measured probabilities. Cite existing response IDs only. Do not force a positive result or invent demand. '+json.dumps({'objective':m['objective'],'bets':m['bets'],'first_wave':first['rows'],'summary':first['summary']}),max_tokens=4200,schema=ADAPT_SCHEMA)
            ranked=rank_questions(result.get('questions',[]),{r['id'] for r in first['rows']})
            if not isinstance(result.get('revision'),dict):raise ValueError('No revised editorial concept was returned.')
            m['adaptation']={k:result.get(k) for k in ('learned','dissent','revision')};m['adaptation'].update(ranked_questions=ranked,selected_question=ranked[0])
            save(store,m,'adapt','Committed the selected question and its yes/no decision branches before wave two')
        if len(m['waves'])<2:
            save(store,m,'wave_2','Testing the selected uncertainty with a second Flashpoint synthetic cohort')
            questionnaire=second_questionnaire(m['adaptation']);fields=survey(store,m,'survey_2',questionnaire)
            panel_info=panel(store,m,'panel_2',fields['survey_id'],m['objective']+' Follow-up: '+m['adaptation']['selected_question']['question'])
            rows=read_wave(store,m,'results_2',fields,panel_info)
            m['waves'].append({'number':2,'questionnaire':questionnaire,**fields,**panel_info,'rows':rows,'summary':summarize(rows,2)})
            save(store,m,'wave_2','Saved the second cohort separately; this is not a paired human study')
        if 'edition' not in m:
            save(store,m,'edition','Turning the evidence into a revised concept edition')
            counts=m['waves'][1]['summary']['counts'];question=m['adaptation']['selected_question']
            branch='if_yes' if counts['yes']>counts['no']+counts['unsure'] else 'if_no' if counts['no']>counts['yes']+counts['unsure'] else 'inconclusive'
            decision=question.get(branch,'Keep both directions open; the synthetic follow-up is inconclusive.')
            valid_ids={row['id'] for wave in m['waves'] for row in wave['rows']}
            result=model('Build an original, readable concept newspaper edition responding to this mission. This is a PROTOTYPE of editorial products, not reported news; synthetic feedback is not human evidence. Return JSON {"masthead":"short edition name","deck":"editorial promise","lead":{"headline":"a story pitch, not an invented news event","standfirst":"why readers might use this recurring coverage","section":"section","response_ids":["actual ID"]},"stories":[{"headline":"3 additional story pitches","standfirst":"reader benefit","section":"section","response_ids":["actual ID"]}],"minority_corner":{"headline":"a service for an overlooked segment","standfirst":"preserve the dissenting need","section":"section","response_ids":["actual ID"]},"what_changed":"explain the material change from the initial concepts","next_human_test":"what humans must validate"}. Do not invent real-world events, quotations, subscriptions, measured lift, or claims of affiliation with a newspaper. Keep each headline under 14 words and each standfirst under 45 words. Keep what_changed and next_human_test under 70 words each. Tie each story to existing response IDs. '+json.dumps({'objective':m['objective'],'original_bets':m['bets'],'adaptation':m['adaptation'],'wave_2':m['waves'][1]['rows'],'committed_decision':decision,'branch':branch}),max_tokens=4000,schema=EDITION_SCHEMA)
            stories=[result.get('lead',{}),*result.get('stories',[]),result.get('minority_corner',{})]
            if not result.get('masthead') or len(stories)<3:raise ValueError('The edition is incomplete.')
            for story in stories:
                if not isinstance(story,dict) or not story.get('headline') or not story.get('response_ids') or any(r not in valid_ids for r in story['response_ids']):raise ValueError('A story pitch cites unavailable audience evidence.')
            m['edition']=result;m['decision']={'branch':branch,'action':decision,'counts':counts,'note':'Exploratory synthetic result, not a causal effect or human market validation.'}
        m['status']='complete';save(store,m,'edition','Mission complete: two provider-run waves, a committed decision and a revised edition')
    except InterruptedError as error:
        m['status']='paused';m['error']=str(error);store.put('mission',m,id)
    except Exception as error:
        if m:
            m['status']='needs_attention';m['error']=str(error)[:400];m['updated_at']=now();store.put('mission',m,id)
    finally:RUN_LOCK.release()
    return m

def public(m):
    result=copy.deepcopy(m);result['receipts']={key:{'tool_error':bool(value.get('isError')),'text':receipt_text(value)} for key,value in m.get('receipts',{}).items()}
    return result

def edition_html(m):
    e=m.get('edition')
    if not e:raise ValueError('This mission has not produced an edition yet.')
    esc=lambda text:html.escape(str(text))
    issue_date=datetime.fromisoformat(m['created_at']).astimezone(ZoneInfo('America/New_York')).date().isoformat() if len(m['created_at'])>10 else m['created_at']
    def story(item,klass=''):
        refs=' · '.join('<a href="#response-'+esc(i)+'">'+esc(i)+'</a>' for i in item.get('response_ids',[]))
        return '<article class="'+klass+'"><span class="section">'+esc(item.get('section','Reader need'))+'</span><h2>'+esc(item['headline'])+'</h2><p>'+esc(item.get('standfirst',''))+'</p><small>Synthetic evidence: '+refs+'</small></article>'
    evidence=''.join('<details id="response-'+esc(row['id'])+'"><summary>Wave '+str(wave['number'])+' / '+esc(row['id'])+'</summary><pre>'+esc(json.dumps(row['answers'],ensure_ascii=False,indent=2))+'</pre></details>' for wave in m.get('waves',[]) for row in wave['rows'])
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(e['masthead'])+' — concept edition</title><link rel="stylesheet" href="/edition.css"></head><body class="paper"><header><span>Sideways / The Missing Edition</span><span>Editorial concept · '+esc(issue_date)+'</span></header><h1>'+esc(e['masthead'])+'</h1><p class="deck">'+esc(e.get('deck',''))+'</p><div class="provenance">CONCEPT EDITION · FLASHPOINT SYNTHETIC FEEDBACK · STORY PITCHES, NOT REPORTED NEWS</div><main>'+story(e['lead'],'lead')+'<div class="columns">'+''.join(story(item) for item in e.get('stories',[]))+'</div>'+story(e['minority_corner'],'minority')+'</main><footer><h3>What changed</h3><p>'+esc(e.get('what_changed',''))+'</p><h3>Decision checkpoint</h3><p>'+esc(m.get('decision',{}).get('action',''))+'</p><h3>Next human test</h3><p>'+esc(e.get('next_human_test',''))+'</p><p>Independent research prototype. No newspaper affiliation or human readership validation is claimed.</p><h3>The response records behind this edition</h3>'+evidence+'</footer></body></html>'
