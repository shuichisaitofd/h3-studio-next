/* b3-specific copy of the group UI (b2 remains unchanged). H3 Studio β2: 案件グループ（テスト / 本番 など）。
   案件の上に1段足すだけ。案件の中身・保存の形は変えない（案件に group 名を1つ足す）。
   - グループ未設定の案件は「未分類」。
   - グループを切り替えると、そのグループの案件だけがプルダウン・管理ページに出る。
   - 管理ページの各案件の「コピー」「移動」で、別グループへ。コピーは設定（プロンプト・LoRA・時間・MP など）を丸ごと、入力画像は含めない。 */
(function(){
  if(window.__h3Grp)return; window.__h3Grp=1;
  var GK='h3next.groups', AK='h3next.activeGroup', NONE='未分類';
  var SLOTS=['image0','ref0','ref1','ref2','ref3'];
  function ls(k){try{return localStorage.getItem(k);}catch(e){return null;}}
  function ss(k,v){try{localStorage.setItem(k,v);}catch(e){}}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function saved(){var a=null;try{a=JSON.parse(ls(GK)||'null');}catch(e){}if(!Array.isArray(a)){a=['テスト','本番'];ss(GK,JSON.stringify(a));}return a;}
  function groups(){var a=saved().slice();getProjects().forEach(function(p){if(p.group&&a.indexOf(p.group)<0)a.push(p.group);});return a;}
  function activeG(){var g=ls(AK)||'';return(g&&groups().indexOf(g)<0)?'':g;}
  function pg(p){return p.group||'';}
  function label(g){return g||NONE;}
  function toast(msg){
    var t=document.createElement('div');
    t.style.cssText='position:fixed;left:12px;right:12px;bottom:84px;z-index:10000;background:#1b2130;color:#fff;border:1px solid #ff6a00;border-radius:10px;padding:10px 12px;font-size:14px;text-align:center';
    t.textContent=msg;document.body.appendChild(t);setTimeout(function(){t.remove();},3200);
  }
  if(!document.getElementById('h3GrpCss')){
    var st=document.createElement('style');st.id='h3GrpCss';
    st.textContent='.grp-chip.active{border-color:#ff6a00!important;color:#ff6a00!important}.grp-ov{position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}.grp-box{background:#14171f;border:1px solid #2a3040;border-radius:14px;padding:14px;width:100%;max-width:360px}.grp-box button{display:block;width:100%;margin-top:8px}';
    document.head.appendChild(st);
  }

  // ---- 既存の関数を包む（置き換えではなく、あとから絞り込むだけ）
  var origVis=window.visibleProjects;
  window.visibleProjects=function(){var g=activeG();return origVis.apply(this,arguments).filter(function(p){return pg(p)===g;});};
  var origNew=window.newProjectRecord;
  window.newProjectRecord=function(){var r=origNew.apply(this,arguments);var g=activeG();if(g)r.group=g;return r;};
  var origRPS=window.renderProjectSettings;
  window.renderProjectSettings=function(){
    origRPS.apply(this,arguments);
    var g=activeG(),byId={};getProjects().forEach(function(p){byId[p.id]=p;});
    var act=document.getElementById('projectActiveList');
    if(act){
      var n=0;
      act.querySelectorAll('.proj-row').forEach(function(r){
        var p=byId[r.dataset.projId];
        if(!p||pg(p)!==g){r.remove();return;}
        n++;
        var line=r.querySelectorAll('.row')[1];
        if(line&&!line.querySelector('[data-grp-copy]')){
          line.insertAdjacentHTML('beforeend','<button class="secondary compact" data-grp-copy="'+esc(p.id)+'">コピー</button><button class="secondary compact" data-grp-move="'+esc(p.id)+'">移動</button>');
        }
      });
      if(!n)act.innerHTML='<div class="small">このグループに表示中の案件はありません。</div>';
    }
    var arc=document.getElementById('projectArchiveList');
    if(arc)arc.querySelectorAll('.model-item').forEach(function(r){
      var b=r.querySelector('[data-proj-restore]');var p=b&&byId[b.dataset.projRestore];
      if(!p||pg(p)!==g)r.remove();
    });
  };
  var origRPT=window.renderProjectTabs;
  window.renderProjectTabs=function(){origRPT.apply(this,arguments);renderGroupUi();};

  function renderGroupUi(){
    var g=activeG(),list=[''].concat(groups());
    var tabs=document.getElementById('tabs'),sel=document.getElementById('grpSelect');
    if(!sel&&tabs){
      sel=document.createElement('select');sel.id='grpSelect';sel.setAttribute('aria-label','グループ切替');
      sel.style.cssText='flex:0 0 auto;max-width:34%';
      tabs.insertBefore(sel,document.getElementById('projectSelect')||tabs.firstChild);
      sel.onchange=function(){setGroup(sel.value);};
    }
    if(sel)sel.innerHTML=list.map(function(x){return '<option value="'+esc(x)+'"'+(x===g?' selected':'')+'>'+esc(label(x))+'</option>';}).join('');
    var card=document.getElementById('addProject');card=card&&card.closest('.card');
    if(card){
      var bar=document.getElementById('grpBar');
      if(!bar){bar=document.createElement('div');bar.id='grpBar';bar.style.cssText='margin-top:10px';card.appendChild(bar);}
      var all=getProjects().filter(function(p){return !p.archived;});
      var chips=list.map(function(x){
        var c=all.filter(function(p){return pg(p)===x;}).length;
        return '<button class="secondary compact grp-chip'+(x===g?' active':'')+'" data-grp-go="'+esc(x)+'">'+esc(label(x))+'（'+c+'）</button>';
      }).join('');
      bar.innerHTML='<div class="small" style="margin-bottom:6px">グループ（いま：<b>'+esc(label(g))+'</b>）。切り替えると、そのグループの案件だけが出ます。上の「追加」は、いまのグループに案件を作ります。</div>'
        +'<div class="row" style="flex-wrap:wrap;gap:6px">'+chips+'<button class="secondary compact" data-grp-add="1">＋グループ</button></div>'
        +(g?'<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px"><button class="secondary compact" data-grp-rename="1">グループ名を変える</button><button class="secondary compact" data-grp-del="1">このグループを消す</button></div>':'');
    }
  }

  async function setGroup(g){
    ss(AK,g);
    var vis=getProjects().filter(function(p){return !p.archived&&pg(p)===g;});
    var aid=getActiveProjectId();
    if(!vis.some(function(p){return p.id===aid;})){
      var t=vis[0];
      if(!t){
        t=window.newProjectRecord('案件');t.archived=false;
        var ps=getProjects();ps.push(t);saveProjects(ps);
      }
      await switchProject(t.id);
    }
    window.renderProjectTabs();
  }

  function addGroup(){
    var n=prompt('新しいグループ名（例：テスト）','');if(n==null)return null;
    n=n.trim();
    if(!n||n===NONE){toast('その名前は使えません');return null;}
    if(groups().indexOf(n)>=0){toast('同じ名前のグループがあります');return null;}
    var a=saved();a.push(n);ss(GK,JSON.stringify(a));return n;
  }
  function choose(title,exclude,cb){
    var list=[''].concat(groups()).filter(function(x){return x!==exclude;});
    var ov=document.createElement('div');ov.className='grp-ov';
    var box='<div class="grp-box"><div style="font-weight:600">'+esc(title)+'</div>'
      +list.map(function(x){return '<button class="secondary" data-pick="'+esc(x)+'">'+esc(label(x)+(exclude===null&&x===activeG()?'（今のグループ）':''))+'</button>';}).join('')
      +'<button class="secondary" data-pick-new="1">＋新しいグループへ</button><button class="secondary" data-pick-cancel="1">やめる</button></div>';
    ov.innerHTML=box;document.body.appendChild(ov);
    ov.addEventListener('click',function(e){
      var b=e.target.closest('button');
      if(!b){if(e.target===ov)ov.remove();return;}
      if(b.hasAttribute('data-pick-cancel')){ov.remove();return;}
      if(b.hasAttribute('data-pick-new')){var n=addGroup();if(n===null)return;ov.remove();cb(n);return;}
      if(b.hasAttribute('data-pick')){var v=b.getAttribute('data-pick');ov.remove();cb(v);}
    });
  }
  function uuid(){return crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();}
  async function moveOrCopy(id,move){
    var p0=getProjects().find(function(x){return x.id===id;});if(!p0)return;
    choose((move?'移動':'コピー')+'先のグループ（'+p0.name+'）',move?pg(p0):null,async function(target){
      try{if(typeof persistActiveProjectFields==='function')persistActiveProjectFields();}catch(e){}
      var ps=getProjects(),p=ps.find(function(x){return x.id===id;});if(!p)return;
      if(move){
        if(target)p.group=target;else delete p.group;
        saveProjects(ps);
        toast('「'+p.name+'」を「'+label(target)+'」へ移動しました');
        await setGroup(activeG());
      }else{
        var c=JSON.parse(JSON.stringify(p));
        c.id=uuid();c.archived=false;c.favorite=false;
        if(target)c.group=target;else delete c.group;
        c.images={};SLOTS.forEach(function(s){c.images[s]=null;});
        var same=ps.some(function(x){return pg(x)===target&&x.name===c.name;});
        if(same){var base=c.name,n=1;do{c.name=base+'（コピー'+(n===1?'':n)+'）';n++;}while(ps.some(function(x){return pg(x)===target&&x.name===c.name;}));}
        ps.push(c);saveProjects(ps);
        toast('「'+p.name+'」を「'+label(target)+'」へコピーしました（入力画像は含みません）');
        window.renderProjectTabs();
      }
    });
  }

  window.h3CopyProject=function(id){return moveOrCopy(id,false);};

  document.addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('[data-grp-go],[data-grp-add],[data-grp-rename],[data-grp-del],[data-grp-copy],[data-grp-move]');
    if(!t)return;
    if(t.hasAttribute('data-grp-go')){setGroup(t.getAttribute('data-grp-go'));return;}
    if(t.hasAttribute('data-grp-add')){var n=addGroup();if(n!==null)setGroup(n);return;}
    if(t.hasAttribute('data-grp-copy')){moveOrCopy(t.getAttribute('data-grp-copy'),false);return;}
    if(t.hasAttribute('data-grp-move')){moveOrCopy(t.getAttribute('data-grp-move'),true);return;}
    var g=activeG();if(!g)return;
    if(t.hasAttribute('data-grp-rename')){
      var nn=prompt('新しいグループ名',g);if(nn==null)return;nn=nn.trim();
      if(!nn||nn===NONE||(nn!==g&&groups().indexOf(nn)>=0)){toast('その名前は使えません');return;}
      if(nn===g)return;
      var a=saved().map(function(x){return x===g?nn:x;});
      var ps=getProjects();ps.forEach(function(p){if(p.group===g)p.group=nn;});
      ss(GK,JSON.stringify(a));saveProjects(ps);ss(AK,nn);window.renderProjectTabs();return;
    }
    if(t.hasAttribute('data-grp-del')){
      if(getProjects().some(function(p){return pg(p)===g;})){toast('案件が残っています。先に別のグループへ移すか、削除してください');return;}
      if(!confirm('グループ「'+g+'」を消しますか？（案件は入っていません）'))return;
      ss(GK,JSON.stringify(saved().filter(function(x){return x!==g;})));
      setGroup('');
    }
  });

  // 案件が切り替わったら、グループも案件に合わせる（アーカイブ・削除などの経路でも食い違わない）
  window.addEventListener('h3:project-changed',function(e){
    var id=e.detail&&e.detail.projectId;
    var p=getProjects().find(function(x){return x.id===id;});
    if(p&&pg(p)!==activeG()){ss(AK,pg(p));setTimeout(function(){window.renderProjectTabs();},0);}
  });

  (function init(){
    var aid=getActiveProjectId();
    var p=getProjects().find(function(x){return x.id===aid;});
    if(p&&pg(p)!==activeG())ss(AK,pg(p));
    window.renderProjectTabs();
  })();
})();
