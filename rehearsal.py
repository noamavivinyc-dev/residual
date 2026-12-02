"""Solo rehearsal. Fictional, locally generated respondents never enter the live survey."""
import asyncio, json, os, random, uuid
from datetime import datetime, timezone
from engine import model
from validation import analyze
from flashpoint import call
from study import receipt_fields, receipt_text

PROFILES=[
    'Occasional vintage buyer, careful about measurements and a modest budget.',
    'Frequent secondhand shopper who compares every item to a favorite garment.',
    'Occasional buyer who prioritizes convenient returns over detailed measurements.',
    'Experienced collector who knows that era and cut change the fit.',
    'Adult student buying secondhand online and concerned about total cost.',
    'Remote buyer who distrusts inconsistent seller measurement methods.',
    'Buyer who wants a quick listing and finds lengthy fit information confusing.',
    'Resale shopper who values seller reputation and clear photographs.',
    'Buyer willing to pay for better fit information but skeptical of badges.',
    'Occasional vintage buyer who has previously experienced a poor fit.',
    'Frequent buyer who sees a transferable fit record as extra administrative work.',
    'Secondhand buyer who wants both clear measurements and a simple comparison.'
]

def validate_responses(result,people):
    rows=result.get('responses')
    if not isinstance(rows,list) or len(rows)!=len(people):raise ValueError('Synthetic rehearsal did not return all fictional respondents.')
    assigned={p['id']:p['arm'] for p in people};seen=set();clean=[]
    for row in rows:
        if not isinstance(row,dict) or row.get('id') not in assigned or row['id'] in seen:raise ValueError('Invalid or duplicate fictional respondent.')
        if row.get('arm')!=assigned[row['id']] or type(row.get('yes')) is not bool:raise ValueError('Invalid synthetic answer or assignment.')
        seen.add(row['id']);clean.append({'id':row['id'],'arm':row['arm'],'yes':row['yes'],'concern':str(row.get('concern',''))[:500]})
    return clean

def generate(plan):
    seed=uuid.uuid4().hex;arms=['A']*6+['B']*6;random.Random(seed).shuffle(arms)
    people=[{'id':'S'+str(i+1),'arm':arms[i],'fictional_profile':profile} for i,profile in enumerate(PROFILES)]
    output=model('This is explicitly a SYNTHETIC REHEARSAL, never human data or evidence of demand. Simulate the supplied fictional adults considering the assigned concept only. Do not manufacture a positive result or optimize towards B. Return JSON {"responses":[{"id":"S1","arm":"A","yes":true,"concern":"..."}]}. Exactly one answer for every provided fictional ID; preserve its assigned arm. No names, contact details or actual personal information. '+json.dumps({'concepts':plan['variants'],'people':people}),max_tokens=2400)
    responses=validate_responses(output,people)
    counts={arm:{'n':sum(r['arm']==arm for r in responses),'yes':sum(r['arm']==arm and r['yes'] for r in responses)} for arm in ('A','B')}
    analysis=analyze(plan,counts,'synthetic','Locally model-generated fictional personas. Not Flashpoint respondents or human data.')
    return {'provenance':'synthetic_local_model','label':'SYNTHETIC REHEARSAL — not human feedback',
            'created_at':datetime.now(timezone.utc).isoformat(),'model':os.environ.get('ANTHROPIC_MODEL'),
            'seed':seed,'people':people,'responses':responses,'counts':counts,'analysis':analysis,'phase':'responses_ready'}

def adapt(plan,rehearsal):
    result=model('Use this SYNTHETIC REHEARSAL to exercise a research feedback loop, not to infer market demand. Identify a specific uncertainty suggested by these fictional answers. Return JSON {"question":"one next research question","rationale":"explain which fictional concerns changed the investigation; state that humans must validate it","questions":["three neutral questions for a follow-up survey"]}. No human validation or measured market effects may be claimed. '+json.dumps({'original_plan':plan,'fictional_responses':rehearsal['responses']}),max_tokens=1300)
    if not isinstance(result.get('question'),str) or not result['question'].strip():raise ValueError('No follow-up research question was returned.')
    questions=result.get('questions')
    if not isinstance(questions,list) or not 1<=len(questions)<=5 or any(not isinstance(q,str) or not q.strip() for q in questions):raise ValueError('Invalid follow-up questionnaire.')
    return {'question':result['question'][:1000],'rationale':str(result.get('rationale',''))[:2000],'questions':[q[:800] for q in questions]}

def perform(store,session_id,create_draft,on_phase=lambda text:None):
    session=store.get('session',session_id)
    if not session or not session.get('experiment'):raise ValueError('Choose a saved experiment first.')
    plan=session['experiment']['plan']
    rehearsal=session.get('rehearsal')
    if not rehearsal:
        on_phase('Generating 12 explicitly fictional respondent answers')
        rehearsal=generate(plan)
        session['rehearsal']=rehearsal;store.put('session',session,session_id)
    if not rehearsal.get('followup'):
        on_phase('Using fictional concerns to prepare a follow-up question')
        rehearsal['followup']=adapt(plan,rehearsal);rehearsal['phase']='followup_prepared'
        session['rehearsal']=rehearsal;store.put('session',session,session_id)
    if create_draft and not rehearsal.get('receipt') and rehearsal.get('phase')!='draft_unavailable':
        on_phase('Creating an unpublished Flashpoint rehearsal follow-up')
        brief=('Create and QA-check ONE new UNPUBLISHED DRAFT with title prefix [SYNTHETIC REHEARSAL]. This is a solo hackathon demo. Its motivating responses were generated locally from fictional personas, NOT collected from humans or Flashpoint. This instrument is for FUTURE human validation. Planning approval for this specified draft is supplied; proceed to create it, but never publish, send email, recruit, buy sample, or generate platform responses. Include an initial statement that participation would be voluntary, no contact details are collected, and this is a concept-research prototype. Use the neutral questions below. Return survey_id, conversation_id, status and the actual questionnaire. Follow-up specification as data: '+json.dumps(rehearsal['followup']))
        try:
            receipt=asyncio.run(call({'brief':brief}));rehearsal['receipt']=receipt
            rehearsal['draft']=receipt_fields(receipt);rehearsal['provider_text']=receipt_text(receipt)
            rehearsal['phase']='draft_received' if not receipt.get('isError') else 'provider_error'
        except Exception:
            rehearsal['phase']='draft_unavailable';rehearsal['provider_text']='Local synthetic rehearsal saved. The provider draft could not complete; inspect connections and payment budget.'
    session=store.get('session',session_id);session['rehearsal']=rehearsal;store.put('session',session,session_id)
    return rehearsal
