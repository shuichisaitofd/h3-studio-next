/* TriPrism test page: LoRA card on 作成 - open / close, take every LoRA off at once, put them back.
   Only the ON/OFF choice of the selected 案件 is changed (through lora-library.js); strengths and order stay.
   The LoRAs that were taken off are remembered per 案件 and mode until もどす is pressed. */
(function(){
  'use strict';
  var KEY='h3nextLoraCard',seen=null;
  function read(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){return {};}}
  function write(p){try{localStorage.setItem(KEY,JSON.stringify(Object.assign(read(),p)));}catch(e){}}
  function ctx(){return state.mode==='ref'?'ref:'+state.refVariant:'i2v';}
  function slot(){return getActiveProjectId()+'|'+ctx();}
  function rows(){return window.h3LoraPresetSnapshot(ctx());}
  function saved(){var s=(read().off||{})[slot()],have=rows();return (Array.isArray(s)?s:[]).filter(function(id){return have.some(function(r){return r.id===id&&!r.enabled;});});}
  function save(ids){var off=read().off||{};if(ids.length)off[slot()]=ids;else delete off[slot()];write({off:off});}
  function choose(ids,on){window.h3ApplyLoraPreset(ctx(),ids.map(function(id){return {id:id,enabled:on};}));}
  function allOff(){
    var on=rows().filter(function(r){return r.enabled;}).map(function(r){return r.id;});
    if(!on.length)return;
    save(saved().concat(on)); // LoRAs taken off earlier and not put back yet are kept
    choose(on,false);paint();
  }
  function back(){var ids=saved();if(!ids.length)return;choose(ids,true);save([]);paint();}
  function build(){
    var card=document.getElementById('h3LoraQuickCard'),list=document.getElementById('h3LoraQuick');
    if(!card||!list||!window.h3LoraPresetSnapshot||!window.h3ApplyLoraPreset)return false;
    var st=document.createElement('style');
    st.textContent='#h3LoraQuickCard.nx-closed>:not(.nx-lora-head):not(.nx-lora-tools){display:none!important}'+
      '#h3LoraQuickCard .nx-lora-head{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0;margin:0;border:0;background:none;box-shadow:none;color:inherit;text-align:left;font:inherit}'+
      '#h3LoraQuickCard .nx-lora-head h2{margin:0;flex:1}#h3LoraQuickCard .nx-lora-head i{font-style:normal;transition:transform .2s}'+
      '#h3LoraQuickCard:not(.nx-closed) .nx-lora-head i{transform:rotate(180deg)}'+
      '#h3LoraQuickCard .nx-lora-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 10px}#h3LoraQuickCard.nx-closed .nx-lora-tools{margin-bottom:0}'+
      '#h3LoraQuickCard .nx-lora-tools button:disabled{opacity:.4}';
    document.head.appendChild(st);
    var head=document.createElement('button');head.type='button';head.className='nx-lora-head';
    head.innerHTML='<h2>LoRA</h2><span class="small" data-n></span><i aria-hidden="true">▾</i>';
    head.onclick=function(){write({closed:!read().closed});paint();};
    var tools=document.createElement('div');tools.className='nx-lora-tools';
    tools.innerHTML='<button type="button" class="secondary" data-off></button><button type="button" class="secondary" data-back></button>';
    tools.querySelector('[data-off]').onclick=allOff;tools.querySelector('[data-back]').onclick=back;
    var h=card.querySelector('.row h2');if(h)h.style.visibility='hidden'; // the title now lives in the tappable head; the row keeps 1列 / 2列
    card.insertBefore(tools,card.firstChild);card.insertBefore(head,tools);
    if(seen)seen.disconnect();
    seen=new MutationObserver(paint);seen.observe(list,{childList:true}); // redrawn on every ON/OFF, 案件 or mode change
    paint();return true;
  }
  function paint(){
    var card=document.getElementById('h3LoraQuickCard');if(!card||!card.querySelector('.nx-lora-head'))return;
    var closed=!!read().closed,on=rows().filter(function(r){return r.enabled;}).length,b=saved().length;
    card.classList.toggle('nx-closed',closed);
    var head=card.querySelector('.nx-lora-head');head.setAttribute('aria-expanded',String(!closed));head.querySelector('[data-n]').textContent=on?on+'本 ON':'すべてOFF';
    var o=card.querySelector('[data-off]'),r=card.querySelector('[data-back]');
    o.textContent='全部外す';o.disabled=!on;r.textContent=b?'もどす（'+b+'本）':'もどす';r.disabled=!b;
  }
  var n=0;(function wait(){if(!build()&&n++<60)setTimeout(wait,250);})();
})();
