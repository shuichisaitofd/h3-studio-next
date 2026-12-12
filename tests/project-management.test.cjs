const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=name=>fs.readFileSync(path.join(__dirname,'../b3',name),'utf8');
const settle=()=>new Promise(resolve=>setTimeout(resolve,25));
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(records,group='テスト',filtered=null){
 const dom=new JSDOM('<div id="tabs"><select id="projectSelect"></select></div><section class="page active" data-page="projects"><div class="card"><button id="addProject"></button></div><div id="projectActiveList"></div><div id="projectArchiveList"></div></section>',{url:'https://example.test/b3/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;let data=clone(records),saves=0;
 w.localStorage.setItem('h3next.groups',JSON.stringify(['テスト','本番']));w.localStorage.setItem('h3next.activeGroup',group);
 w.getProjects=()=>clone(data);w.saveProjects=value=>{data=clone(value);saves++;};
 w.getActiveProjectId=()=>records.find(p=>!p.archived&&(p.group||'')===group)?.id;
 w.newProjectRecord=name=>({id:'new',name});w.switchProject=async()=>{};
 w.visibleProjects=()=>w.getProjects().filter(p=>!p.archived);
 w.renderProjectSettings=()=>{
  const root=w.document.getElementById('projectActiveList');root.replaceChildren();
  for(const p of data.filter(p=>!p.archived&&(!filtered||filtered.includes(p.id)))){
   const row=w.document.createElement('div');row.className='proj-row';row.dataset.projId=p.id;
   row.innerHTML='<div class="row"><span class="proj-drag-handle" data-proj-drag="'+p.id+'">⠿</span><div class="model-name"></div></div><div class="row"></div>';
   row.querySelector('.model-name').textContent=p.name;root.appendChild(row);
  }
 };
 w.renderProjectTabs=()=>w.renderProjectSettings();
 w.HTMLElement.prototype.getBoundingClientRect=function(){
  const rows=[...w.document.querySelectorAll('#projectActiveList .proj-row')];
  const top=this.id==='projectActiveList'?200:200+rows.indexOf(this)*100;
  const height=this.id==='projectActiveList'?rows.length*100:100;
  return {top,bottom:top+height,left:20,right:380,width:360,height};
 };
 w.scrollBy=()=>{};
 w.eval(source('group.js'));w.eval(source('project-order.js'));
 return {dom,w,data:()=>clone(data),saves:()=>saves};
}
const record=(id,group='テスト',extra={})=>({id,name:'案件 '+id,group,prompt:'prompt '+id,seconds:5,loraSelections:{a:{strength:0.7}},images:{image0:'image-'+id},...extra});
test('copy offers the current named group and makes unique copies without changing source settings',async()=>{
 const f=fixture([record('a'),record('b','本番')]);const {w}=f;
 for(let n=0;n<2;n++){
  w.document.querySelector('[data-grp-copy="a"]').click();
  const choice=w.document.querySelector('.grp-ov [data-pick="テスト"]');assert.ok(choice);assert.match(choice.textContent,/今のグループ/);
  choice.click();await settle();
 }
 const data=f.data();assert.equal(data.length,4);assert.deepEqual(data[0],record('a'));
 assert.deepEqual(data.slice(2).map(p=>p.name),['案件 a（コピー）','案件 a（コピー2）']);
 assert.equal(new Set(data.map(p=>p.id)).size,4);
 for(const p of data.slice(2)){assert.equal(p.group,'テスト');assert.equal(p.prompt,'prompt a');assert.deepEqual(p.loraSelections,{a:{strength:0.7}});assert.equal(p.images.image0,null);}
 f.dom.window.close();
});
test('copy offers the current unclassified group but move still excludes its source group',async()=>{
 const f=fixture([record('a',''),record('b','本番')],'');const {w}=f;
 w.document.querySelector('[data-grp-copy="a"]').click();const same=w.document.querySelector('.grp-ov [data-pick=""]');assert.ok(same);same.click();await settle();
 assert.equal(f.data().at(-1).group,undefined);
 w.document.querySelector('[data-grp-move="a"]').click();assert.equal(w.document.querySelector('.grp-ov [data-pick=""]'),null);
 f.dom.window.close();
});
test('position jump preserves other groups, filtered-out projects, archives and all project contents',()=>{
 const original=[record('a'),record('x','本番'),record('b'),record('hidden'),record('arc','テスト',{archived:true}),record('c')];
 const f=fixture(original,'テスト',['a','b','c']);const {w}=f;
 w.document.querySelector('[data-b3-order="c"]').click();w.document.querySelector('[data-order-first]').click();
 const data=f.data();assert.deepEqual(data.map(p=>p.id),['c','x','a','hidden','arc','b']);
 for(const p of data)assert.deepEqual(p,original.find(o=>o.id===p.id));
 assert.equal(f.saves(),1);f.dom.window.close();
});
function pointer(w,type,target,y){const event=new w.Event(type,{bubbles:true,cancelable:true});for(const [key,value] of Object.entries({pointerId:1,clientY:y,button:0,isPrimary:true,pointerType:'touch'}))Object.defineProperty(event,key,{value});target.dispatchEvent(event);}
test('one touch drag can cross multiple rows and commits only once when released',()=>{
 const f=fixture([record('a'),record('b'),record('c'),record('d')]);const {w}=f;
 const handle=w.document.querySelector('[data-proj-drag="d"]');pointer(w,'pointerdown',handle,560);pointer(w,'pointermove',handle,215);pointer(w,'pointerup',handle,215);
 assert.deepEqual(f.data().map(p=>p.id),['d','a','b','c']);assert.equal(f.saves(),1);
 assert.equal(w.document.querySelector('.b3-order-ghost'),null);f.dom.window.close();
});
test('cancelled touch drag and invalid position never save or lose projects',async()=>{
 const original=[record('a'),record('b'),record('c')];const f=fixture(original);const {w}=f;
 const handle=w.document.querySelector('[data-proj-drag="c"]');pointer(w,'pointerdown',handle,460);pointer(w,'pointermove',handle,215);await settle();pointer(w,'pointercancel',handle,215);
 assert.deepEqual(f.data(),original);assert.equal(f.saves(),0);
 w.document.querySelector('[data-b3-order="a"]').click();w.document.querySelector('input').value='999';w.document.querySelector('[data-order-apply]').click();
 assert.ok(w.document.querySelector('[data-order-error]').textContent);assert.deepEqual(f.data(),original);assert.equal(f.saves(),0);
 f.dom.window.close();
});
