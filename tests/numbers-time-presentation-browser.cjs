/* Focused local presentation/audio QA. Use the isolated Chrome/server described
   in numbers-time-browser.cjs. All reports and screenshots stay outside Git.
   node tests/numbers-time-presentation-browser.cjs */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=process.env.SL_NUMBERS_TIME_URL||'http://127.0.0.1:8767/',port=process.env.SL_BROWSER_PORT||9227;
const output=path.resolve(process.env.SL_PRESENTATION_REPORT||path.join(os.tmpdir(),'svenska-lesson8-presentation-qa'));
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));assert(output!==root&&!output.startsWith(root+path.sep));fs.mkdirSync(output,{recursive:true});
// Freeze the published lesson-8 starting point, independently of local changes.
const published='6e49902',old=Object.fromEntries(['pronouns-lesson.js','pronouns-lesson.css'].map(file=>[file,cp.execFileSync('git',['show',published+':'+file],{cwd:root,encoding:'utf8'})]));
(async()=>{
 const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json(),ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let n=0,baseline=true;const pending=new Map(),errors=[],localFailures=[],rpcRequests=[],baselines=new Map(),tableLayouts=[];
 const send=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method==='Fetch.requestPaused'){
  const file=new URL(m.params.request.url).pathname.split('/').at(-1),body=file==='supabase-config.js'?'window.SV_SUPABASE={};':baseline?old[file]:null;
  if(body)void send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:file.endsWith('.css')?'text/css':'text/javascript'}],body:Buffer.from(body).toString('base64')});else void send('Fetch.continueRequest',{requestId:m.params.requestId});
 }else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Network.responseReceived'&&m.params.response.url.startsWith(base)&&m.params.response.status>=400)localFailures.push(m.params.response.url);else if(m.method==='Network.requestWillBeSent'&&/\/rest\/v1\/rpc\//.test(m.params.request.url))rpcRequests.push(m.params.request.url)};
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
 const click=s=>run(`document.querySelector(${JSON.stringify(s)}).click()`);
 const shot=async name=>{await frame();const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(r.data,'base64'));return crypto.createHash('sha256').update(r.data).digest('hex')};
 const load=async()=>{await send('Page.navigate',{url:base});await run(`new Promise((r,j)=>{let n=0;const t=setInterval(()=>{if(document.querySelector('.hero')){clearInterval(t);r()}else if(++n>250){clearInterval(t);j(Error('Boot timeout'))}},40)})`);await run(`resetQuiz();state=defaultState();document.fonts.ready.then(()=>true)`);};
 const openLesson=async(id,lang)=>{await run(`changeLanguage('${lang}');navigate('lesson','lesson-${id}');document.querySelectorAll('.pronouns-lesson details').forEach(d=>d.open=true);window.scrollTo({top:0,behavior:'instant'})`);await frame();};
 const signature=()=>run(`(async()=>{const root=document.querySelector('.pronouns-lesson'),offset=root.getBoundingClientRect();const props=['display','gridTemplateColumns','gap','padding','margin','fontSize','lineHeight','fontWeight','color','backgroundColor','border','borderRadius','overflowX','width','minWidth','maxWidth'];const data=[...root.querySelectorAll('*')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return [e.tagName,e.className,[r.x-offset.x,r.y-offset.y,r.width,r.height].map(n=>Math.round(n*100)/100),props.map(p=>s[p]),e.childElementCount?'':e.textContent]});return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data))))].map(n=>n.toString(16).padStart(2,'0')).join('')})()`);
 const choose=async(selector,value)=>{await run(`(()=>{const s=document.querySelector('${selector}'),label=[...s.options].find(o=>o.value==='${value}').textContent;s.parentElement.querySelector('button.custom-select').click();[...document.querySelectorAll('.select-menu-option')].find(o=>o.textContent===label).click()})()`);await frame();};
 try{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Network.setBypassServiceWorker',{bypass:true});await send('Network.setBlockedURLs',{urls:['https://*','*supabase.co*']});await send('Fetch.enable',{patterns:[{urlPattern:'*supabase-config.js*'},{urlPattern:'*pronouns-lesson.js*'},{urlPattern:'*pronouns-lesson.css*'}]});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('sv-cookie-choice','rejected');window.__nativeSpeech=window.speechSynthesis;window.__NativeUtterance=window.SpeechSynthesisUtterance;window.__spoken=[];window.__cancelled=0;window.__voices=[{name:'English',lang:'en-US',voiceURI:'en',default:true},{name:'Elsa',lang:'sv-SE',voiceURI:'sv-remote'},{name:'Åsa',lang:'sv-SE',voiceURI:'sv-local',localService:true}];window.__speech=Object.assign(new EventTarget(),{getVoices:()=>window.__voices,cancel:()=>window.__cancelled++,speak:u=>window.__spoken.push(u)});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:window.__speech});window.SpeechSynthesisUtterance=function(text){this.text=text};`});
  await load();
  // Compare rendered geometry and styles of all open sections in lessons 3–7.
  for(const phase of ['published','fixed']){
   if(phase==='fixed'){baseline=false;await load();}
   for(const width of [320,390,768,1440]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
    for(const id of [3,4,5,6,7])for(const lang of ['ru','uk','en','sv']){
     await openLesson(id,lang);assert.deepEqual(await run(`[...document.querySelector('[data-pron-rate]').options].map(o=>o.value)`),['1','0.55']);const key=[width,id,lang].join('/'),sig=await signature();
     if(phase==='published')baselines.set(key,sig);else assert.equal(sig,baselines.get(key),'lesson 3–7 visual regression '+key);
     if(lang==='ru'&&[320,1440].includes(width)){await run(`document.querySelector('.pron-table-scroll,.noun-table-wrap').scrollIntoView({block:'start',behavior:'instant'})`);await shot(`${phase}-lesson-${id}-${width}`);}
    }
   }
  }
  console.log('PASS: 80 lesson 3–7 layouts match published geometry/styles');
  for(const width of [320,390,768,1440]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
   for(const lang of ['ru','uk','en','sv']){
    await openLesson(8,lang);await run(`document.querySelectorAll('.pron-spoken-text').forEach(d=>d.open=false)`);await frame();
    assert.equal(await run(`document.querySelector('[data-pron-rate]').value`),'0.75');
    const result=await run(`(()=>{const bad=[],tables=[];if(document.documentElement.scrollWidth>innerWidth)bad.push('page overflow');for(const b of document.querySelectorAll('.pron-audio-tools button,.pron-audio-tools summary')){if(!b.getClientRects().length)continue;const r=b.getBoundingClientRect();if(r.width<44||r.height<44||b.scrollWidth>b.clientWidth+2)bad.push('small/clipped audio control')}for(const wrap of document.querySelectorAll('[data-pron-table]')){const table=wrap.querySelector('table'),first=table.querySelector('tbody th'),r=wrap.getBoundingClientRect();if(r.left<0||r.right>innerWidth+.5)bad.push('table container overflow');for(const cell of table.querySelectorAll('th,td')){const s=getComputedStyle(cell);if(![8,10].includes(parseFloat(s.paddingTop))&&!(innerWidth<640&&wrap.dataset.pronTable==='clock-times'&&cell.matches('td:last-child')&&s.paddingTop==='0px')||![8,10].includes(parseFloat(s.paddingLeft)))bad.push('cell padding '+wrap.dataset.pronTable)}for(const b of wrap.querySelectorAll('[data-pron-audio],summary')){if(!b.getClientRects().length)continue;const r=b.getBoundingClientRect();if(r.width<44||r.height<44)bad.push('small target '+wrap.dataset.pronTable)}const ratio=first.getBoundingClientRect().width/table.getBoundingClientRect().width;if(wrap.matches('.pron-index-table')&&ratio>.25)bad.push('wide index column '+ratio);if(wrap.scrollWidth>wrap.clientWidth){wrap.scrollLeft=wrap.scrollWidth;if(wrap.scrollLeft<=0)bad.push('cannot scroll');wrap.scrollLeft=0}tables.push({id:wrap.dataset.pronTable,firstColumnRatio:ratio,scrollable:wrap.scrollWidth>wrap.clientWidth});}return {bad,tables}})()`);
    assert.deepEqual(result.bad,[],`${width}/${lang}`);tableLayouts.push({width,lang,tables:result.tables});
    // Every visible word / hidden transcript matches exactly what the button speaks.
    assert.deepEqual(await run(`(()=>{const bad=[];for(const b of document.querySelectorAll('[data-pron-table] [data-pron-audio]')){const expected=window.SVNumbersTimeLesson.audioItems(b.dataset.pronAudio)[0].text,copy=b.closest('.pron-cell-audio')?.querySelector('[lang=sv]')||b.closest('td').querySelector('.pron-spoken-text p');if(copy.textContent!==expected)bad.push(b.dataset.pronAudio)}return bad})()`),[]);
    await run(`document.querySelectorAll('.pron-spoken-text').forEach(d=>d.open=true)`);await frame();assert(await run('document.documentElement.scrollWidth<=innerWidth'));await run(`document.querySelectorAll('.pron-spoken-text').forEach(d=>d.open=false)`);
    if(lang==='ru'){await run(`document.querySelector('.pron-audio-tools').scrollIntoView({block:'start',behavior:'instant'});window.scrollBy({top:-140,behavior:'instant'})`);await shot(`audio-tools-${width}`);}
    if(lang==='ru')for(const table of ['months','ordinals','opening-hours','bus-times','school-times','clock-times']){await run(`document.querySelector('[data-pron-table="${table}"]').scrollIntoView({block:'start',behavior:'instant'});window.scrollBy({top:-140,behavior:'instant'})`);await shot(`${table}-${width}`);}
   }
  }
  console.log('PASS: all 10 tables at 320/390/768/1440 in RU/UK/EN/SV; scroll, 44px targets, transcripts');
  await openLesson(8,'ru');await run(`document.querySelectorAll('.pron-spoken-text').forEach(d=>d.open=false);window.__stateBefore=JSON.stringify(state);window.__storageBefore=JSON.stringify({...localStorage});window.__sessionBefore=JSON.stringify({...sessionStorage})`);
  assert.deepEqual(await run(`[...document.querySelector('[data-pron-voice]').options].map(o=>o.value)`),['sv-remote','sv-local']);
  assert.equal(await run(`document.querySelector('[data-pron-voice]').value`),'sv-local');
  let audioCommands=0,segments=0;
  for(const rate of ['0.6','0.75','1']){
   await choose('[data-pron-rate]',rate);
   const check=await run(`(async()=>{let commands=0,segments=0;for(const b of document.querySelectorAll('[data-pron-audio]')){window.__spoken=[];b.click();await Promise.resolve();await Promise.resolve();if(!window.__spoken.length)throw Error('No speech '+b.dataset.pronAudio);let i=0;while(window.__spoken[i]){const u=window.__spoken[i++];if(u.rate!==${rate}||u.lang!=='sv-SE'||u.voice.lang!=='sv-SE')throw Error('Wrong rate/voice '+b.dataset.pronAudio);u.onend();segments++;}commands++;if(!document.querySelector('[data-pron-stop]').hidden)throw Error('Stop did not reset');}return {commands,segments}})()`);
   audioCommands+=check.commands;segments+=check.segments;
  }
  await choose('[data-pron-rate]','0.75');
  await click('.pron-voice-picker summary');await choose('[data-pron-voice]','sv-remote');await click('[data-pron-audio="phrase:months:0"]');await frame();assert.equal(await run('window.__spoken.at(-1).voice.voiceURI'),'sv-remote');assert.equal(await run('window.__spoken.at(-1).text'),'januari');
  const cancelled=await run('window.__cancelled');await click('[data-pron-audio="phrase:months:0"]');assert(await run('window.__cancelled')>cancelled);assert(await run(`document.querySelector('[data-pron-stop]').hidden`));
  await click('[data-pron-audio="reading"]');await frame();await run('window.__stale=window.__spoken.at(-1)');await click('[data-pron-audio="phrase:months:1"]');await frame();const count=await run('window.__spoken.length');await run('window.__stale.onend()');assert.equal(await run('window.__spoken.length'),count,'previous sequence must stay cancelled');
  await click('[data-pron-stop]');assert(await run(`document.querySelector('[data-pron-stop]').hidden`));
  await click('[data-pron-audio="reading"]');await frame();await choose('[data-pron-rate]','0.6');assert(await run(`document.querySelector('[data-pron-stop]').hidden`));await click('[data-pron-audio="phrase:months:2"]');await frame();assert.equal(await run('window.__spoken.at(-1).rate'),.6);await click('[data-pron-stop]');
  // A removed choice falls back to an available Swedish voice. Never English.
  await run(`window.__savedVoices=window.__voices;window.__voices=window.__voices.filter(v=>v.voiceURI!=='sv-remote');speechSynthesis.dispatchEvent(new Event('voiceschanged'))`);await frame();assert.equal(await run(`document.querySelector('[data-pron-voice]')`),null);await click('[data-pron-audio="phrase:months:0"]');await frame();assert.equal(await run('window.__spoken.at(-1).voice.voiceURI'),'sv-local');await click('[data-pron-stop]');
  await run(`window.__voices=[{name:'English',lang:'en-US',default:true}];window.__spoken=[];speechSynthesis.dispatchEvent(new Event('voiceschanged'));window.SVNumbersTimeLesson.play('reading')`);assert.equal(await run('window.__spoken.length'),0);assert(await run(`document.querySelector('[data-pron-audio-status]').textContent.includes('недоступен')`));
  await run(`(async()=>{window.__voices=[];const playback=window.SVNumbersTimeLesson.play('phrase:months:0');speechSynthesis.dispatchEvent(new Event('voiceschanged'));setTimeout(()=>{window.__voices=window.__savedVoices;speechSynthesis.dispatchEvent(new Event('voiceschanged'))},20);await playback})()`);assert.equal(await run('window.__spoken.at(-1).text'),'januari');assert.equal(await run('window.__spoken.at(-1).voice.lang'),'sv-SE');await click('[data-pron-stop]');
  await run(`(async()=>{window.__voices=[];window.__spoken=[];const playback=window.SVNumbersTimeLesson.play('reading');window.SVNumbersTimeLesson.stop();window.__voices=window.__savedVoices;speechSynthesis.dispatchEvent(new Event('voiceschanged'));await playback})()`);assert.equal(await run('window.__spoken.length'),0,'cancel while waiting for voices');
  assert(await run('JSON.stringify(state)===window.__stateBefore'));assert(await run('JSON.stringify({...localStorage})===window.__storageBefore'));assert(await run('JSON.stringify({...sessionStorage})===window.__sessionBefore'));
  const nativeVoices=await run(`window.__nativeSpeech.getVoices().filter(v=>v.lang.toLowerCase()==='sv-se').map(v=>({name:v.name,lang:v.lang,localService:v.localService}))`);
  assert.deepEqual(errors,[]);assert.deepEqual(localFailures,[]);assert.deepEqual(rpcRequests,[]);
  const report={browser:(await send('Browser.getVersion')).product,tableLayouts,unchangedLessonLayouts:baselines.size,audioCommands,segments,nativeVoices,errors,localFailures,rpcRequests,limits:['Voice selection, utterance text/rate and sequencing tested with a controllable Web Speech API; no acoustic assessment','HTTPS blocked; isolated browser profile; no production requests']};fs.writeFileSync(path.join(output,'verification.json'),JSON.stringify(report,null,2));
  console.log('PASS:',JSON.stringify({unchangedLessonLayouts:baselines.size,lesson8Layouts:tableLayouts.length,audioCommands,segments,nativeVoices,reports:output}));
 }finally{ws.close();await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);}
})().catch(e=>{console.error(e);process.exitCode=1});
