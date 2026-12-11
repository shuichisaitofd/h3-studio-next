/* H3 Studio b3: 送信が途中で切れても二重に生成しない。
   「生成」(POST /prompt) が通信エラーになったとき（別のアプリに移った直後など）、サーバーはすでに受け取って生成を
   始めていることがある。その1回分の seed（押すたびに別の値）でサーバーの待ち行列と履歴を調べ、届いていれば
   エラーにせず「受け付けた」として返す。届いていなければ、これまでどおりエラーにする。
   普段（通信が成功したとき）は何も追加しない。 */
(function(){
  if(window.__h3ResendGuard)return;window.__h3ResendGuard=true;
  const of=window.fetch.bind(window);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  function seedOf(x){try{const h=x&&x[3]&&x[3].h3_mobile;return h&&h.seed!=null?String(h.seed):null;}catch(e){return null;}}
  async function findBySeed(base,seed){
    try{
      const q=await of(base+'/queue',{cache:'no-store'});
      if(q.ok){
        const j=await q.json();
        for(const k of ['queue_running','queue_pending'])for(const it of (j[k]||[]))if(Array.isArray(it)&&seedOf(it)===seed)return it[1];
      }
    }catch(e){}
    try{
      const h=await of(base+'/history?max_items=30',{cache:'no-store'});
      if(h.ok){
        const j=await h.json();
        for(const id of Object.keys(j||{})){const p=j[id]&&j[id].prompt;if(Array.isArray(p)&&seedOf(p)===seed)return id;}
      }
    }catch(e){}
    return null;
  }
  window.fetch=async function(input,opts){
    const url=typeof input==='string'?input:(input&&input.url)||'';
    const isPrompt=((opts&&opts.method)||'GET').toUpperCase()==='POST'&&/\/prompt$/.test(url.split('?')[0])&&opts&&typeof opts.body==='string';
    if(!isPrompt)return of(input,opts);
    let seed=null;
    try{const b=JSON.parse(opts.body);const h=b&&b.extra_data&&b.extra_data.h3_mobile;if(h&&h.seed!=null)seed=String(h.seed);}catch(e){}
    try{return await of(input,opts);}
    catch(err){
      if(seed==null)throw err;
      const base=url.split('?')[0].replace(/\/prompt$/,'');
      for(let i=0;i<4;i++){
        await sleep(i?1500:600);
        const id=await findBySeed(base,seed);
        if(id)return new Response(JSON.stringify({prompt_id:id,number:0,node_errors:{}}),{status:200,headers:{'Content-Type':'application/json'}});
      }
      throw err;
    }
  };
})();
