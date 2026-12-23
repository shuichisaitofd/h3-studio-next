const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=name=>fs.readFileSync(path.join(__dirname,'../b3',name),'utf8');
const settle=(ms=40)=>new Promise(r=>setTimeout(r,ms));
function page(state){
 const dom=new JSDOM('<section data-page="settings"><div class="card">a</div></section>',{url:'https://example.test/b3/',runScripts:'outside-only'});
 const w=dom.window, calls=[];
 w.__pods=[{id:'rp',name:'RunPod',baseUrl:'https://abc-8188.proxy.runpod.net',runpodId:'abc'}];w.__active='rp';
 w.getPods=()=>JSON.parse(JSON.stringify(w.__pods));w.savePods=p=>{w.__pods=p;};
 w.setActivePod=id=>{w.__active=id;};w.getActivePod=()=>w.__pods.find(p=>p.id===w.__active)||null;
 w.renderPods=()=>{};w.reconnectPod=()=>{};w.confirm=()=>true;
 w.setTimeout=(f,ms)=>setTimeout(f,Math.min(ms,5));
 w.fetch=async(url,opts)=>{const body=opts&&opts.body?JSON.parse(opts.body):{};calls.push({url:String(url),body});
  const p=new URL(url).pathname;let d={ok:true,pods:[]};
  if(p.endsWith('/vast/pods'))d=body.key==='bad'?{ok:false,error:'401'}:{ok:true,pods:state.machines};
  if(p.endsWith('/vast/watch'))d={ok:true,watch:'w1'};
  if(p.endsWith('/vast/watch-status'))d={ok:true,...state.status.shift()};
  if(p.endsWith('/vast/delete')){state.machines=[];d={ok:true};}
  return{ok:true,status:200,json:async()=>d};};
 w.eval(source('runpod.js'));w.eval(source('vast.js'));
 return {dom,w,calls,$:s=>w.document.querySelector(s)};
}
test('switch, save key, start, auto connect, delete; RunPod entry is left alone',async()=>{
 const url='https://ab-cd.trycloudflare.com';
 const state={machines:[{id:7,gpu:'L40S',status:'running',costPerHr:0.75,url}],status:[{status:'booting',attempt:1,price:0.75},{status:'retrying',attempt:1},{status:'ok',id:7,url,price:0.75}]};
 const {dom,w,calls,$}=page(state);await settle();
 const tabs=w.document.querySelectorAll('#nxProviderTabs button');
 assert.equal($('#nxVastCard').style.display,'none');assert.equal($('#nxRunpodCard').style.display,'');
 tabs[1].click();await settle();
 assert.equal($('#nxRunpodCard').style.display,'none');assert.equal($('#nxVastCard').style.display,'');
 $('#nxVaKey').value='bad';$('#nxVaKeySave').click();await settle();
 assert.equal(w.localStorage.getItem('h3nextVastKey'),null);assert.match($('#nxVaMsg').textContent,/使えません/);
 $('#nxVaKey').value='good';$('#nxVaKeySave').click();await settle();
 $('#nxVaStart').click();await settle(200);
 const start=calls.find(c=>c.url.endsWith('/vast/watch'));
 assert.match(start.body.image,/^ghcr\.io\/shuichisaitofd\/runpod-h3-mobile:/);
 assert.equal(calls.filter(c=>c.url.endsWith('/vast/watch')).length,1);
 assert.match($('#nxVaMsg').textContent,/起動しました/);
 assert.equal(w.getActivePod().baseUrl,url);assert.equal(w.__pods.length,2);
 assert.equal($('#nxVaStart').textContent,'起動');
 [...w.document.querySelectorAll('#nxVaList button')].find(b=>b.textContent==='削除').click();await settle(100);
 assert.deepEqual(w.__pods.map(p=>p.id),['rp']);assert.equal(w.__active,'rp');
 assert.equal(calls.find(c=>c.url.endsWith('/vast/delete')).body.id,7);
 assert.match($('#nxVaList').textContent,/かかっていません/);
 dom.window.close();
});
