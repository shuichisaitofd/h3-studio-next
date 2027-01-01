/* 履歴を軽くする(後半)。app.js より後に読み込む。
   ・履歴を開き直しても、増減がなければ一覧を作り直さない
   ・20件ずつ表示(もっと見るで追加、画面の上限は app.js の50件)
   ・各カードに「待機」時間を足す */
(function(){
  const H=window.__h3HistoryFetch;
  if(!H||typeof window.loadHistory!=='function'||window.__h3HistoryFast)return;
  window.__h3HistoryFast=true;
  const original=window.loadHistory;
  const list=document.querySelector('#historyList');
  const page=document.querySelector('.page[data-page="history"]');
  if(!list||!page)return;
  let shown=null,running=null,runningKey='';
  const sig=d=>Object.keys(d||{}).join();
  const key=()=>apiUrl('/history')+'#'+H.limit;
  const more=document.createElement('button');
  more.type='button';more.className='secondary';more.textContent='もっと見る';
  more.style.cssText='width:100%;margin-top:10px;display:none';
  list.insertAdjacentElement('afterend',more);
  more.onclick=()=>{H.limit=Math.min(50,H.limit+20);window.loadHistory();};

  function startedAt(item){
    for(const m of (item&&item.status&&item.status.messages)||[])if(m&&m[0]==='execution_start')return Number(m[1]&&m[1].timestamp);
    return NaN;
  }
  function waits(){
    const byFile={};
    for(const item of Object.values(H.data||{})){
      const sent=Number(item&&item.prompt&&item.prompt[3]&&item.prompt[3].h3_mobile&&item.prompt[3].h3_mobile.sentAt);
      const start=startedAt(item);if(!sent||!start)continue;
      for(const node of Object.values(item.outputs||{}))for(const v of Object.values(node))
        if(Array.isArray(v))for(const f of v)if(f&&f.filename)byFile[(f.subfolder||'')+'/'+f.filename]=Math.max(0,(start-sent)/1000);
    }
    return byFile;
  }
  function decorate(){
    const byFile=waits();
    list.querySelectorAll('.history-card').forEach(card=>{
      const meta=card.querySelector('.meta'),m=card.querySelector('.history-media');
      if(!meta||!m||meta.querySelector('.h3-wait'))return;
      const src=m.getAttribute('src')||m.dataset.h3SuspendedSrc||'';if(!src)return;
      const u=new URL(src,location.href),w=byFile[(u.searchParams.get('subfolder')||'')+'/'+(u.searchParams.get('filename')||'')];
      if(w===undefined)return;
      const s=document.createElement('span');s.className='h3-wait';s.textContent='待機 '+formatDuration(w);
      meta.insertBefore(s,meta.querySelector('.duration-good'));
    });
  }
  async function run(){
    const now=key();
    if(shown&&shown.key===now&&list.querySelector('.history-card')){
      if(!page.classList.contains('active'))return;
      try{
        const url=apiUrl('/history');
        const d=await (await fetch(url,{cache:'no-store'})).json();
        if(sig(d)===shown.sig){decorate();return;}
        H.prefetched={url:url+'?max_items='+H.limit,data:d};
      }catch(e){return;}
    }
    H.data={};
    await original();
    H.prefetched=null;
    shown=list.querySelector('.history-card')?{key:now,sig:sig(H.data)}:null;
    more.style.display=shown&&H.limit<50&&Object.keys(H.data).length>=H.limit?'':'none';
    decorate();
  }
  window.loadHistory=function(){
    const k=key();
    if(running&&runningKey===k)return running;
    runningKey=k;
    const p=run().finally(()=>{if(running===p)running=null;});
    running=p;return p;
  };
  const refresh=document.querySelector('#refreshHistory');
  if(refresh)refresh.onclick=()=>{shown=null;window.loadHistory();};
  /* 起動直後の読み込みは差し替え前に走るので、一度こちらで読み直す */
  window.loadHistory();
})();
