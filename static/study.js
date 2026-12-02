/* Live fieldwork follows the saved provider conversation; no keys enter the browser. */
'use strict';
const fieldwork = document.createElement('section');
fieldwork.className = 'fieldwork';
fieldwork.innerHTML = `<div class="eyebrow">LIVE / THE HUMAN FEEDBACK LOOP</div>
<div class="fieldwork-heading"><h2>Let people change the direction.</h2><span id="fieldworkPhase" class="tag">Not started</span></div>
<p class="muted">Create a real instrument, collect voluntary answers, then let the agent decide what to investigate next.</p>
<div class="fieldwork-steps" aria-label="Research loop"><span>01 <b>Design</b></span><i>→</i><span>02 <b>Listen</b></span><i>→</i><span>03 <b>Adapt</b></span><i>↺</i></div>
<div id="fieldworkStats" class="fieldwork-stats"></div><div class="button-row">
<button id="fieldworkDraft" class="primary-button">Create survey draft</button>
<button id="fieldworkVerify" class="secondary-button" disabled>Check instrument</button>
<button id="fieldworkPublish" class="secondary-button" disabled>Publish survey</button>
<button id="fieldworkReview" class="secondary-button" disabled>Read responses & adapt</button>
<button id="fieldworkAdvance" class="secondary-button" hidden>Use follow-up draft →</button></div>
<div class="solo-rehearsal"><div class="eyebrow">BUILDING SOLO?</div><h3>Rehearse the loop without respondents.</h3><p class="muted">Generate 12 fictional answers, inspect their limits, and prepare a follow-up instrument. This stays separate from the live survey and never counts as human feedback.</p><button id="fieldworkSolo" class="secondary-button">Run solo rehearsal</button><div id="soloReport"></div></div>
<div id="fieldworkLink" class="fieldwork-link" hidden><span>YOUR VOLUNTARY RESPONSE LINK</span><a id="publicSurvey" target="_blank" rel="noopener noreferrer"></a><button id="copySurvey" class="text-button">Copy link ↗</button></div>
<p id="fieldworkBudget" class="quiet-note"></p><div id="fieldworkReport"></div>`;
document.querySelector('.handoff').after(fieldwork);
const fieldworkDialog=document.createElement('dialog');
fieldworkDialog.className='context-dialog';
fieldworkDialog.setAttribute('aria-labelledby','fieldworkDialogTitle');
fieldworkDialog.innerHTML='<header class="drawer-header"><h2 id="fieldworkDialogTitle">Review fieldwork action</h2></header><div class="drawer-content"><p id="fieldworkScope"></p><p class="quiet-note">Calls can take several minutes. The saved response remains available after a refresh.</p><div class="button-row"><button id="fieldworkCancel" class="secondary-button">Cancel</button><button id="fieldworkConfirm" class="primary-button">Run this step</button></div></div>';
document.body.append(fieldworkDialog);
let pendingFieldworkAction=null;
function renderFieldwork(){
    if(!state.draft)return;
    const s=state.study||{history:[]};const published=s.published||s.phase==='published';
    const experimentStatus=document.getElementById('experimentStatus');
    if(experimentStatus)experimentStatus.textContent=published?'Collecting responses':s.survey_id?'Flashpoint draft':'Proposed';
    $('submitDraft').hidden=true;
    $('fieldworkPhase').textContent=(s.phase||'not started').replaceAll('_',' ');
    const exists=!!s.history?.length;
    $('fieldworkDraft').textContent=exists?'Continue unpublished draft':'Create survey draft';
    $('fieldworkDraft').disabled=!state.config?.flashpoint||state.busy||published||!!s.survey_id;
    $('fieldworkVerify').disabled=!s.survey_id||published||state.busy;
    $('fieldworkPublish').disabled=!s.survey_id||s.design_verified!==true||published||state.busy;
    const publishedBefore=s.history?.some(entry=>entry.action==='publish'&&entry.survey_id===s.survey_id);
    $('fieldworkPublish').textContent=published?'Survey published':publishedBefore?'Confirm publishing':'Publish survey';
    $('fieldworkReview').disabled=!s.survey_id||state.busy;
    $('fieldworkAdvance').hidden=!s.followup_survey_id||s.followup_survey_id===s.survey_id;
    const stats=clean('fieldworkStats');
    for(const [label,value] of [['Survey ID',s.survey_id||'Awaiting provider'],['Completed responses',s.response_count??s.total_responses??'Not checked'],['Research wave',(s.previous_waves?.length||0)+1]]){
        const cell=add(stats,'div');add(cell,'span',label);add(cell,'strong',String(value));
    }
    const url=s.public_url||s.survey_url;
    $('fieldworkLink').hidden=!url;
    if(url){$('publicSurvey').href=url;$('publicSurvey').textContent=url;}
    const b=state.config?.payment_budget;
    $('fieldworkBudget').textContent=b?`${b.remaining_usdc} USDC available within this app’s ${b.cap_usdc} USDC ceiling. Maximum $0.60 per call. No invitations or paid respondents are purchased here.`:'Uses your Flashpoint account. No invitations or paid respondents are purchased here.';
    const report=clean('fieldworkReport');
    if(s.key_findings)add(report,'p',typeof s.key_findings==='string'?s.key_findings:JSON.stringify(s.key_findings),'fieldwork-finding');
    if(s.followup_rationale)add(report,'p','Next question · '+String(s.followup_rationale),'fieldwork-finding');
    if(s.history?.length){
        const last=s.history[s.history.length-1];
        add(report,'p',last.receipt?.isError?'Provider reported an error. Inspect the receipt before retrying.':s.phase==='waiting_for_responses'?'Waiting for actual answers. Share the survey link, then review again.':'Latest provider response · '+last.action,'quiet-note');
        const details=add(report,'details',undefined,'specification');add(details,'summary','Inspect the provider’s response');add(details,'pre',last.text||JSON.stringify(last.receipt,null,2));
        const saveButton=add(report,'button','Export fieldwork record','text-button');saveButton.onclick=()=>save('sideways-fieldwork.json',s);
    }
    $('fieldworkSolo').disabled=state.busy||!state.config?.live;
    $('fieldworkSolo').textContent=state.rehearsal?'Open saved solo rehearsal':'Run solo rehearsal';
    const solo=clean('soloReport');const r=state.rehearsal;
    if(r){
        add(solo,'p',r.label,'warning');
        add(solo,'p',`Fictional opt-ins: A ${r.counts.A.yes}/${r.counts.A.n}; B ${r.counts.B.yes}/${r.counts.B.n}. ${r.analysis.decision}`);
        if(r.followup){add(solo,'h3',r.followup.question);add(solo,'p',r.followup.rationale);const list=add(solo,'ol');for(const question of r.followup.questions)add(list,'li',question);}
        if(r.draft?.survey_id)add(solo,'p','Unpublished Flashpoint rehearsal draft · '+r.draft.survey_id,'quiet-note');
        if(r.provider_text){const d=add(solo,'details',undefined,'specification');add(d,'summary','Inspect rehearsal provider response');add(d,'pre',r.provider_text);}
        const download=add(solo,'button','Export synthetic rehearsal','text-button');download.onclick=()=>save('sideways-synthetic-rehearsal.json',r);
    }
}
function reviewFieldwork(action){
    if(state.busy)return;
    pendingFieldworkAction=action;
    const scopes={draft:'Create one unpublished survey from this saved preregistration. No publishing, emails, recruitment or synthetic responses.',continue:'Continue the existing provider conversation to complete its unpublished draft. No publishing or outreach.',verify:'Inspect and repair the actual assignment, exposure paths and readiness findings. Stop on unsupported design requirements. No publishing or response collection.',publish:'Publish only this survey and return its public response link. No emails, paid audience or generated responses. A second confirmation may be requested by Flashpoint.',review:'Read actual responses. If real answers exist, analyze their evidence gaps and prepare one unpublished follow-up draft. If there are none, wait. No publishing, outreach or generated data.',advance:'Make the saved follow-up draft the current study. Earlier waves remain in the fieldwork record. This step makes no provider call.'};
    scopes.solo='Generate 12 explicitly fictional responses locally using Anthropic, then use their concerns to prepare follow-up questions. If Flashpoint is connected, request one unpublished rehearsal draft (maximum $0.60). No answers are written to the live survey. These data cannot validate human demand.';
    $('fieldworkScope').textContent=scopes[action];fieldworkDialog.showModal();
}
async function pollFieldwork(id){
    for(;;){
        const job=await request('/api/jobs/'+id);status(job.phase+'…');
        if(job.status==='failed')throw Error(job.error);
        if(job.status==='complete'){
            localStorage.removeItem('sidewaysFieldworkJob');setBusy(false);await refreshConfig();await history();await loadSession(job.session_id);switchTab('experiment');renderFieldwork();status('Fieldwork saved. Inspect the provider response.');return;
        }
        await new Promise(resolve=>setTimeout(resolve,1200));
    }
}
$('fieldworkDraft').onclick=()=>reviewFieldwork(state.study?.history?.length?'continue':'draft');
$('fieldworkVerify').onclick=()=>reviewFieldwork('verify');
$('fieldworkPublish').onclick=()=>reviewFieldwork('publish');
$('fieldworkReview').onclick=()=>reviewFieldwork('review');
$('fieldworkAdvance').onclick=()=>reviewFieldwork('advance');
$('fieldworkSolo').onclick=()=>{if(state.rehearsal){$('soloReport').scrollIntoView({block:'center'});return;}reviewFieldwork('solo');};
$('copySurvey').onclick=async()=>{try{await navigator.clipboard.writeText($('publicSurvey').href);toast('Survey link copied.');}catch{toast('Copy the survey link displayed above.');}};
$('fieldworkCancel').onclick=()=>fieldworkDialog.close();
$('fieldworkConfirm').onclick=async()=>{
    fieldworkDialog.close();setBusy(true);renderFieldwork();
    try{
        const job=await request(pendingFieldworkAction==='solo'?'/api/rehearsal':'/api/study',{session_id:state.sessionId,action:pendingFieldworkAction,approve:true,create_draft:pendingFieldworkAction==='solo'&&!!state.config.flashpoint});
        localStorage.setItem('sidewaysFieldworkJob',job.job_id);await pollFieldwork(job.job_id);
    }catch(e){localStorage.removeItem('sidewaysFieldworkJob');status(e.message,true);}
    finally{setBusy(false);renderFieldwork();}
};
const activeFieldwork=localStorage.getItem('sidewaysFieldworkJob');
if(activeFieldwork){setBusy(true);pollFieldwork(activeFieldwork).catch(e=>{localStorage.removeItem('sidewaysFieldworkJob');setBusy(false);status(e.message,true);});}
