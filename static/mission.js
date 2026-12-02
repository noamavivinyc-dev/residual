'use strict';
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const put=(parent,tag,text,cls)=>{const el=make(tag,text,cls);parent.append(el);return el;};
const clear=id=>{const el=$(id);el.replaceChildren();return el;};
const stageKeys=['research','concepts','wave_1','adapt','wave_2','edition'];
const stageNames=['Explore','Propose','Listen','Question','Ask again','Create'];
let current=null,config=null,pollTimer=null,replayTimer=null,replayIndex=null,toastTimer=null;
async function api(path,body){const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error||'The request could not finish.');return data;}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5000);}
function formatTime(date){return new Date(date).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}
function visible(stage){return replayIndex===null||stageKeys.indexOf(stage)<=replayIndex;}
function showWorkspace(){ $('hero').hidden=true;$('workspace').hidden=false; }
function drawBars(container,summary,labels){
    const head=put(container,'div',undefined,'wave-title');put(head,'span','COMPLETED SYNTHETIC RESPONSES');put(head,'b',String(summary.n));
    const max=Math.max(...Object.values(summary.counts));
    for(const [key,count] of Object.entries(summary.counts)){
        const row=put(container,'div',undefined,'bar-row'+(count===max&&count?' winning':''));put(row,'span',labels[key]||key);
        const track=put(row,'div',undefined,'bar-track');const fill=put(track,'div',undefined,'bar');fill.style.width=(100*count/Math.max(summary.n,1))+'%';put(row,'span',count+'/'+summary.n);
    }
    put(container,'p',summary.note,'small');if(summary.uncoded)put(container,'p',summary.uncoded+' responses have unmapped answer codes; inspect the rows.','small');
}
function story(parent,item,cls){
    if(!item)return;const article=put(parent,'article',undefined,cls);put(article,'span',item.section||'Reader need','section-label');put(article,'h3',item.headline);put(article,'p',item.standfirst);
    const evidence=put(article,'details',undefined,'story-evidence');put(evidence,'summary','Why this exists / '+item.response_ids.length+' reader records');
    for(const id of item.response_ids){const row=current.waves.flatMap(w=>w.rows).find(r=>r.id===id);if(!row)continue;const voice=put(evidence,'blockquote');put(voice,'p',String(row.answers.Q3||row.answers.Q2||''));put(voice,'small','FLASHPOINT SYNTHETIC / '+id);}
}
function render(m){
    current=m;showWorkspace();const active=m.status==='running'||m.status==='queued';const idx=stageKeys.indexOf(m.stage);
    $('missionLabel').textContent=m.recorded?'RECORDED PROVIDER RUN / NO NEW CALLS':'EDITORIAL MISSION / '+m.id.slice(0,8);
    $('missionTitle').textContent=m.edition&&visible('edition')?m.edition.masthead:'A better question changes the story.';
    $('missionObjective').textContent=m.objective;$('spendLabel').textContent=(m.reserved_usdc||'0')+' / '+m.limit_usdc+' USDC authorized';
    $('missionStatus').textContent=replayIndex!==null?'Recorded replay':m.status.replaceAll('_',' ');
    $('sourceLabel').textContent='FLASHPOINT SYNTHETIC · NOT HUMAN FEEDBACK';
    $('exportMission').href='/api/missions/'+m.id+'/export';
    const stages=clear('stages');for(let i=0;i<stageKeys.length;i++){
        const selected=replayIndex===null?idx:replayIndex;const li=put(stages,'li',undefined,i<selected||m.status==='complete'&&replayIndex===null?'done':i===selected?'active':'');put(li,'span','0'+(i+1));put(li,'b',stageNames[i]);
    }
    $('agentTitle').textContent=m.status==='complete'?'Two waves. A revised edition.':m.status==='needs_attention'?'The mission needs attention':m.status==='paused'?'Paused at a saved checkpoint':'The agent is working';
    $('agentMessage').textContent=m.error||m.events.at(-1)?.message||'Preparing the research objective.';
    $('pauseMission').hidden=!active;$('resumeMission').hidden=!['paused','needs_attention'].includes(m.status)||!!m.inflight||m.recorded;
    $('newMission').disabled=active;$('pauseMission').disabled=!!m.pause_requested;
    $('panelProgress').hidden=!active||!m.panel_progress;
    if(m.panel_progress){const p=m.panel_progress;const progress=Number.isFinite(+p.progress)?Math.max(0,Math.min(1,+p.progress)):0;$('panelProgressLabel').textContent=p.message||p.stage||'Synthetic cohort in progress';$('panelProgressValue').textContent=Math.round(progress*100)+'%';$('panelProgressBar').value=progress;}
    $('conceptSection').hidden=!m.bets||!visible('concepts');const concepts=clear('concepts');
    for(const b of m.bets||[]){const c=put(concepts,'article',undefined,'concept');put(c,'span',b.id+' / EDITORIAL BET','concept-index');put(c,'h3',b.name);put(c,'p',b.promise);put(c,'p',b.reader,'reader');const detail=put(c,'details',undefined,'risk');put(detail,'summary','What could go wrong');put(detail,'p',b.risk);}
    const wave1=m.waves[0];$('waveOneSection').hidden=!wave1||!visible('wave_1');clear('waveOneSummary');const voices=clear('readerVoices');
    if(wave1){const labels=Object.fromEntries((m.bets||[]).map(b=>[b.id,b.name]));labels.none='None of these';drawBars($('waveOneSummary'),wave1.summary,labels);
        for(const row of wave1.rows.slice(0,4)){const concern=row.answers.Q3;if(!concern)continue;const card=put(voices,'div',undefined,'reader-voice');put(card,'p',typeof concern==='object'?JSON.stringify(concern):String(concern));put(card,'small','FICTIONAL READER / '+row.id);}}
    const adaptation=m.adaptation;$('adaptSection').hidden=!adaptation||!visible('adapt');
    if(adaptation){$('learned').textContent=adaptation.learned;$('dissent').textContent=adaptation.dissent;const q=adaptation.selected_question;$('selectedQuestion').textContent=q.question;$('ifYes').textContent=q.if_yes;$('ifNo').textContent=q.if_no;const candidates=clear('questionCandidates');for(const item of adaptation.ranked_questions){const c=put(candidates,'div',undefined,'candidate');put(c,'p',item.question);put(c,'small','PRIORITY '+item.priority+' / '+item.response_ids.length+' RESPONSE REFERENCES');}}
    const wave2=m.waves[1];$('waveTwoSection').hidden=!wave2||!visible('wave_2');clear('waveTwoSummary');
    if(wave2){drawBars($('waveTwoSummary'),wave2.summary,{yes:'Yes',no:'No',unsure:'Not sure'});$('decisionOutcome').textContent=m.decision?m.decision.branch==='inconclusive'?'INCONCLUSIVE / '+m.decision.action:m.decision.branch.toUpperCase().replaceAll('_',' ')+' / '+m.decision.action:'';$('cohortNote').textContent=(wave1?.library_panel_id||wave1?.panel_id)===(wave2.library_panel_id||wave2.panel_id)?'The same Flashpoint synthetic panel took both surveys. Different questions; no causal effect is inferred.':'A second synthetic cohort took the revised survey. This is not a paired study.';}
    const edition=m.edition;$('jumpEdition').hidden=!edition||!visible('edition');$('editionSection').hidden=!edition||!visible('edition');const preview=clear('editionPreview');
    if(edition){const kicker=put(preview,'div',undefined,'edition-kicker');put(kicker,'span','THE MISSING EDITION');put(kicker,'span','CONCEPT / SYNTHETIC PREFLIGHT');put(preview,'h2',edition.masthead,'paper-title');put(preview,'p',edition.deck,'paper-deck');story(preview,edition.lead,'lead');const articles=put(preview,'div',undefined,'paper-stories');for(const item of edition.stories||[])story(articles,item);story(preview,edition.minority_corner,'paper-minority');$('whatChanged').textContent=edition.what_changed;$('humanTest').textContent=edition.next_human_test;$('openEdition').href='/edition/'+m.id;$('downloadEdition').href='/edition/'+m.id+'/download';}
    $('eventCount').textContent=String(m.events.length);const events=clear('events');
    for(const e of m.events.filter(event=>visible(event.stage))){const row=put(events,'div',undefined,'event');put(row,'small',formatTime(e.at)+' / '+e.stage.replaceAll('_',' '));put(row,'p',e.message);}
    const sources=clear('researchSources');for(const source of m.research?.evidence||[]){try{const url=new URL(source.url);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;const a=put(sources,'a',undefined,'source-link');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';put(a,'span',source.id+' / '+source.domain);put(a,'b',source.title);}catch{}}
    const provider=clear('providerEvidence');for(const [i,wave] of m.waves.entries()){const item=put(provider,'div',undefined,'provider-item');put(item,'strong','WAVE '+(i+1)+' / '+wave.summary.n+' SYNTHETIC RESPONSES');put(item,'p','Survey: '+wave.survey_id);put(item,'p','Panel: '+(wave.panel_id||'not returned'));const details=put(item,'details');put(details,'summary','Inspect actual response rows');put(details,'pre',JSON.stringify(wave.rows,null,2));}
    for(const [key,receipt] of Object.entries(m.receipts||{})){const details=put(provider,'details',undefined,'provider-item');put(details,'summary',key.replaceAll('_',' '));put(details,'pre',receipt.text||'Provider receipt retained in export.');}
}
async function loadMission(id){clearTimeout(pollTimer);clearInterval(replayTimer);replayIndex=null;const m=await api('/api/missions/'+id);render(m);localStorage.setItem('sidewaysEditorialMission',id);if(['queued','running'].includes(m.status))pollTimer=setTimeout(()=>loadMission(id).catch(error=>toast(error.message)),2500);}
async function refreshHistory(){const rows=await api('/api/missions');$('historySection').hidden=!rows.length;const box=clear('missionHistory');for(const m of rows){const b=put(box,'button',undefined,'history-row');put(b,'span',m.objective);put(b,'small',(m.recorded?'RECORDED / ':'')+m.status.replaceAll('_',' ')+' ↗');b.onclick=()=>loadMission(m.id).catch(e=>toast(e.message));}return rows;}
$('missionForm').onsubmit=e=>{e.preventDefault();$('budgetAvailable').textContent=config?.payment_budget?'Available within the configured wallet ceiling: '+config.payment_budget.remaining_usdc+' USDC. Real API runs can take several minutes.':'Real API runs can take several minutes.';$('scopeDialog').showModal();};
$('cancelScope').onclick=()=>$('scopeDialog').close();
$('confirmScope').onclick=async()=>{const b=$('confirmScope');b.disabled=true;try{const result=await api('/api/missions',{objective:$('objective').value,limit_usdc:6,approve:true});$('scopeDialog').close();await loadMission(result.mission_id);await refreshHistory();}catch(e){toast(e.message);}finally{b.disabled=false;}};
$('newMission').onclick=()=>{clearTimeout(pollTimer);clearInterval(replayTimer);replayIndex=null;$('workspace').hidden=true;$('hero').hidden=false;$('objective').focus();};
$('pauseMission').onclick=async()=>{try{await api('/api/missions/'+current.id+'/pause',{});toast('The mission will pause after its current provider step.');await loadMission(current.id);}catch(e){toast(e.message);}};
$('resumeMission').onclick=async()=>{try{await api('/api/missions/'+current.id+'/resume',{});await loadMission(current.id);}catch(e){toast(e.message);}};
$('replayMission').onclick=()=>{clearInterval(replayTimer);replayIndex=0;render(current);$('stages').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});replayTimer=setInterval(()=>{replayIndex++;render(current);if(replayIndex>=5){clearInterval(replayTimer);replayIndex=null;}},1600);};
$('aboutButton').onclick=()=>$('aboutDialog').showModal();$('closeAbout').onclick=()=>$('aboutDialog').close();
setInterval(()=>{if(current&&['running','queued'].includes(current.status))$('elapsed').textContent=Math.floor((Date.now()-new Date(current.created_at))/1000)+'s elapsed';else $('elapsed').textContent='';},1000);
(async()=>{try{config=await api('/api/config');$('connectionState').textContent=config.live&&config.flashpoint?'Services connected':'Setup needed';$('startMission').disabled=!(config.live&&config.flashpoint);const rows=await refreshHistory();const saved=localStorage.getItem('sidewaysEditorialMission');if(rows.length)await loadMission(rows.find(m=>m.id===saved)?.id||rows[0].id);}catch(e){toast(e.message);$('connectionState').textContent='Connection unavailable';}})();
