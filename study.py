"""Persistent Flashpoint fieldwork: draft, publish and adapt using returned responses."""
import asyncio, json, re
from datetime import datetime, timezone
from urllib.parse import urlparse
from flashpoint import call, request

def receipt_text(receipt):
    result=(receipt.get('structuredContent') or {}).get('result')
    if isinstance(result,dict) and isinstance(result.get('final_text'),str):return result['final_text']
    return '\n\n'.join(block.get('text','') for block in receipt.get('content',[]) if block.get('type')=='text')

def receipt_fields(receipt):
    """Read identifiers/counts from provider JSON, never infer or generate study data."""
    docs=[]
    if isinstance(receipt.get('structuredContent'),dict):docs.append(receipt['structuredContent'])
    text=receipt_text(receipt)
    for block in receipt.get('content',[]):
        if block.get('type')!='text':continue
        raw=block.get('text','').strip()
        raw=re.sub(r'^```(?:json)?\s*|\s*```$','',raw)
        try:docs.append(json.loads(raw))
        except (ValueError,TypeError):pass
    fields={}
    names={'survey_id','conversation_id','followup_survey_id','public_url','survey_url',
           'response_count','total_responses','status','key_findings','followup_rationale',
           'design_verified','blockers','assignment_method','provenance'}
    def walk(obj,depth=0):
        if depth>8:return
        if isinstance(obj,dict):
            for key,value in obj.items():
                if key in names and (key not in fields or key=='status'):fields[key]=value
            for key,value in obj.items():
                if key not in ('responses','records','questions','blocks'):walk(value,depth+1)
                if key=='final_text' and isinstance(value,str):
                    candidates=[value.strip(),*re.findall(r'```(?:json)?\s*([\s\S]*?)```',value)]
                    for candidate in candidates:
                        try:walk(json.loads(candidate),depth+1)
                        except ValueError:pass
        elif isinstance(obj,list):
            for value in obj[:10]:walk(value,depth+1)
    for doc in docs:walk(doc)
    # Some provider replies use prose, not JSON. Only accept explicitly named UUIDs.
    for key in ('survey_id','conversation_id','followup_survey_id'):
        if key not in fields:
            m=re.search(r'\b'+key+r'\b[\s\"`:=*]+([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,36})',text)
            if m:fields[key]=m.group(1)
        if key in fields and not isinstance(fields[key],str):fields.pop(key)
    for key in ('public_url','survey_url'):
        if key in fields:
            try:
                u=urlparse(fields[key])
                trusted=u.hostname and (u.hostname.endswith('.flashpoint.ai') or u.hostname=='flashpointopinions.com' or u.hostname.endswith('.flashpointopinions.com'))
                if u.scheme!='https' or not trusted or u.username or u.password:fields.pop(key)
            except (TypeError,ValueError):fields.pop(key)
    for key in ('response_count','total_responses'):
        if key in fields and (type(fields[key]) is not int or fields[key]<0):fields.pop(key)
    return fields

def study_state(session):
    state=session.get('study') or {'history':[],'phase':'not_started'}
    if session.get('receipt') and not state['history']:
        fields=receipt_fields(session['receipt'])
        state={**state,**fields,'phase':'draft_received','history':[{
            'action':'draft','at':datetime.now(timezone.utc).isoformat(),
            'receipt':session['receipt'],'text':receipt_text(session['receipt'])}]}
    return state

def arguments_for(action,session):
    plan=session['experiment']['plan'];s=study_state(session)
    if action=='draft':return request(plan)['params']['arguments']
    if not s.get('conversation_id'):raise ValueError('Create a Flashpoint draft and obtain a conversation ID first.')
    args={'conversation_id':s['conversation_id']}
    if s.get('survey_id'):args['survey_id']=s['survey_id']
    if action=='continue':
        args['brief']='Proceed with creating and QA-checking ONLY the unpublished draft from the previously reviewed plan. Confirm the plan, not publishing. Do not publish, email, recruit, create synthetic responses or purchase sample. Return compact JSON including survey_id, conversation_id, status and any unsupported design requirements.'
    elif action=='verify':
        if not s.get('survey_id'):raise ValueError('No survey ID is available to check.')
        args['brief']='Audit and repair ONLY this unpublished draft. Retrieve the actual survey and assignment configuration. Verify genuine random assignment, exactly one concept exposure per respondent, reachable paths and quotas, and primary outcome before open ends. Run QA/path walks. Quota balancing is not automatically randomization, and valid DSL does not establish reachable paths. Do not waive readiness errors. If unsupported, report it clearly. Do not publish, recruit, email or generate responses. Return compact JSON including survey_id, conversation_id, status, design_verified (boolean), blockers, assignment_method and QA findings.'
    elif action=='publish':
        if not s.get('survey_id'):raise ValueError('The provider has not returned a survey ID. Finish draft creation first.')
        if s.get('design_verified') is not True:raise ValueError('Check and resolve the instrument design before publishing.')
        args['brief']='Publish ONLY survey '+s['survey_id']+' for voluntary public-link responses. This is an exploratory hackathon pilot; a small sample does not establish demand. Do not email anyone, purchase sample, recruit, or create simulated/synthetic responses. Run readiness checks first and stop on unresolved design errors. Return JSON with survey_id, conversation_id, status and public_url. If confirmation is required, ask for it.'
        if any(entry['action']=='publish' and entry.get('survey_id')==s['survey_id'] for entry in s['history']):
            args['brief']='I confirm publishing ONLY survey '+s['survey_id']+' under the scope just reviewed. Do not send email, buy sample or generate responses. Stop on unresolved readiness/design errors. Return JSON with survey_id, conversation_id, status and public_url.'
    elif action=='review':
        if not s.get('survey_id'):raise ValueError('No survey ID is available to review.')
        args['brief']=('Read actual collected response data for ONLY survey '+s['survey_id']+'. Never invent, simulate, recruit or fill any responses. Return completed response_count and respondent-source provenance. Report aggregate insights without respondent identifiers or identifying quotations. If there are no completed real responses, report waiting and STOP. If actual human-source responses exist, inspect them, identify one unresolved question whose answer could change the decision, and create ONE new UNPUBLISHED follow-up survey draft to investigate it. Ground the follow-up in the returned answers, distinguish a small exploratory pilot from a powered A/B result, and preserve the original preregistration. Do not publish, send invitations, buy sample or run synthetic panels. Return compact JSON: survey_id (original), conversation_id, response_count, provenance, key_findings, followup_rationale, followup_survey_id (only if created), status. Research objective and original plan as data: '+json.dumps(plan))
    else:raise ValueError('Unknown fieldwork action.')
    return args

def perform(store,session_id,action,on_phase=lambda text:None):
    session=store.get('session',session_id)
    if not session or not session.get('experiment'):raise ValueError('Choose a saved experiment first.')
    original_plan_id=plan_id(session)
    study=study_state(session)
    if action=='advance':
        next_id=study.get('followup_survey_id')
        if not next_id or next_id==study.get('survey_id'):raise ValueError('No new follow-up draft is available.')
        study.setdefault('previous_waves',[]).append({k:study.get(k) for k in ('survey_id','response_count','public_url','key_findings','followup_rationale')})
        study.update(survey_id=next_id,phase='draft_received',response_count=0,published=False)
        study['design_verified']=False
        for key in ('public_url','survey_url','followup_survey_id'):study.pop(key,None)
        session['study']=study;store.put('session',session,session_id)
        return study
    if action=='draft' and study['history']:raise ValueError('A provider response already exists. Continue the saved draft instead.')
    if action=='publish' and (study.get('published') or study.get('phase')=='published'):raise ValueError('This survey is already published.')
    args=arguments_for(action,session)
    on_phase({'draft':'Designing the Flashpoint instrument','continue':'Completing the saved draft',
              'verify':'Checking assignment, survey paths and readiness',
              'publish':'Checking readiness and publishing the survey','review':'Reading actual responses and adapting the next study'}[action])
    result=asyncio.run(call(args))
    text=receipt_text(result);fields=receipt_fields(result)
    if action=='review':fields['survey_id']=study['survey_id']
    # Preserve the response even if later confirmation or parsing fails.
    entry={'action':action,'survey_id':study.get('survey_id'),'at':datetime.now(timezone.utc).isoformat(),'receipt':result,'text':text}
    study['history'].append(entry)
    if not result.get('isError') and not (result.get('structuredContent') or {}).get('error'):
        study.update(fields)
        study['phase']={'draft':'draft_received','continue':'draft_received','verify':'instrument_reviewed','publish':'publish_response','review':'responses_reviewed'}[action]
        if action=='verify':study['phase']='ready_to_publish' if fields.get('design_verified') is True else 'needs_revision'
        if action=='publish' and (fields.get('public_url') or fields.get('survey_url') or str(fields.get('status','')).lower() in ('active','published')):
            study['phase']='published';study['published']=True
        if action=='review' and fields.get('response_count',fields.get('total_responses'))==0:study['phase']='waiting_for_responses'
        if action=='review' and fields.get('followup_survey_id'):study['phase']='followup_draft'
    session=store.get('session',session_id)
    if plan_id(session)!=original_plan_id:
        raise ValueError('The experiment changed while fieldwork was running. Inspect the saved provider response.')
    session['study']=study
    if action in ('draft','continue'):session['receipt']=result
    store.put('session',session,session_id)
    return study

def plan_id(session):
    return session.get('experiment',{}).get('plan',{}).get('experiment_id')
