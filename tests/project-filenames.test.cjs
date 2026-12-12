const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(path.join(__dirname,'../b3/project-filenames.js'),'utf8');
function fixture(){
 const dom=new JSDOM('<input id="title" value="昔の動画タイトル"><input id="batchTitle" value="昔のバッチ名"><input id="prompt" value="unchanged prompt"><button id="dup">複製</button>',{url:'https://example.test/b3/',runScripts:'outside-only'});
 const w=dom.window;const records=[{id:'a',name:'案件A',prompt:'keep',images:{image0:'keep-image'}},{id:'b',name:'案件B'}];
 let active='a';w.getProjects=()=>records;w.getActiveProjectId=()=>active;
 w.eval(source);
 return {dom,w,records,select:id=>{active=id;}};
}
test('normal and batch naming use the active project despite old restored titles, and follow rename/switch',()=>{
 const f=fixture();const {w}=f;const title=w.document.getElementById('title'),batch=w.document.getElementById('batchTitle');
 assert.equal(title.value,'案件A');assert.equal(batch.value,'案件A');
 title.value='復元された古いタイトル';batch.value='別のバッチ名';
 assert.equal(title.value,'案件A');assert.equal(batch.value,'案件A');
 const snapshot=title.value;f.select('b');assert.equal(title.value,'案件B');assert.equal(batch.value,'案件B');assert.equal(snapshot,'案件A');
 f.records[1].name='名前変更後の案件';assert.equal(title.value,'名前変更後の案件');assert.equal(batch.value,'名前変更後の案件');
 assert.equal(title.type,'hidden');assert.equal(batch.type,'hidden');assert.equal(w.document.getElementById('prompt').value,'unchanged prompt');
 assert.deepEqual(f.records[0],{id:'a',name:'案件A',prompt:'keep',images:{image0:'keep-image'}});
 f.dom.window.close();
});
test('the existing duplicate button copies the selected project instead of mutating a hidden title',()=>{
 const f=fixture();const {w}=f;const copied=[];w.h3CopyProject=id=>copied.push(id);
 f.select('b');const button=w.document.getElementById('dup');assert.equal(button.textContent,'案件をコピー');button.click();
 assert.deepEqual(copied,['b']);assert.equal(w.document.getElementById('title').value,'案件B');f.dom.window.close();
});
test('the page has no editable generation-title or batch-name field',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../b3/index.html'),'utf8');const dom=new JSDOM(html);const d=dom.window.document;
 assert.equal(d.getElementById('title').type,'hidden');assert.equal(d.getElementById('batchTitle').type,'hidden');
 assert.ok(html.indexOf('/b3/project-filenames.js')>html.indexOf('/b3/group.js'));dom.window.close();
});
