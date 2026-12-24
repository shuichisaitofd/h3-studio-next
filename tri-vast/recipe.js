/* TriPrism test page: per-model sampling recipe (I2V only).
   The Pod's model list (/h3-mobile/api/eros/status) may carry a "recipe" for a model whose Turbo is already baked in.
   When such a model is selected, the 4-step Turbo LoRA flow of the I2V workflow is replaced by the chosen preset
   (steps, optional distill LoRAs), sampler, schedule and shift. Models without a recipe are not touched.
   Must be loaded right after veda-eros.js. */
(function(){
  'use strict';
  var KEY='h3nextRecipe',EROS_KEY='h3eros_state_v1';
  var models={};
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
  function apply(wf,k){
    var m=models[k],r=m.recipe,c=choice(k);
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
      return new Response(JSON.stringify(apply(await res.clone().json(),k)),{status:res.status,statusText:res.statusText,headers:res.headers});
    }
    if(/\/prompt(?:[?#]|$)/.test(url)&&init&&typeof init.body==='string'){
      // Show the steps of this test in the history card ("8 steps").
      try{
        var b=JSON.parse(init.body),n=Object.values(b.prompt||{}).find(function(x){return x&&x.class_type==='BetaSamplingScheduler';});
        if(n&&b.extra_data&&b.extra_data.h3_mobile){b.extra_data.h3_mobile.steps=n.inputs.steps;init=Object.assign({},init,{body:JSON.stringify(b)});}
      }catch(e){}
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
    if(!k){if(c)c.remove();return;}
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
  }
  document.addEventListener('click',function(e){var t=e.target;if(t&&t.closest&&(t.closest('#erosPanel')||t.closest('#erosPill')||t.closest('.nav')))setTimeout(load,300);});
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')load();});
  // The card appears by itself after a machine is connected.
  setInterval(function(){if(!document.hidden&&!selected())load();},15000);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load);else load();
  setTimeout(load,2500);
})();
