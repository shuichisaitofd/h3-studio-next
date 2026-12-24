/* TriPrism test page: per-model sampling recipe (I2V only).
   The Pod's model list (/h3-mobile/api/eros/status) may carry a "recipe" for a model whose Turbo is already baked in.
   When such a model is selected, the 4-step Turbo LoRA flow of the I2V workflow is replaced by the chosen preset
   (steps, optional distill LoRAs), sampler, schedule and shift. Models without a recipe are not touched.
   Must be loaded right after veda-eros.js. */
(function(){
  'use strict';
  var KEY='h3nextRecipe',EROS_KEY='h3eros_state_v1';
  var models={};
  var forced=null; // comparison run: the settings and the seed of the one job being submitted
  var inner=window.fetch.bind(window);
  function api(p){return typeof window.apiUrl==='function'?window.apiUrl(p):p;}
  function read(k){try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch(e){return {};}}
  function selected(){var k=read(EROS_KEY).model||'';return models[k]&&models[k].recipe?k:'';}
  function choice(k){
    var r=models[k].recipe,s=read(KEY)[k]||{};
    var preset=r.presets.find(function(p){return p.id===s.preset;})||r.presets.find(function(p){return p.id===r.default;});
    return {preset:preset,sampler:r.samplers.indexOf(s.sampler)>=0?s.sampler:r.samplers[0],strengths:s.strengths||{}};
  }
  function strength(c,l){var v=c.strengths[l.key];return typeof v==='number'&&isFinite(v)?v:l.strength;}
  function set(k,patch){var a=read(KEY);a[k]=Object.assign({},a[k],patch);try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){}paint();}
  async function load(){
    try{var r=await inner(api('/h3-mobile/api/eros/status'),{cache:'no-store'});if(r.ok){var j=await r.json();if(j&&j.models)models=j.models;}}catch(e){}
    paint();
  }
  function byType(wf,t){return Object.keys(wf).filter(function(k){return wf[k]&&wf[k].class_type===t;});}
  function apply(wf,k,c){
    var m=models[k],r=m.recipe;c=c||choice(k);
    var unet=byType(wf,'UNETLoader'),turbo=byType(wf,'MiniMaxH3TurboLoRA'),smp=byType(wf,'MiniMaxH3TurboSampler'),sch=byType(wf,'BasicScheduler');
    if(unet.length!==1||turbo.length!==1||smp.length!==1||sch.length!==1)throw new Error('TriPrism 用の設定をワークフローに入れられませんでした。');
    wf[unet[0]].inputs.unet_name=m.filename;
    var model=wf[turbo[0]].inputs.model;
    (c.preset.loras||[]).forEach(function(l){
      var id='recipe_lora_'+l.key;
      wf[id]={class_type:'LoraLoaderModelOnly',inputs:{model:model,lora_name:l.filename,strength_model:strength(c,l)},_meta:{title:l.label+' ('+k+')'}};
      model=[id,0];
    });
    // The Turbo LoRA node keeps its id and becomes the shift node, so everything wired to it stays wired.
    wf[turbo[0]]={class_type:'MiniMaxH3SigmaShift',inputs:{model:model,shift_video:r.shift_video,shift_audio:r.shift_audio},_meta:{title:'Shift ('+k+')'}};
    wf[smp[0]]={class_type:'KSamplerSelect',inputs:{sampler_name:c.sampler},_meta:{title:'Sampler ('+k+')'}};
    wf[sch[0]]={class_type:'BetaSamplingScheduler',inputs:{model:wf[sch[0]].inputs.model,steps:c.preset.steps,alpha:r.beta_schedule.alpha,beta:r.beta_schedule.beta},_meta:{title:'Schedule ('+k+')'}};
    return wf;
  }
  // File name tag, read from the workflow that is really sent: 4Euler, 8Euler, 4LoRA-LCM, 4Euler-Veda70, 4LoRA-LCM-DMAD0.5 ...
  // DMAD / PDMD strengths are added only when they differ from the recipe's own values.
  function fileTag(g){
    var one=function(t){return Object.values(g).find(function(v){return v&&v.class_type===t;});};
    var sch=one('BetaSamplingScheduler'),smp=one('KSamplerSelect'),veda=one('VedaSparseAttention'),k=selected();
    if(!sch||!smp||!k)return '';
    var name={euler:'Euler',lcm:'LCM'}[smp.inputs.sampler_name]||smp.inputs.sampler_name,extra='',lora=false;
    models[k].recipe.presets.forEach(function(p){(p.loras||[]).forEach(function(l){
      var n=g['recipe_lora_'+l.key];if(!n)return;lora=true;
      if(n.inputs.strength_model!==l.strength&&extra.indexOf(l.label)<0)extra+='-'+l.label+n.inputs.strength_model;
    });});
    return sch.inputs.steps+(lora?'LoRA-':'')+name+extra+(veda?'-Veda'+parseInt(veda.inputs.generated_sparsity,10):'');
  }
  window.fetch=async function(input,init){
    var url=typeof input==='string'?input:(input&&input.url)||'';
    if(/\/h3-mobile\/api\/workflow\/i2v(?:[?#]|$)/.test(url)){
      await load();
      var k=selected();
      if(k&&models[k].status!=='installed'){
        var m=models[k],pct=m.total?Math.floor(m.downloaded/m.total*100):0;
        throw new Error(m.status==='error'?'TriPrism のダウンロードに失敗しました: '+(m.error||''):'TriPrism をまだダウンロード中です（'+pct+'%）。終わってからもう一度押してください。');
      }
      var res=await inner(input,init);
      if(!res.ok||!k)return res;
      var wf=await res.clone().json();
      if(forced){
        apply(wf,k,{preset:forced.preset,sampler:forced.sampler,strengths:choice(k).strengths});
        window.h3VedaApply(wf,{on:!!forced.veda,pct:forced.veda||90,ref:0,steps:'0',layers:''});
      }else apply(wf,k);
      return new Response(JSON.stringify(wf),{status:res.status,statusText:res.statusText,headers:res.headers});
    }
    var isLong=/\/h3-mobile\/api\/long\/run(?:[?#]|$)/.test(url);
    if((/\/prompt(?:[?#]|$)/.test(url)||(forced&&isLong))&&init&&typeof init.body==='string'){
      var b=null,x=null;
      try{b=JSON.parse(init.body);x=b.extra_data&&b.extra_data.h3_mobile;}catch(e){}
      var n=b&&Object.values(b.prompt||{}).find(function(v){return v&&v.class_type==='BetaSamplingScheduler';});
      if(n&&x)x.steps=n.inputs.steps; // shown in the history card ("8 steps")
      if(n&&b.prompt['92']){var tag=fileTag(b.prompt);if(tag)b.prompt['92'].inputs.filename_prefix+='_'+tag+(forced&&forced.round?'-'+forced.round+'回目':'');}
      if(forced){
        if(!n||!x||!b.prompt['105:15']||!b.prompt['92'])throw new Error('比較テストの設定を入れられませんでした。');
        b.prompt['105:15'].inputs.noise_seed=forced.seed;
        x.title=(x.title||'無題')+'【'+forced.label+'】';x.compare={id:forced.id,seed:forced.seed};
        if(isLong){url=url.replace(/\/h3-mobile\/api\/long\/run.*$/,'/prompt');input=url;b={prompt:b.prompt,extra_data:b.extra_data};} // always one clip
      }
      if(b)init=Object.assign({},init,{body:JSON.stringify(b)});
    }
    return inner(input,init);
  };

  function seg(items,active,onpick){
    var d=document.createElement('div');d.className='mode';d.style.gridTemplateColumns='repeat('+items.length+',1fr)';
    items.forEach(function(i){var b=document.createElement('button');b.type='button';b.dataset.v=i[0];b.textContent=i[1];b.classList.toggle('active',i[0]===active);b.onclick=function(){onpick(i[0]);};d.appendChild(b);});
    return d;
  }
  function label(t){var d=document.createElement('label');d.textContent=t;d.style.marginTop='12px';return d;}
  function paint(){
    var gen=document.getElementById('gen'),genCard=gen&&gen.closest('.card'),c=document.getElementById('recipeCard'),k=selected();
    if(!k){if(c)c.remove();paintCompare();return;}
    if(c&&c.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return; // do not wipe a number being typed
    if(!c){if(!genCard)return;c=document.createElement('div');c.className='card';c.id='recipeCard';genCard.parentNode.insertBefore(c,genCard);}
    var r=models[k].recipe,now=choice(k);
    c.innerHTML='<h2>TriPrism の設定</h2>';
    c.appendChild(label('ステップ数'));
    c.appendChild(seg(r.presets.map(function(p){return [p.id,p.label];}),now.preset.id,function(v){set(k,{preset:v});}));
    (now.preset.loras||[]).forEach(function(l){
      c.appendChild(label(l.label+' の強さ'));
      var i=document.createElement('input');i.type='number';i.min='0';i.max='1.5';i.step='0.01';i.inputMode='decimal';i.dataset.lora=l.key;i.value=strength(now,l);
      i.onchange=function(){var v=parseFloat(i.value);var s=Object.assign({},choice(k).strengths);if(isFinite(v))s[l.key]=Math.min(1.5,Math.max(0,v));else delete s[l.key];i.blur();set(k,{strengths:s});};
      c.appendChild(i);
    });
    c.appendChild(label('Sampler'));
    c.appendChild(seg(r.samplers.map(function(s){return [s,s==='lcm'?'LCM':'Euler'];}),now.sampler,function(v){set(k,{sampler:v});}));
    var n=document.createElement('div');n.className='small';n.style.marginTop='10px';
    n.textContent='Beta57・Shift '+r.shift_video+'/'+r.shift_audio+'・Turbo LoRA なし（内蔵）。画像から動画のみ。';
    c.appendChild(n);
    paintCompare();
  }
  // ---- Comparison: queue the ticked settings one after another with the same image, prompt, LoRA, length and seed ----
  // To add a setting to compare, add a line here. preset = id of a recipe preset, veda = sparsity % (0 = OFF).
  var COMPARE=[
    {id:'e4',label:'4 Euler',preset:'4',sampler:'euler',veda:0,on:true},
    {id:'l4',label:'4＋LoRA LCM',preset:'4lora',sampler:'lcm',veda:0,on:true},
    {id:'e4v',label:'4 Euler Veda70%',preset:'4',sampler:'euler',veda:70,on:true},
    {id:'l4v',label:'4＋LoRA LCM Veda70%',preset:'4lora',sampler:'lcm',veda:70,on:true},
    {id:'e8',label:'8 Euler',preset:'8',sampler:'euler',veda:0,on:false}
  ];
  var busy=false,note='';
  function cmp(){
    var s=read(KEY)._compare||{};
    return {ids:Array.isArray(s.ids)?s.ids:COMPARE.filter(function(c){return c.on;}).map(function(c){return c.id;}),rounds:[1,2,3].indexOf(s.rounds)>=0?s.rounds:1};
  }
  function setCmp(p){var a=read(KEY);a._compare=Object.assign(cmp(),p);try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){}paintCompare();}
  function paintCompare(){
    var c=document.getElementById('compareCard'),k=selected(),rc=document.getElementById('recipeCard');
    if(!k||!rc){if(c)c.remove();return;}
    if(!c){c=document.createElement('div');c.className='card';c.id='compareCard';rc.parentNode.insertBefore(c,rc.nextSibling);}
    var now=cmp(),items=COMPARE.filter(function(i){return now.ids.indexOf(i.id)>=0;}),total=items.length*now.rounds;
    c.innerHTML='<h2>比較テスト</h2>';
    COMPARE.forEach(function(i){
      var l=document.createElement('label');l.style.cssText='display:flex;align-items:center;gap:12px;min-height:44px;margin:0;font-size:15px;cursor:pointer';
      var b=document.createElement('input');b.type='checkbox';b.dataset.cmp=i.id;b.checked=now.ids.indexOf(i.id)>=0;b.disabled=busy;b.style.cssText='width:22px;height:22px;flex:none;margin:0';
      b.onchange=function(){var ids=cmp().ids.filter(function(x){return x!==i.id;});if(b.checked)ids.push(i.id);setCmp({ids:ids});};
      l.appendChild(b);l.appendChild(document.createTextNode(i.label));c.appendChild(l);
    });
    c.appendChild(label('くり返し（回ごとにシードを変える）'));
    c.appendChild(seg([['1','1回'],['2','2回'],['3','3回']],String(now.rounds),function(v){if(!busy)setCmp({rounds:Number(v)});}));
    var g=document.createElement('button');g.type='button';g.id='compareRun';g.className='primary';g.style.cssText='width:100%;margin-top:14px';
    g.disabled=busy||!total;g.textContent=busy?'送信中…':'比較を生成（'+total+'本）';g.onclick=run;c.appendChild(g);
    var n=document.createElement('div');n.className='small';n.style.marginTop='10px';
    n.textContent=note||'画像・プロンプト・LoRA・秒数・解像度は上の設定を全部に使います。同じ回の中ではシードも同じです。Veda は参照0%・最初の1ステップは全計算。長尺は使いません。';
    c.appendChild(n);
  }
  async function run(){
    if(busy)return;
    var k=selected(),now=cmp(),items=COMPARE.filter(function(i){return now.ids.indexOf(i.id)>=0;}),r=k&&models[k].recipe,sent=0,total=items.length*now.rounds,appSeed=window.randomSeed;
    var gen=document.getElementById('gen');
    try{
      if(state.mode!=='i2v')throw new Error('「画像から動画」に切り替えてください。');
      busy=true;note='';if(gen)gen.disabled=true;paintCompare();
      for(var n=0;n<now.rounds;n++){
        var seed=appSeed();
        for(var j=0;j<items.length;j++){
          var i=items[j],name=i.label+(now.rounds>1?'・'+(n+1)+'回目':'');
          forced={id:i.id,label:name,round:now.rounds>1?n+1:0,preset:r.presets.find(function(p){return p.id===i.preset;}),sampler:i.sampler,veda:i.veda,seed:seed};
          // The seed text also carries the setting: history shows it, and resend-guard.js needs it to differ for every submission.
          window.randomSeed=function(){return seed+'（'+name+'）';};
          var q=await buildAndQueue(),job=state.jobs.get(q.prompt_id);sent++;
          if(job){job.title+='【'+name+'】';var t=job.card&&job.card.querySelector('b');if(t)t.textContent=job.title;}
        }
      }
      note=total+'本を順番待ちに入れました。履歴の名前に設定が付きます。';
    }catch(e){
      note=(sent?sent+'本は送信済み。残りは止めました: ':'始められませんでした: ')+(e&&e.message||e);
      var d=document.createElement('div');d.className='notice danger';d.textContent='比較テスト: '+note;var qu=document.getElementById('queue');if(qu)qu.prepend(d);
    }
    forced=null;window.randomSeed=appSeed;busy=false;if(gen)gen.disabled=false;paintCompare();
  }

  document.addEventListener('click',function(e){var t=e.target;if(t&&t.closest&&(t.closest('#erosPanel')||t.closest('#erosPill')||t.closest('.nav')))setTimeout(load,300);});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')load();});
  // The card appears by itself after a machine is connected.
  setInterval(function(){if(!document.hidden&&!selected())load();},15000);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
  setTimeout(load,2500);
})();
