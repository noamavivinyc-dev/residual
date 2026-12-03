/* Live Flashpoint workflow. Read-only polling; paid actions require explicit user clicks. */
(function(){
 'use strict';
 const $=s=>document.querySelector(s);
 const make=(t,c,text)=>{const el=document.createElement(t);if(c)el.className=c;if(text!=null)el.textContent=text;return el;};
 let current=null,poll=null,view=false,config=null,requestId=null;
 async function api(path,body){const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;}
 function error(message){$('#atlas-live-status').textContent=message;$('#atlas-live-status').classList.add('error');}
 function pick(ids){window.LegworkWorld.choose(ids);}
 function confirmAction(body){const d=$('#approve');$('#approve-body').textContent=body;d.querySelector('h2').textContent='Run a real Flashpoint request?';$('#approve-ok').textContent='Approve request';return new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='ok'),{once:true});d.returnValue='';d.showModal();});}
 function render(s){
  current=s;if(!view)localStorage.setItem('legwork-atlas-study',s.id);
  const pane=$('#atlas-live-panel');pane.hidden=false;pane.replaceChildren();
  const head=make('div','atlas-report-head'),intro=make('div');intro.append(make('h2','',s.questionnaire?.title||'Preparing your research'),make('p','',s.cities.map(c=>c.name).join(' × ')));
  head.append(intro,make('span','atlas-tag live',s.public_url?'Real survey · live':'Real Flashpoint request'));pane.append(head);
  const progress=make('div','atlas-live-events');for(const e of(s.events||[]).slice(-4))progress.append(make('div','',e.message));pane.append(progress);
  if(s.error){const box=make('div','atlas-live-error',s.error);pane.append(box);if(s.provider_reply){const details=make('details');details.append(make('summary','','Flashpoint reply'),make('p','',s.provider_reply));pane.append(details);}}
  if(s.public_url){
   const share=make('div','atlas-share'),qr=make('div','atlas-share-qr');
   const doc=new DOMParser().parseFromString(window.QR.svg(s.public_url),'image/svg+xml');qr.append(document.importNode(doc.documentElement,true));
   const copy=make('div');copy.append(make('h3','','Ask the class.'),make('p','','One shared questionnaire. People choose their connection to each town inside the survey. Both/neither answers are reported separately.'));
   const a=make('a','atlas-survey-url',s.public_url);a.href=s.public_url;a.target='_blank';a.rel='noopener';copy.append(a);
   const actions=make('div','atlas-share-actions');
   const copyBtn=make('button','text-button','Copy survey link');copyBtn.type='button';copyBtn.onclick=async()=>{try{await navigator.clipboard.writeText(s.public_url);copyBtn.textContent='Copied';}catch(_){copyBtn.textContent='Select and copy the link above';}};
   const download=make('button','text-button','Download QR');download.type='button';download.onclick=()=>{const blob=new Blob([window.QR.svg(s.public_url)],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download='legwork-'+s.id+'-survey-qr.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};actions.append(copyBtn,download);copy.append(actions);share.append(qr,copy);pane.append(share);
  }
  if(s.questionnaire){const details=make('details','atlas-survey-preview');details.append(make('summary','','View the exact survey questions'));for(const q of s.questionnaire.questions){const item=make('div','atlas-question');item.append(make('b','',q.label),make('span','',q.text));if(q.options)item.append(make('p','',Object.values(q.options).join(' · ')));details.append(item);}pane.append(details);}
  const actions=make('div','atlas-live-actions');
  if(s.public_url&&!view){const read=make('button','atlas-run','Read real answers (~$0.50)');read.type='button';read.disabled=s.status==='running';read.onclick=()=>readAnswers();actions.append(read);}
  if(!view&&s.status==='needs_attention'&&!s.unknown_outcome){const resume=make('button','text-button','Resume saved launch');resume.type='button';resume.onclick=()=>resumeLaunch();actions.append(resume);}
  actions.append(make('span','', '$'+Number(s.spent_usdc||0).toFixed(2)+' reserved / $'+Number(s.limit_usdc).toFixed(2)+' study cap'));pane.append(actions);
  if(s.analysis)renderResults(pane,s.analysis);
  else if(s.public_url)pane.append(make('p','atlas-real-note','No response data has been read yet. Read answers once classmates have completed the survey.'));
  $('#atlas-live-status').textContent=s.status==='running'||s.status==='queued'?'Flashpoint is working. You can leave this page open.':s.public_url?'Survey is live. Share the QR code with the class.':s.error||'';
 }
 function renderResults(pane,a){
  const wrap=make('div','atlas-real-results');wrap.append(make('h3','','What people actually said.'),make('p','',a.total+' completed answers · '+a.other+' both/neither responses outside the comparison'));
  for(const q of a.questions){const block=make('div','atlas-real-question');block.append(make('h4','',q.text));
   for(const [code,text]of Object.entries(q.options)){const item=make('div','atlas-chart');item.append(make('div','atlas-chart-label',text));q.groups.forEach((g,i)=>{const row=make('div','atlas-bar-row'+(i?' second':'')),track=make('div','atlas-track'),fill=make('i');fill.style.width=(g.pct[code]||0)+'%';track.append(fill);row.append(make('span','',a.groups[i].city.name),track,make('span','',g.n?g.counts[code]+'/'+g.n:'No data'));item.append(row);});block.append(item);}wrap.append(block);
  }wrap.append(make('p','atlas-real-note',a.note));pane.append(wrap);
 }
 async function watch(id){
  if(poll)clearTimeout(poll);
  try{const s=await api('/api/atlas/'+id);render(s);if(['queued','running'].includes(s.status))poll=setTimeout(()=>watch(id),1800);}
  catch(e){error(e.message);}
 }
 async function launch(){
  if(view)return;
  const city_ids=window.LegworkWorld.selection(),prompt=$('#atlas-prompt').value;
  if(!city_ids.every(Boolean))return error('Choose two cities first.');
  if(prompt.trim().length<10)return error('Write the research question you want answered.');
  const limit=Math.min(2.4,Number(config?.wallet?.remaining_usdc||2.4));
  if(limit<.6)return error('The local wallet authorization cap needs more headroom before another paid call.');
  if(!await confirmAction('Create and publish ONE real anonymous survey for '+prompt+' Participants identify which of the two places they are connected to. Up to $'+limit.toFixed(2)+' in Flashpoint API calls; no recruitment purchases or emails.'))return;
  $('#atlas-live-create').disabled=true;$('#atlas-report').hidden=true;requestId=requestId||crypto.randomUUID();
  try{const s=await api('/api/atlas',{approve:true,city_ids,prompt,limit_usdc:limit,request_id:requestId});render(s);watch(s.id);$('#atlas-live-panel').scrollIntoView({behavior:'smooth',block:'nearest'});requestId=null;}
  catch(e){error(e.message);}finally{$('#atlas-live-create').disabled=false;}
 }
 async function readAnswers(){
  if(!current||!await confirmAction('Read completed real answers from Flashpoint for this survey. One paid API call, normally about $0.50. No generated responses or automatic paid polling.'))return;
  try{await api('/api/atlas/'+current.id+'/read',{approve:true});watch(current.id);}catch(e){error(e.message);}
 }
 async function resumeLaunch(){
  if(!current||!await confirmAction('Resume only the unfinished steps of this saved launch under its existing spending ceiling. Completed calls are reused.'))return;
  try{await api('/api/atlas/'+current.id+'/resume',{approve:true});watch(current.id);}catch(e){error(e.message);}
 }
 async function load(){
  try{
   config=await api('/api/atlas');const saved=config.studies.find(s=>s.id===localStorage.getItem('legwork-atlas-study'))||config.studies[0];
   if(saved){pick(saved.cities.map(c=>c.id));$('#atlas-prompt').value=saved.prompt;render(saved);if(['queued','running'].includes(saved.status))watch(saved.id);}
   else{pick(config.defaults.city_ids);$('#atlas-prompt').value=config.defaults.prompt;}
   $('#atlas-live-create').disabled=false;
  }catch(e){error(e.message);}
 }
 function init(isView){
  view=isView;
  if(view){
   const embedded=$('#atlas-study');if(!embedded?.textContent)return;
   const s=JSON.parse(embedded.textContent);
   const status=make('div','atlas-live-status');status.id='atlas-live-status';status.setAttribute('role','status');
   const panel=make('section','atlas-report atlas-live-panel');panel.id='atlas-live-panel';panel.hidden=true;$('#world-demo').append(status,panel);
   document.addEventListener('atlas:mapready',()=>{pick(s.cities.map(c=>c.id));render(s);$('#atlas-live-status').textContent='Public survey is live. New launches and paid reads run on the presenter’s laptop.';},{once:true});
   return;
  }
  const p=$('#atlas-prompt'),textarea=make('textarea','atlas-real-prompt');textarea.id='atlas-prompt';textarea.rows=3;textarea.maxLength=2000;textarea.setAttribute('aria-label','Research prompt');textarea.placeholder='What do you want to learn about these two places?';p.replaceWith(textarea);
  document.querySelector('.atlas-prompt-copy > span').textContent='Your research question';
  $('#atlas-run').hidden=true;
  const buttons=make('div','atlas-live-launch');const create=make('button','atlas-run','Create live survey');create.id='atlas-live-create';create.type='button';create.disabled=true;create.onclick=launch;
  const preview=make('button','text-button','Preview with example data');preview.type='button';preview.onclick=()=>window.LegworkWorld.preview();buttons.append(create,preview);document.querySelector('.atlas-prompt').append(buttons);
  const note=document.querySelector('.atlas-under > span');note.textContent='Real surveys run through Flashpoint. Play demo uses illustrative answers.';
  const status=make('div','atlas-live-status');status.id='atlas-live-status';status.setAttribute('role','status');
  const panel=make('section','atlas-report atlas-live-panel');panel.id='atlas-live-panel';panel.hidden=true;$('#world-demo').append(status,panel);
  document.addEventListener('atlas:mapready',load,{once:true});
  textarea.addEventListener('input',()=>{requestId=null;});
 }
 window.LegworkAtlas={init};
})();
