/* Local world map and hands-free comparison demo. Never creates a survey or calls a paid API.
   Country geometry: Natural Earth; city locations: GeoNames (CC BY 4.0). See ATTRIBUTION.txt. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['#69b4f4', '#edbc7d'];
  let cities = [], selected = [null, null], slot = 0, svg, layer, pins, routes, projection, zoom, transform;
  let generation = 0, running = false, ready = false, originalRun;
  const node = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
  const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const name = i => selected[i] ? selected[i][1] : 'City ' + (i + 1);
  const coords = c => [c[4], c[3]];
  const sleep = ms => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms, 250) : ms));
  const duration = ms => reduced ? 0 : ms;
  function cancel() { generation++; running = false; if (svg) svg.interrupt(); update(); }
  function input(i) { return $('#atlas-city-' + i); }
  function update() {
    if (!$('#atlas-run')) return;
    selected.forEach((c, i) => { if (document.activeElement !== input(i)) input(i).value = c ? c[1] : ''; });
    $('#atlas-run').disabled = !ready || !selected.every(Boolean) || running;
    $('#atlas-play').disabled = !ready;
    $('#atlas-play-label').textContent = running ? 'Stop demo' : 'Play demo';
    if (!$('#atlas-prompt').matches('textarea')) $('#atlas-prompt').textContent = selected.every(Boolean)
      ? 'Compare what would make local news worth paying for in ' + name(0) + ' and ' + name(1) + '. Ask both cities the same questions, follow up, and compare the answers.'
      : 'Choose two cities. Legwork asks the same questions in both places, follows up on the differences, and brings the results together.';
    drawPins();
  }
  function selectCity(city, index, manual) {
    if (selected[1 - index] && selected[1 - index][0] === city[0]) return;
    if (manual) { cancel(); $('#atlas-report').hidden = true; }
    selected[index] = city; slot = 1 - index;
    input(index).value = city[1];
    $('.atlas-results-' + index).replaceChildren();
    input(index).blur(); update();
    if (selected.every(Boolean)) frameCities();
  }
  function drawPins() {
    if (!pins) return;
    pins.selectAll('*').remove(); routes.selectAll('*').remove();
    if (selected.every(Boolean)) {
      const a = projection(coords(selected[0])), b = projection(coords(selected[1]));
      const lift = Math.min(100, Math.hypot(b[0]-a[0],b[1]-a[1]) * .25);
      routes.append('path').attr('class','atlas-connection').attr('d', `M${a} Q${(a[0]+b[0])/2},${Math.min(a[1],b[1])-lift} ${b}`);
    }
    selected.forEach((city, i) => {
      if (!city) return;
      const [x,y] = projection(coords(city));
      const g = pins.append('g').attr('class','atlas-selected').attr('transform',`translate(${x},${y})`).style('color',COLORS[i]);
      g.append('circle').attr('class','halo').attr('r',17);
      g.append('circle').attr('class','dot').attr('r',5.5);
      g.append('text').attr('class','city-tag').attr('x',10).attr('y',-10).text(city[1]);
    });
    resizePins();
  }
  function resizePins() {
    if (!pins) return;
    const k = transform ? transform.k : 1;
    pins.selectAll('g').each(function () {
      d3.select(this).selectAll('circle').attr('transform',`scale(${1/k})`);
      d3.select(this).select('text').attr('transform',`scale(${1/k})`);
    });
    layer.selectAll('.atlas-city text').style('display', k > 2.5 ? 'none' : null);
  }
  function frameCities() {
    const points = selected.filter(Boolean).map(c => projection(coords(c)));
    if (points.length !== 2) return;
    const dx = Math.abs(points[0][0]-points[1][0]), dy = Math.abs(points[0][1]-points[1][1]);
    const k = Math.min(2.1, 700/Math.max(dx,200), 250/Math.max(dy,100));
    const cx = (points[0][0]+points[1][0])/2, cy = (points[0][1]+points[1][1])/2;
    svg.transition().duration(duration(1200)).call(zoom.transform, d3.zoomIdentity.translate(500-k*cx,240-k*cy).scale(k));
  }
  function search(i) {
    slot = i;
    const q = fold(input(i).value).trim(), box = $('.atlas-results-' + i); box.replaceChildren();
    const matches = (q ? cities.filter(c => fold(c[1]+' '+c[6]+' '+c[2]).includes(q)) : cities).slice(0,7);
    for (const c of matches) {
      const b = node('button','',null); b.type='button'; b.append(node('span','',c[1]),node('small','',c[2]));
      b.addEventListener('click',() => selectCity(c,i,true)); box.append(b);
    }
  }
  function stage(index, heading, desc) {
    $('#atlas-report-title').textContent = heading; $('#atlas-report-desc').textContent = desc;
    [...document.querySelectorAll('.atlas-stage')].forEach((el,i) => el.className = 'atlas-stage' + (i<index?' complete':i===index?' active':''));
    $('#atlas-report-body').replaceChildren();
  }
  function makeQuestion(n,text) { const q=node('div','atlas-question'); q.append(node('b','',String(n).padStart(2,'0')),node('span','',text)); return q; }
  function counters() {
    const row=node('div','atlas-counter-row');
    selected.forEach((c,i) => { const card=node('div','atlas-counter'+(i?' second':'')); card.append(node('span','',c[1]),node('strong','', '0 / 20'),node('small','', 'Illustrative responses')); row.append(card); });
    $('#atlas-report-body').append(row); return [...row.querySelectorAll('strong')];
  }
  async function comparison(token) {
    if (token !== generation) return;
    running = true; update();
    const report = $('#atlas-report'); report.hidden=false;
    stage(0,'One question. Two perspectives.','Preparing the same short survey for '+name(0)+' and '+name(1)+'.');
    $('#atlas-report-body').append(makeQuestion(1,'What would make local news worth paying for?'),makeQuestion(2,'How often do you follow news about your city?'),makeQuestion(3,'What is one local story you wish someone would cover?'));
    report.scrollIntoView({behavior:reduced?'instant':'smooth',block:'nearest'});
    await sleep(2900); if (token!==generation) return;
    stage(1,'Listening in both cities.','The demo is filling two example response groups, with 20 answers per city.');
    const counts=counters();
    for (let i=1;i<=20;i++) { if(token!==generation)return; counts[0].textContent=i+' / 20'; counts[1].textContent=Math.max(0,i-2)+' / 20'; await sleep(95); }
    counts[1].textContent='20 / 20';
    await sleep(900); if(token!==generation)return;
    stage(2,'The difference becomes the next question.','The follow-up is prompted by the difference in the example answers.');
    $('#atlas-report-body').append(makeQuestion('↳','When you say local news is useful, what would you actually use it to do?'));
    const note=node('div','atlas-finding','The example groups put different weight on practical updates and accountability. A follow-up asks what is behind that difference.');
    $('#atlas-report-body').append(note);
    await sleep(3000); if(token!==generation)return;
    stage(3,name(0)+' × '+name(1),'Comparison complete · 40 illustrative answers · identical survey in both cities');
    const charts=node('div','atlas-charts');
    const labels=['Practical local updates','Independent accountability reporting','Community & culture','Not interested'];
    const values=[[45,20],[30,50],[15,20],[10,10]];
    const bars=[];
    labels.forEach((text,j) => {
      const group=node('div','atlas-chart'); group.append(node('div','atlas-chart-label',text));
      selected.forEach((c,i) => {const row=node('div','atlas-bar-row'+(i?' second':''));const track=node('div','atlas-track'),fill=node('i');track.append(fill);row.append(node('span','',c[1]),track,node('span','',values[j][i]+'%'));group.append(row);bars.push([fill,values[j][i]]);}); charts.append(group);
    });
    $('#atlas-report-body').append(charts,node('div','atlas-finding','In this illustrative comparison, practical updates lead in '+name(0)+', while accountability leads in '+name(1)+'. That suggests two different editorial angles to investigate next. These are prepared demo values, not measured city opinions.'));
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(([el,v]) => el.style.width=v+'%')));
    document.querySelectorAll('.atlas-stage').forEach(el => el.className='atlas-stage complete');
    running=false; update(); report.scrollIntoView({behavior:reduced?'instant':'smooth',block:'nearest'});
  }
  async function play() {
    if(running){cancel();return;}
    const token=++generation; running=true; selected=[null,null]; $('#atlas-report').hidden=true; update();
    svg.transition().duration(duration(750)).call(zoom.transform,d3.zoomIdentity);
    await sleep(700);if(token!==generation)return;
    selectCity(cities.find(c => c[1]==='New York City' && c[2]==='United States') || cities.find(c=>c[1]==='New York'),0,false);
    await sleep(1200);if(token!==generation)return;
    selectCity(cities.find(c=>c[1]==='London' && c[2]==='United Kingdom'),1,false);
    await sleep(1800);if(token!==generation)return;
    await comparison(token);
  }
  async function loadMap() {
    try {
      const [world, data] = await Promise.all([fetch('/assets/maps/world.data').then(r=>{if(!r.ok)throw Error('Map unavailable');return r.json();}),fetch('/assets/maps/cities.data').then(r=>{if(!r.ok)throw Error('Cities unavailable');return r.json();})]);
      cities=data;
      svg=d3.select('#atlas-svg'); projection=d3.geoNaturalEarth1().scale(175).translate([500,258]);
      const path=d3.geoPath(projection);
      svg.append('defs').append('linearGradient').attr('id','atlas-route-gradient').selectAll('stop').data([{offset:'0%',color:COLORS[0]},{offset:'100%',color:COLORS[1]}]).join('stop').attr('offset',d=>d.offset).attr('stop-color',d=>d.color);
      layer=svg.append('g');
      layer.append('path').datum(d3.geoGraticule10()).attr('class','atlas-grid').attr('d',path);
      layer.append('g').selectAll('path').data(topojson.feature(world,world.objects.countries).features.filter(d=>d.id!=='010')).join('path').attr('class','atlas-country').attr('d',path);
      const continents=[['NORTH AMERICA',-110,40],['SOUTH AMERICA',-65,-20],['EUROPE',18,56],['AFRICA',20,6],['ASIA',95,43],['OCEANIA',140,-28]];
      layer.append('g').selectAll('text').data(continents).join('text').attr('class','atlas-map-label').attr('text-anchor','middle').attr('transform',d=>'translate('+projection([d[1],d[2]])+')').text(d=>d[0]);
      const cityNames=new Set(['New York City','London','Paris','Tokyo','Sydney','São Paulo','Cape Town','Singapore','Dubai','Mumbai','Nairobi','Los Angeles','Mexico City','Berlin','Toronto','Hong Kong','Seoul','Cairo','Buenos Aires','Amherst']);
      const marked=cities.filter(c=>cityNames.has(c[1])).filter((c,i,all)=>all.findIndex(x=>x[1]===c[1])===i);
      const points=layer.append('g').selectAll('g').data(marked).join('g').attr('class','atlas-city').attr('transform',c=>'translate('+projection(coords(c))+')').attr('role','button').attr('tabindex',0).attr('aria-label',c=>'Select '+c[1]+', '+c[2]);
      points.append('circle').attr('r',3); points.append('text').attr('x',6).attr('y',-5).text(c=>c[1]==='New York City'?'New York':c[1]);
      points.on('click',(e,c)=>{e.stopPropagation();selectCity(c,slot,true);}).on('keydown',(e,c)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectCity(c,slot,true);}});
      routes=layer.append('g'); pins=layer.append('g');
      zoom=d3.zoom().scaleExtent([1,7]).translateExtent([[-300,-150],[1300,650]]).on('zoom',e=>{transform=e.transform;layer.attr('transform',transform);resizePins();});
      svg.call(zoom).on('dblclick.zoom',null).on('click',e=> {
        if(e.defaultPrevented)return;
        const p=d3.pointer(e,svg.node()),pt=(transform||d3.zoomIdentity).invert(p);
        let near=null,best=Infinity;
        for(const c of cities){const q=projection(coords(c)),d=(q[0]-pt[0])**2+(q[1]-pt[1])**2;if(d<best){best=d;near=c;}}
        if(near && best<900)selectCity(near,slot,true);
      });
      $('#atlas-zoom-in').onclick=()=>svg.transition().duration(duration(400)).call(zoom.scaleBy,1.5);
      $('#atlas-zoom-out').onclick=()=>svg.transition().duration(duration(400)).call(zoom.scaleBy,1/1.5);
      $('#atlas-reset-map').onclick=()=>svg.transition().duration(duration(700)).call(zoom.transform,d3.zoomIdentity);
      ready=true; $('#atlas-count').textContent=cities.length.toLocaleString()+' cities · drag to explore';update(); document.dispatchEvent(new Event('atlas:mapready'));
    } catch(e) {$('#atlas-count').textContent='Could not load the map. Refresh to retry.';$('#atlas-prompt').textContent=e.message;}
  }
  function init(recorded) {
    originalRun=recorded;
    const welcome=$('#welcome'); welcome.classList.add('world-welcome');
    welcome.innerHTML=`<div id="world-demo">
      <div class="atlas-heading"><div><div class="atlas-eyebrow"><i></i> A world of perspectives</div><h1>Same question. Different worlds.</h1><p class="atlas-subtitle">Choose two cities. Find the story between them.</p></div><button class="atlas-play" id="atlas-play" type="button" disabled><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2 14 8 4 14Z"/></svg><span id="atlas-play-label">Play demo</span></button></div>
      <div class="atlas-card"><div class="atlas-map"><div class="atlas-map-top">Legwork Atlas <span>Global research desk</span></div><svg id="atlas-svg" class="atlas-svg" viewBox="0 0 1000 500" role="img" aria-label="Interactive world map. Select cities on the map or use the two city search fields below."></svg><div class="atlas-tools"><button id="atlas-zoom-in" type="button" aria-label="Zoom in">+</button><button id="atlas-zoom-out" type="button" aria-label="Zoom out">−</button><button id="atlas-reset-map" type="button" aria-label="Show the whole world">↺</button></div><div class="atlas-map-bottom"><span class="atlas-live"><i></i><span id="atlas-count">Loading the world…</span></span><span>Natural Earth · <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a></span></div></div>
      <div class="atlas-selectors"><div class="atlas-slot"><label for="atlas-city-0"><i></i>FIRST CITY</label><input id="atlas-city-0" type="search" autocomplete="off" placeholder="Search a city…" aria-controls="atlas-options-0"><button class="atlas-clear" id="atlas-clear-0" type="button" aria-label="Clear first city">×</button><div id="atlas-options-0" class="atlas-results atlas-results-0" aria-label="First city suggestions"></div></div><span class="atlas-versus">VS</span><div class="atlas-slot second"><label for="atlas-city-1"><i></i>SECOND CITY</label><input id="atlas-city-1" type="search" autocomplete="off" placeholder="Search a city…" aria-controls="atlas-options-1"><button class="atlas-clear" id="atlas-clear-1" type="button" aria-label="Clear second city">×</button><div id="atlas-options-1" class="atlas-results atlas-results-1" aria-label="Second city suggestions"></div></div></div>
      <div class="atlas-prompt"><div class="atlas-prompt-copy"><span>The assignment</span><p id="atlas-prompt">Choose two cities to compare.</p></div><button id="atlas-run" class="atlas-run" type="button" disabled>Run comparison <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></button></div></div>
      <div class="atlas-under"><span>Interactive demo · illustrative responses · no live survey is sent</span><button type="button" class="atlas-recorded" id="atlas-recorded">Open the recorded Amherst reporting demo ↗</button></div>
      <section id="atlas-report" class="atlas-report" aria-live="polite" hidden><div class="atlas-report-head"><div><h2 id="atlas-report-title"></h2><p id="atlas-report-desc"></p></div><span class="atlas-tag">Illustrative demo</span></div><div class="atlas-timeline"><div class="atlas-stage"><i></i>Design survey</div><div class="atlas-stage"><i></i>Collect answers</div><div class="atlas-stage"><i></i>Follow up</div><div class="atlas-stage"><i></i>Compare</div></div><div id="atlas-report-body" class="atlas-report-body"></div></section>
    </div>`;
    [0,1].forEach(i=>{
      input(i).addEventListener('input',()=>{cancel();search(i);}); input(i).addEventListener('focus',()=>search(i));
      input(i).addEventListener('keydown',e=>{const list=$('.atlas-results-'+i);if(e.key==='Escape'){list.replaceChildren();input(i).blur();}else if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus();}else if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click();}});
      $('#atlas-clear-'+i).onclick=()=>{cancel();selected[i]=null;input(i).value='';$('#atlas-report').hidden=true;update();input(i).focus();};
    });
    $('#atlas-play').onclick=play;
    $('#atlas-run').onclick=()=>comparison(++generation);
    $('#atlas-recorded').onclick=()=>{cancel();originalRun();};
    document.addEventListener('pointerdown',e=>{if(!e.target.closest('.atlas-slot'))document.querySelectorAll('.atlas-results').forEach(el=>el.replaceChildren());});
    loadMap();
  }
  window.LegworkWorld={init, selection:()=>selected.map(c=>c&&c[0]),
    choose:ids=>{ids.forEach((id,i)=>{const c=cities.find(c=>c[0]===id);if(c)selectCity(c,i,false);});},
    preview:()=>comparison(++generation), cancel};
})();
