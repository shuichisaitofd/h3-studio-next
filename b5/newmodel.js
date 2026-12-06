/* H3 Studio b5: merged-model test switch (I2V only).
   ON: loads the Sulphur3 / 10Eros Max / Singularity V2 merged model (Turbo already baked in), removes the separate Turbo LoRA,
   uses Euler and 8 steps. LoRA chain (Eros etc.) and Veda stay wired as before.
   OFF: nothing is changed (same as b3). Per browser setting. Video/audio shift (12 / 3 recommended) is NOT set here. */
(function(){
  var KEY='h3nextB5ModelOn';
  var MODEL='Sulphur3_10ErosMax_SingularityV2_TriPRISM_TurboFusion_realism_int8_convrot.safetensors';
  function on(){try{return localStorage.getItem(KEY)!=='0';}catch(e){return true;}}
  function set(v){try{localStorage.setItem(KEY,v?'1':'0');}catch(e){}paint();}
  var inner=window.fetch.bind(window);
  window.fetch=async function(input,init){
    var url=typeof input==='string'?input:(input&&input.url)||'';
    if(on()&&/\/h3-mobile\/api\/workflow\/i2v(?:[?#]|$)/.test(url)){
      var res=await inner(input,init);
      if(!res.ok)return res;
      try{
        var wf=await res.clone().json();
        Object.keys(wf).forEach(function(k){
          var n=wf[k];if(!n||!n.class_type||!n.inputs)return;
          if(n.class_type==='UNETLoader'){n.inputs.unet_name=MODEL;}
          else if(n.class_type==='MiniMaxH3TurboSampler'){wf[k]={class_type:'KSamplerSelect',inputs:{sampler_name:'euler'},_meta:{title:'Euler (b5)'}};}
          else if(n.class_type==='BasicScheduler'){n.inputs.steps=8;}
        });
        Object.keys(wf).forEach(function(k){
          var n=wf[k];if(!n||n.class_type!=='MiniMaxH3TurboLoRA')return;
          var src=n.inputs.model;delete wf[k];
          Object.keys(wf).forEach(function(j){
            var m=wf[j]&&wf[j].inputs&&wf[j].inputs.model;
            if(Array.isArray(m)&&String(m[0])===String(k))wf[j].inputs.model=[String(src[0]),src[1]||0];
          });
        });
        return new Response(JSON.stringify(wf),{status:res.status,statusText:res.statusText,headers:res.headers});
      }catch(e){return res;}
    }
    return inner(input,init);
  };
  function paint(){
    var c=document.getElementById('b5Card');if(!c)return;
    c.querySelectorAll('[data-b5]').forEach(function(b){b.classList.toggle('active',(b.dataset.b5==='on')===on());});
    var n=c.querySelector('.small');if(n)n.textContent=on()?'ON：新マージモデル（Turbo内蔵・Euler・8ステップ）で作ります。Turbo LoRA は使いません。画像から動画のみ。':'OFF：b3 と同じ（従来モデル・Turbo LoRA・4ステップ）。';
  }
  function card(){
    var gen=document.getElementById('gen');var genCard=gen&&gen.closest('.card');
    if(!genCard||document.getElementById('b5Card'))return;
    var c=document.createElement('div');c.className='card';c.id='b5Card';
    c.innerHTML='<h2>新マージモデル（テスト）</h2><div class="mode" style="grid-template-columns:1fr 1fr"><button type="button" data-b5="on">ON</button><button type="button" data-b5="off">OFF</button></div><div class="small" style="margin-top:10px"></div>';
    genCard.parentNode.insertBefore(c,genCard);
    c.querySelectorAll('[data-b5]').forEach(function(b){b.addEventListener('click',function(){set(b.dataset.b5==='on');});});
    paint();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',card);else card();
  setTimeout(card,1500);
})();
