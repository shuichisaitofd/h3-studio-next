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
