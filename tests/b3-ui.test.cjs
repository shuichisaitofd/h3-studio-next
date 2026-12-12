const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=name=>fs.readFileSync(path.join(__dirname,'../b3',name),'utf8');
const settle=()=>new Promise(r=>setTimeout(r,25));
function queueWindow(){
 const dom=new JSDOM('<button id="refreshQueue"></button><div id="queue"></div>',{url:'https://example.test/b3/',runScripts:'outside-only'});
 const w=dom.window;
 w.state={jobs:new Map()};w.currentPod='https://pod-a.test';w.apiUrl=p=>w.currentPod+p;
 w.page=()=>{};w.reconnectPod=()=>{};w.h3Tick=()=>{};
 w.jobCard=(title,mode,seconds,steps,ratio,mp,prompt,status)=>{const d=w.document.createElement('div');d.className='queue';d.textContent=title+' '+status;return d;};
 return {dom,w};
}
const item=(id,title)=>[1,id,{}, {h3_mobile:{title,mode:'i2v',seconds:5}}];
test('reload recovers running and pending jobs; repeated refresh keeps the same cards without resubmission',async()=>{
 const {dom,w}=queueWindow();const calls=[];
 w.fetch=async(url,opts)=>{calls.push({url,opts});return{ok:true,json:async()=>({queue_running:[item('r1','Running')],queue_pending:[item('p1','Pending')]})};};
 w.eval(source('running-restore.js'));await settle();
 assert.equal(w.state.jobs.size,2);const card=w.state.jobs.get('r1').card;
 await w.h3RestoreRunning();
 assert.equal(w.document.querySelectorAll('#queue .queue').length,2);
 assert.equal(w.state.jobs.get('r1').card,card);
 assert.ok(calls.every(x=>x.url.endsWith('/queue')&&!x.opts.method));
 assert.match(card.textContent,/再接続後/);
 dom.window.close();
});
test('network failure preserves the visible job and the refresh button reads queue instead of history',async()=>{
 const {dom,w}=queueWindow();let fail=false;const urls=[];
 w.fetch=async url=>{urls.push(url);if(fail)throw Error('offline');return{ok:true,json:async()=>({queue_running:[item('r1','Keep')],queue_pending:[]})};};
 w.eval(source('running-restore.js'));await settle();const card=w.state.jobs.get('r1').card;
 fail=true;await w.document.getElementById('refreshQueue').onclick();
 assert.equal(w.state.jobs.get('r1').card,card);assert.ok(card.isConnected);
 assert.match(w.document.getElementById('b3QueueNotice').textContent,/項目は残して/);
 assert.ok(urls.every(x=>x.endsWith('/queue')));dom.window.close();
});
test('a delayed response from the old Pod cannot replace the current Pod jobs',async()=>{
 const {dom,w}=queueWindow();let release;
 w.fetch=url=>url.startsWith('https://pod-a')?new Promise(r=>{release=()=>r({ok:true,json:async()=>({queue_running:[item('a','A')]})});}):Promise.resolve({ok:true,json:async()=>({queue_running:[item('b','B')]})});
 w.eval(source('running-restore.js'));w.currentPod='https://pod-b.test';await w.h3RestoreRunning();
 release();await settle();assert.deepEqual([...w.state.jobs.keys()],['b']);dom.window.close();
});
test('history fully preloads only the visible clip and reuses its observer across DOM updates',async()=>{
 const dom=new JSDOM('<div class="history-tools"><div class="view-toggle"></div></div><button id="historyLargeMode"></button><button id="historyListMode"></button><div id="historyList" class="large-view"></div>',{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;const observers=[];const paused=new WeakMap();
 Object.defineProperty(w.HTMLMediaElement.prototype,'paused',{get(){return paused.get(this)!==false;}});
 w.HTMLMediaElement.prototype.pause=function(){paused.set(this,true);};
 w.HTMLMediaElement.prototype.play=function(){paused.set(this,false);return Promise.resolve();};
 w.IntersectionObserver=class{constructor(cb){this.cb=cb;this.targets=[];observers.push(this);}observe(v){this.targets.push(v);}unobserve(){}disconnect(){}};
 const root=w.document.getElementById('historyList');
 for(let n=0;n<50;n++){const v=w.document.createElement('video');v.className='history-media';v.preload='metadata';root.appendChild(v);}
 w.eval(source('history-playback.js'));await settle();
 const videos=[...root.querySelectorAll('video')];assert.ok(videos.every(v=>v.preload==='none'));
 const entry=(v,height)=>({target:v,isIntersecting:height>0,intersectionRect:{height},boundingClientRect:{height:500}});
 observers[0].cb([entry(videos[0],300),entry(videos[1],100)]);await settle();
 assert.equal(videos[0].preload,'auto');assert.equal(videos[1].preload,'metadata');
 assert.equal(videos.filter(v=>v.preload==='auto').length,1);assert.equal(videos.filter(v=>!v.paused).length,1);
 root.appendChild(w.document.createElement('span'));await settle();assert.equal(observers.length,1);
 observers[0].cb([entry(videos[0],0),entry(videos[1],300)]);await settle();
 assert.equal(videos[0].paused,true);assert.equal(videos[1].preload,'auto');assert.equal(videos[1].paused,false);
 root.classList.remove('large-view');await settle();assert.ok(videos.every(v=>v.paused));
 dom.window.close();
});
test('settings downloads skip list/video loading while per-job history and the ZIP request still work',async()=>{
 const dom=new JSDOM('<section class="page active" data-page="settings"></section><section class="page" data-page="history"><video src="https://pod.test/view?filename=clip.mp4"></video></section>',{url:'https://example.test/b3/',runScripts:'outside-only'});
 const w=dom.window;w.Response=Response;w.AbortController=AbortController;
 w.HTMLMediaElement.prototype.pause=function(){};w.HTMLMediaElement.prototype.load=function(){};
 const calls=[];w.fetch=async(url,options)=>{calls.push({url,options});return new Response('{}');};
 w.eval(source('download-tab.js'));
 const response=await w.fetch('https://pod.test/history');assert.deepEqual(await response.json(),{});
 assert.equal(calls.length,0);
 await w.fetch('https://pod.test/history/job-1');
 await w.fetch('https://pod.test/history?max_items=30');
 await w.fetch('https://pod.test/h3-mobile/api/history/download-all');
 assert.equal(calls.length,3);
 assert.equal(w.document.querySelector('video').getAttribute('src'),null);
 w.document.querySelector('[data-page="history"]').classList.add('active');await settle();
 const visible=await w.fetch('https://pod.test/history');await visible.json();
 assert.equal(calls.length,4);
 assert.match(w.document.querySelector('video').src,/clip.mp4/);
 dom.window.close();
});
test('leaving history aborts its in-flight list request without changing ZIP requests',async()=>{
 const dom=new JSDOM('<section class="page active" data-page="history"></section>',{url:'https://example.test/b3/',runScripts:'outside-only'});
 const w=dom.window;w.Response=Response;w.AbortController=AbortController;
 let receivedSignal;
 w.fetch=async(url,opts)=>{receivedSignal=opts.signal;return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('aborted'))));};
 w.eval(source('download-tab.js'));
 const pending=w.fetch('https://pod.test/history').catch(e=>e.message);
 w.document.querySelector('section').classList.remove('active');await settle();
 assert.equal(receivedSignal.aborted,true);assert.equal(await pending,'aborted');dom.window.close();
});
test('download controls are in Settings and the guard loads before shared app initialization',()=>{
 const dom=new JSDOM(source('index.html'));const d=dom.window.document;
 assert.equal(d.getElementById('downloadAll').closest('section').dataset.page,'settings');
 assert.equal(d.querySelector('[data-page="history"] #downloadAll'),null);
 assert.equal(d.querySelector('nav [data-target="downloads"]'),null);
 const scripts=[...d.querySelectorAll('script[src]')].map(s=>s.getAttribute('src'));
 assert.ok(scripts.findIndex(s=>s.includes('/b3/download-tab.js'))<scripts.findIndex(s=>s.startsWith('app.js')));
 dom.window.close();
});
