/* Real service-worker update/offline check in a disposable local Chrome profile.
   SL_NUMBERS_TIME_URL=http://127.0.0.1:8768/ SL_BROWSER_PORT=9228 node tests/numbers-time-pwa-browser.cjs
   No production requests. Never run against a personal browser profile. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..'),base=process.env.SL_NUMBERS_TIME_URL||'http://127.0.0.1:8768/',port=process.env.SL_BROWSER_PORT||9228;
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const release=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/const RELEASE = '([^']+)'/)[1],shell='svenska-latt-'+release+'-shell';
const output=path.resolve(process.env.SL_NUMBERS_TIME_REPORT||path.join(os.tmpdir(),'svenska-lesson8-qa'));
assert(output!==root&&!output.startsWith(root+path.sep));fs.mkdirSync(output,{recursive:true});
(async()=>{
 const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
 const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let n=0,loadWaiter;const pending=new Map(),errors=[],rpc=[];
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++n,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},20000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}))});
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}else if(m.method==='Page.loadEventFired'){loadWaiter?.();loadWaiter=null}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Network.requestWillBeSent'&&/\/rest\/v1\/rpc\//.test(m.params.request.url))rpc.push(m.params.request.url);else if(m.method==='Fetch.requestPaused')void send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/javascript'}],body:Buffer.from('window.SV_SUPABASE={};').toString('base64')})};
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const ready=()=>run(`new Promise((r,j)=>{let n=0;const t=setInterval(()=>{if(document.querySelector('[data-grammar-lesson="lesson-8"]')){clearInterval(t);r(true)}else if(++n>250){clearInterval(t);j(Error('Lesson boot timeout'))}},40)})`);
 const reload=async()=>{const loaded=new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Reload load-event timeout')),15000);loadWaiter=()=>{clearTimeout(timer);r()}});await send('Page.reload');await loaded;await ready()};
 const fixture=`(()=>{localStorage.setItem('lesson8-qa-sentinel','keep progress');sessionStorage.setItem('lesson8-qa-sentinel','keep session');return JSON.stringify({local:{...localStorage},session:{...sessionStorage}})})()`;
 const snapshot=`JSON.stringify({local:{...localStorage},session:{...sessionStorage}})`;
 const dbRead=`new Promise((resolve,reject)=>{const r=indexedDB.open('lesson8-qa-sentinel',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('queue').objectStore('queue').get('pending');q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>reject(q.error)};r.onerror=()=>reject(r.error)})`;
 try{
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*']});await send('Fetch.enable',{patterns:[{urlPattern:'*supabase-config.js*',requestStage:'Request'}]});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('sv-cookie-choice','rejected');window.__lesson8Document=crypto.randomUUID()`});
  await send('Page.navigate',{url:base+'#lesson/lesson-8'});await ready();
  await run(`Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise((_,j)=>setTimeout(()=>j(Error('Worker installation timeout')),10000))])`);
  await send('Network.setBypassServiceWorker',{bypass:false});
  if(!await run('!!navigator.serviceWorker.controller')){await reload();}
  assert(await run('!!navigator.serviceWorker.controller'));
  const before=await run(fixture);
  await run(`new Promise((resolve,reject)=>{const r=indexedDB.open('lesson8-qa-sentinel',1);r.onupgradeneeded=()=>r.result.createObjectStore('queue');r.onsuccess=()=>{const db=r.result,t=db.transaction('queue','readwrite');t.objectStore('queue').put({eventId:'pending-original',payload:'unchanged'},'pending');t.oncomplete=()=>{db.close();resolve(true)};t.onerror=()=>reject(t.error)};r.onerror=()=>reject(r.error)})`);
  await run(`caches.open('lesson8-qa-unrelated').then(c=>c.put(new URL('user-sentinel',location.href),new Response('keep unrelated cache')))`);
  const index=fs.readFileSync(path.join(root,'index.html'),'utf8'),files=['index.html','lessons.json','app.js','pronouns-lesson.js','pronouns-lesson.css'];
  for(const name of files){
   const version=index.match(new RegExp(name.replaceAll('.','\\.')+'\\?v=(\\d+)'))?.[1],url=new URL(name+(version?'?v='+version:''),base).href,canonical=new URL(name,base).href;
   await run(`caches.open(${JSON.stringify(shell)}).then(c=>c.put(${JSON.stringify(canonical)},new Response('stale lesson 8 resource')))`);
   assert.equal(await run(`fetch(${JSON.stringify(url)}).then(r=>r.text())`),fs.readFileSync(path.join(root,name),'utf8'),'network refresh '+name);
   assert(await run(`new Promise((resolve,reject)=>{let n=0;const poll=async()=>{const r=await (await caches.open(${JSON.stringify(shell)})).match(${JSON.stringify(canonical)});if(r&&(await r.text())!=='stale lesson 8 resource')resolve(true);else if(++n>100)reject(Error('Cache refresh timeout'));else setTimeout(poll,20)};poll()})`));
  }
  assert.equal(await run(snapshot),before,'refresh preserves local/session data');
  assert.deepEqual(await run(dbRead),{eventId:'pending-original',payload:'unchanged'});
  const onlineDocument=await run('window.__lesson8Document');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await reload();assert.notEqual(await run('window.__lesson8Document'),onlineDocument,'a fresh document must boot offline');assert.equal(await run('navigator.onLine'),false);assert.equal(await run('document.querySelectorAll("[data-pron-task]").length'),48);
  assert.equal(await run(snapshot),before,'offline reload preserves local/session data');assert.deepEqual(await run(dbRead),{eventId:'pending-original',payload:'unchanged'});
  assert.equal(await run(`caches.open('lesson8-qa-unrelated').then(c=>c.match(new URL('user-sentinel',location.href))).then(r=>r.text())`),'keep unrelated cache');
  assert.equal(await run(`window.SVNumbersTimeLesson.startPreview();window.SVNumbersTimeLesson.check(LESSONS[7].numbersTimeChapter.previewTest.questions[0].id,LESSONS[7].numbersTimeChapter.previewTest.questions[0].answerId).correct`),true,'preview works offline');
  assert.equal(await run(snapshot),before);assert.deepEqual(errors,[]);assert.deepEqual(rpc,[]);
  const report={browser:(await send('Browser.getVersion')).product,refreshedFiles:files,offlineLesson:true,offlinePreview:true,offlineDocumentReloaded:true,localStoragePreserved:true,sessionStoragePreserved:true,indexedDbQueuePreserved:true,unrelatedCachePreserved:true,errors,rpc};
  fs.writeFileSync(path.join(output,'pwa-verification.json'),JSON.stringify(report,null,2));console.log('PASS:',JSON.stringify(report));
 }finally{await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}).catch(()=>{});ws.close();await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`)}
})().catch(e=>{console.error(e);process.exitCode=1});
