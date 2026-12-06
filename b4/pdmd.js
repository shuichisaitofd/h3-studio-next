/* H3 Studio b4: PDMD 2-step test switch (I2V only).
   ON: right after the I2V workflow is fetched, the Turbo LoRA node is replaced by the PDMD 2-step LoRA (LoraLoaderModelOnly),
   the Turbo sampler by Euler, and the scheduler steps by 2. The LoRA chain (Eros etc.) and Veda are wired after it, as before.
   OFF: nothing is changed (same as b3). The setting is per browser. Audio shift (6 recommended for 2 steps) is NOT set here. */
(function(){
  var KEY='h3nextPdmdOn';
  var LORA='minimax_h3_pdmd_2step_lora_avg_rank_38_bf16.safetensors';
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
          if(n.class_type==='MiniMaxH3TurboLoRA'){
            wf[k]={class_type:'LoraLoaderModelOnly',inputs:{model:n.inputs.model,lora_name:LORA,strength_model:1.0},_meta:{title:'PDMD 2-step LoRA'}};
          }else if(n.class_type==='MiniMaxH3TurboSampler'){
            wf[k]={class_type:'KSamplerSelect',inputs:{sampler_name:'euler'},_meta:{title:'Euler (PDMD)'}};
          }else if(n.class_type==='BasicScheduler'){
            n.inputs.steps=2;
          }
        });
        return new Response(JSON.stringify(wf),{status:res.status,statusText:res.statusText,headers:res.headers});
      }catch(e){return res;}
    }
    return inner(input,init);
  };
  function paint(){
    var c=document.getElementById('pdmdCard');if(!c)return;
    c.querySelectorAll('[data-pdmd]').forEach(function(b){b.classList.toggle('active',(b.dataset.pdmd==='on')===on());});
    var n=c.querySelector('.small');if(n)n.textContent=on()?'ON：Turbo LoRA を外し、PDMD 2ステップ LoRA で作ります（Euler・2ステップ）。画像から動画のみ。':'OFF：b3 と同じ（Turbo LoRA・4ステップ）。';
  }
  function card(){
    var gen=document.getElementById('gen');var genCard=gen&&gen.closest('.card');
    if(!genCard||document.getElementById('pdmdCard'))return;
    var c=document.createElement('div');c.className='card';c.id='pdmdCard';
    c.innerHTML='<h2>PDMD 2ステップ（テスト）</h2><div class="mode" style="grid-template-columns:1fr 1fr"><button type="button" data-pdmd="on">ON</button><button type="button" data-pdmd="off">OFF</button></div><div class="small" style="margin-top:10px"></div>';
    genCard.parentNode.insertBefore(c,genCard);
    c.querySelectorAll('[data-pdmd]').forEach(function(b){b.addEventListener('click',function(){set(b.dataset.pdmd==='on');});});
    paint();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',card);else card();
  setTimeout(card,1500);
})();
