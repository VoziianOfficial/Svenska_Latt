/* Lesson 8: content, frozen history, renderer regression and preview isolation.
   No network, database, migrations or production calls. Run: node tests/numbers-time.cjs */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,n),'utf8');
// Freeze this chapter's published starting point, including after the feature is committed.
const baselineRef='7c191ba76fb7e9359896daa7a39e60d23433726e';
const head=n=>cp.execFileSync('git',['show',baselineRef+':'+n],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
const lessons=JSON.parse(read('lessons.json')),published=JSON.parse(head('lessons.json')),lesson=lessons.find(l=>l.id==='lesson-8'),c=lesson.numbersTimeChapter,f=c.previewTest,langs=['ru','uk','en','sv'];
assert.equal(lessons.length,published.length);assert.equal(lessons.filter(l=>l.id==='lesson-8').length,1);
for(const old of published){const current=lessons.find(l=>l.id===old.id);assert.deepEqual(current.questions,old.questions,old.id+' historical questions');assert.deepEqual(old.id==='lesson-8'?Object.fromEntries(Object.entries(current).filter(([k])=>k!=='numbersTimeChapter')):current,old,old.id+' published content');}
assert.equal(lesson.questions.length,published.find(l=>l.id==='lesson-8').questions.length);assert(!c.finalTest);assert.equal(f.assessment,'local-preview');for(const k of ['capability','resultKey','rewardQuizId'])assert(!(k in f));
assert.equal(c.questions.length,48);assert.equal(f.questions.length,24);assert.equal(f.questionCount,24);assert.equal(f.passPercent,80);assert.equal(c.dialogues.length,4);assert.equal(c.tables.length,10);assert.equal(c.writing.length,4);assert.equal(c.reading.lines.length,16);
assert.equal(c.sections.flatMap(s=>s.rules).length,18);
function localized(x){assert(x&&typeof x==='object');assert.deepEqual(Object.keys(x).sort(),[...langs].sort());for(const lang of langs){assert(typeof x[lang]==='string'&&x[lang].trim());assert(!/undefined|\bTODO\b/.test(x[lang]));if(['en','sv'].includes(lang))assert(!/[А-Яа-яЁёІіЇїЄєҐґ]/.test(x[lang]),x[lang]);}}
const refs=new Set(c.sections.flatMap(s=>s.rules.map(r=>r.id))),sources=new Set(c.sources.map(s=>s.id)),ids=new Set();
localized(c.title);localized(c.description);c.goals.forEach(localized);localized(c.sourceNote);Object.values(c.numberReference).forEach(localized);
for(const section of c.sections){localized(section.title);for(const r of section.rules){for(const k of ['title','text','theory','pattern','comparison','mistakes','limits'])localized(r[k]);assert(r.examples.length>=2);r.examples.forEach(e=>{localized(e.meaning);assert.equal(e.meaning.sv,e.sv)});localized(r.mini.prompt);localized(r.mini.explanation);assert(r.mini.answer);assert(r.sources.every(s=>sources.has(s)));}}
for(const t of c.tables){localized(t.title);t.headers.forEach(localized);for(const row of t.rows){assert.equal(row.cells.length,t.headers.length);row.cells.forEach(localized);}}
const contexts=new Set(['reading',...c.dialogues.map(d=>d.id)]);
for(const d of c.dialogues){for(const k of ['title','situation','continuation'])localized(d[k]);assert(d.lines.length>=8);for(const l of d.lines)for(const lang of langs)assert(l[lang]);d.vocabulary.forEach(w=>localized(w.meaning));assert.equal(c.questions.filter(q=>q.context===d.id).length,2);}
localized(c.reading.title);localized(c.reading.tip);for(const l of c.reading.lines){for(const lang of langs)assert(l[lang]);l.annotations.forEach(a=>localized(a.role));}c.reading.vocabulary.forEach(w=>localized(w.meaning));assert.equal(c.questions.filter(q=>q.context==='reading').length,4);
for(const w of c.writing){for(const k of ['title','prompt','requirements','criteria','translation'])localized(w[k]);assert.equal(w.model,w.translation.sv);}
for(const [bank,questions] of [['practice',c.questions],['preview',f.questions]]){const counts={};for(const q of questions){assert(!ids.has(q.id));ids.add(q.id);counts[q.type]=(counts[q.type]||0)+1;localized(q.prompt);assert(q.ruleRefs.length&&q.ruleRefs.every(r=>refs.has(r)));if(q.context)assert(bank==='practice'?contexts.has(q.context):f.contexts[q.context]);if(q.type==='choice'){assert.equal(q.options.filter(o=>o.id===q.answerId).length,1);for(const lang of langs)assert.equal(new Set(q.options.map(o=>o.text[lang])).size,q.options.length);for(const o of q.options){localized(o.text);localized(o.feedback);assert(langs.every(l=>o.text[l]===o.text.sv));}}else{localized(q.good);localized(q.bad);assert(q.answer);if(q.type==='arrange')assert.deepEqual([...q.tokens].sort(),q.answer.split(' ').sort());}}assert.deepEqual(Object.keys(counts).sort(),['arrange','choice','cloze']);console.log(bank,counts);}
for(const k of ['title','startLabel','notice','passed','retry','nextLabel','finishLabel','reviewLabel','historyNote'])localized(f[k]);for(const ctx of Object.values(f.contexts)){localized(ctx.title);assert(ctx.text);assert(!c.reading.lines.some(l=>ctx.text.includes(l.sv)));}
// Preserve the installed runtime version; practice additions do not alter its contract.
assert.equal(read('app.js').match(/version:'(static-[^']+)'/)[1],head('app.js').match(/version:'(static-[^']+)'/)[1]);
// All pre-existing SQL and runtime persistence files are untouched.
// Public shell upgrades are covered by service-worker.cjs; user persistence is frozen.
for(const n of ['supabase-progress.js','supabase-rpc.js','supabase-client.js','server.py','scripts/quiz_catalog.cjs','scripts/check_supabase_manifest.py'])assert.equal(read(n),head(n),n+' changed');
assert.equal(cp.execFileSync('git',['diff','--name-only','HEAD','--','supabase'],{cwd:root,encoding:'utf8'}),'');
const latest=read('supabase/migrations/202611270024_noun_tables.sql');assert.match(latest,/"lesson-8": 10/);assert(!latest.includes(f.id));
function environment(baseline=false){
 const events={},storage=new Map(),session=new Map(),spoken=[];
 const document={addEventListener(type,fn){(events[type]??=[]).push(fn)},querySelector:s=>s==='.pronouns-lesson'?{}:null,querySelectorAll:()=>[],getElementById:()=>null};
 const window={addEventListener(){},speechSynthesis:{cancel(){},getVoices:()=>[{lang:'sv-SE'}],speak:u=>spoken.push(u)}};
 const ctx={window,document,speechSynthesis:window.speechSynthesis,console,URL,Response,Date,Math,setTimeout,clearTimeout,location:{hash:'',hostname:'127.0.0.1',pathname:'/'},navigator:{},SpeechSynthesisUtterance:function(text){this.text=text},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sessionStorage:{getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)}};
 vm.createContext(ctx);for(const n of ['locale-content.js','alphabet-lesson.js','greetings-lesson.js','pronouns-lesson.js','app.js'])vm.runInContext((baseline&&['pronouns-lesson.js','app.js'].includes(n)?head(n):read(n)).replace(/\nboot\(\);/g,''),ctx);
 const run=s=>vm.runInContext(s,ctx);run(`LESSONS=${JSON.stringify(lessons)};WORDS=${read('words.json')};BOOKS=${read('books.json')};state=defaultState();render=()=>{};navigate=(r,p='')=>{route=r;routeParam=p};toast=()=>{}`);
 const preview=action=>{const target={closest(s){if(s==='.pronouns-lesson')return {closest:s=>s==='[data-grammar-lesson="lesson-8"]'?{}:null};if(s==='[data-pron-preview]')return {dataset:{pronPreview:action}};return null}};for(const listener of events.click)listener({target});};
 return {ctx,run,preview,storage,session,spoken};
}
async function checkPwaRefresh(){
 const index=read('index.html'),oldIndex=head('index.html'),versions=new Map();
 for(const file of ['app.js','pronouns-lesson.js','pronouns-lesson.css']){
  const pattern=new RegExp(file.replaceAll('.', '\\.')+'\\?v=(\\d+)');
  const current=index.match(pattern),previous=oldIndex.match(pattern);
  assert(current&&previous&&Number(current[1])>Number(previous[1]),file+' version must advance');versions.set(file,current[1]);
 }
 const scope='https://local.test/svenska/',store=new Map(),handlers={},files=['index.html','lessons.json',...versions.keys()];let online=true,requests=0;
 for(const file of files)store.set(new URL(file,scope).href,new Response('stale published content'));
 const cache={async match(url){return store.get(url)?.clone()},async put(url,response){store.set(url,response.clone())}};
 vm.runInNewContext(read('sw.js'),{URL,Request,Response,caches:{open:async()=>cache},fetch:async(request,options)=>{requests++;assert.equal(options.cache,'no-cache');if(!online)throw Error('offline');return new Response(read(new URL(request.url).pathname.split('/').at(-1)))},self:{registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(type,fn)=>handlers[type]=fn}});
 async function load(file){const pending=[];let response;handlers.fetch({request:{url:new URL(file+(versions.has(file)?'?v='+versions.get(file):''),scope).href,method:'GET',destination:versions.has(file)?'script':''},respondWith:p=>response=p,waitUntil:p=>pending.push(p)});const result=await response;await Promise.all(pending);return result.text()}
 for(const file of files)assert.equal(await load(file),read(file),file+' must replace stale PWA content');
 assert.equal(requests,files.length);
 online=false;
 for(const file of files)assert.equal(await load(file),read(file),file+' must retain refreshed offline content');
 console.log('PASS: advanced JS/CSS versions; stale PWA cache replaced with current index, lesson data and assets; refreshed lesson works offline');
}
(async()=>{
await checkPwaRefresh();
const old=environment(true),now=environment();let branches=0;
for(const lang of langs){for(const id of Array.from({length:50},(_,i)=>i+1).filter(id=>id!==8)){const expr=`state.settings.language='${lang}';route='lesson';routeParam='lesson-${id}';renderLesson()`;assert.equal(now.run(expr),old.run(expr),'published renderer '+id+'/'+lang);}
 now.run(`state.settings.language='${lang}';route='lesson';routeParam='lesson-8'`);const before=now.run('JSON.stringify(state)'),html=now.run('renderLesson()');assert.equal((html.match(/data-pron-task="numbers-time-practice/g)||[]).length,48);assert.equal((html.match(/data-pron-writing=/g)||[]).length,4);assert(!html.includes('data-action="lesson-test"'));assert(html.includes(f.title[lang]));assert.equal(now.run('window.SVNumbersTimeLesson.labels().start'),f.startLabel[lang]);assert(html.includes(f.notice[lang]));if(['en','sv'].includes(lang))assert(!/[А-Яа-яЁёІіЇїЄєҐґ]/.test(html.replace(/<[^>]*>/g,'')));
 for(const q of c.questions){assert.equal(now.run(`window.SVNumbersTimeLesson.check('${q.id}','')`),null);for(const value of q.options?q.options.map(o=>o.id):[q.answer,'fel svar']){assert.equal(now.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify(value)}).correct`),q.options?value===q.answerId:value===q.answer);branches++;}}
 assert.equal(now.run('JSON.stringify(state)'),before);
 now.preview('start');const startHtml=now.run('renderLesson()');now.preview('next');assert.equal(now.run('renderLesson()'),startHtml,'cannot skip unanswered question');
 for(const q of f.questions){const value=q.answerId||q.answer;assert(now.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify(value)}).correct`));assert(now.run(`window.SVNumbersTimeLesson.check('${q.id}','fel svar').correct`),'first answer must stay fixed');now.preview('next');}
 assert(now.run('renderLesson()').includes('24 / 24'));assert.equal(now.run('JSON.stringify(state)'),before);now.preview('start');}
const tokens=[...now.run('renderLesson()').matchAll(/data-pron-audio="([^"]+)"/g)].map(m=>m[1]);for(const token of new Set(tokens)){const items=now.run(`window.SVNumbersTimeLesson.audioItems(${JSON.stringify(token)})`);assert(items.length&&items.every(i=>i.text),'audio '+token);}
for(const [token,lines] of [['dialogue:bus',c.dialogues[0].lines],['reading',c.reading.lines]]){await now.run(`window.SVNumbersTimeLesson.play('${token}')`);for(const line of lines){assert.equal(now.spoken.at(-1).text,line.sv);assert.equal(now.spoken.at(-1).lang,'sv-SE');now.spoken.at(-1).onend();}now.run('window.SVNumbersTimeLesson.stop()');}
// Completed and unfinished previews do not mutate a guest/account state or session.
for(const account of [false,true])for(const correct of [19,20,24]){const env=environment();env.run(`state.xp=235;state.completed=['lesson-8'];state.quizResults['lesson:lesson-8']={correct:10,total:10,rewarded:true};user=${account?"{id:'account-a'}":'null'};window.SVProgress=new Proxy({},{get(){throw Error('preview touched progress API')}});route='lesson';routeParam='lesson-8'`);
 const before=env.run('JSON.stringify(state)'),session=env.run('JSON.stringify(quiz)');for(const mode of ['lesson','mixed']){await env.run(`startQuiz('${mode}','lesson-8')`);assert.equal(env.run('JSON.stringify(quiz)'),session)}for(let i=0;i<24;i++){const q=f.questions[i],answer=i<correct?(q.answerId||q.answer):(q.options?q.options.find(o=>o.id!==q.answerId).id:'fel svar');env.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify(answer)})`);env.preview('next');}
 const html=env.run('renderLesson()');assert(html.includes(correct+' / 24'));assert(html.includes((correct>=20?f.passed:f.retry).ru));assert(html.includes('pron-history'));assert.equal(env.run('JSON.stringify(state)'),before);assert.equal(env.run('JSON.stringify(quiz)'),session);assert.equal(env.storage.size,0);assert.equal(env.session.size,0);
 env.run("user={id:'account-b'}");assert(!env.run('renderLesson()').includes('pron-preview-result'),'owner isolation');}
// Every wrong option and free-text failure gets feedback; fresh attempts per option.
for(const q of f.questions){for(const answer of q.options?q.options.map(o=>o.id):[q.answer,'fel svar']){now.preview('start');assert.equal(now.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify(answer)}).correct`),q.options?answer===q.answerId:answer===q.answer);branches++;}}
// Accepted variants, case/spacing, and Swedish diacritics have meaningful boundaries.
for(const q of c.questions.filter(q=>q.type==='cloze')){
 for(const answer of q.accepted||[q.answer])assert(now.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify('  '+answer.toUpperCase()+'  ')}).correct`));
 if(/[åäö]/.test(q.answer)){const wrong=q.answer.replace(/[åäö]/g,'a');assert(!now.run(`window.SVNumbersTimeLesson.check('${q.id}',${JSON.stringify(wrong)}).correct`),'diacritics '+q.id)}
}
// Launching a preview must preserve even an existing, unfinished scored session.
const active=environment();active.run(`route='lesson';routeParam='lesson-8';quiz.active=true;quiz.finished=false;quiz.bank='previous-bank';quiz.questions=[{questionId:'saved-original'}]`);
const activeSnapshot=active.run('JSON.stringify(quiz)');await active.run("startQuiz('lesson','lesson-8')");assert.equal(active.run('JSON.stringify(quiz)'),activeSnapshot);
assert.equal(now.run("alphabetFinalConfig('lesson-8')"),null,'preview excluded from scored catalog');
console.log(`PASS: 4 locales; ${branches} answer branches; 196 published lesson renders unchanged; all audio targets; 19/24,20/24,24/24 guest/account attempts; no XP/history/storage/session/RPC writes`);
})().catch(e=>{console.error(e);process.exitCode=1});
