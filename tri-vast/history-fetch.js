/* 履歴を軽くする(前半)。download-tab.js より先に読み込む。
   ・履歴は新しい順に必要な件数だけ取る(/history?max_items=N)
   ・生成を送った時刻を残し、あとで待機時間を出せるようにする */
(function(){
  if(window.__h3HistoryFetch)return;
  const H=window.__h3HistoryFetch={limit:20,data:{},prefetched:null};
  const of=window.fetch.bind(window);
  window.fetch=async function(input,opts){
    const url=typeof input==='string'?input:(input&&input.url)||'';
    const method=((opts&&opts.method)||'GET').toUpperCase();
    if(method==='POST'&&/\/prompt$/.test(url.split('?')[0])&&opts&&typeof opts.body==='string'){
      try{const b=JSON.parse(opts.body),h=b.extra_data&&b.extra_data.h3_mobile;
        if(h){h.sentAt=Date.now();opts={...opts,body:JSON.stringify(b)};}}catch(e){}
      return of(input,opts);
    }
    if(method!=='GET'||!/\/history$/.test(url))return of(input,opts);
    const full=url+'?max_items='+H.limit;
    if(H.prefetched&&H.prefetched.url===full){const p=H.prefetched;H.prefetched=null;H.data=p.data;
      return new Response(JSON.stringify(p.data),{status:200,headers:{'Content-Type':'application/json'}});}
    const r=await of(full,opts);
    if(r.ok){try{H.data=await r.clone().json();}catch(e){}}
    return r;
  };
})();
