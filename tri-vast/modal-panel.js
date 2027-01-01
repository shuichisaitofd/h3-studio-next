/* Modal の GPU を、このページから起動・停止・接続する(TriPrism テスト版を公開したアカウントだけ)。 */
(function(){
  if(window.__h3ModalPanel)return;window.__h3ModalPanel=true;
  const ACCOUNTS=['saitopod25','shu-saito25','shuichisaitofd','flexstartgap1'];
  const base=a=>'https://'+a+'--h3-modal-tri-web.us-east.modal.run';
  const L={stopped:'停止中',starting:'起動中',ready:'動いています',crashed:'エラーで停止'};
  const page=document.querySelector('.page[data-page="create"]');if(!page)return;
  const card=document.createElement('details');card.className='card';card.id='h3ModalCard';
  card.innerHTML='<summary style="min-height:32px;font-weight:700;cursor:pointer">Modal の GPU（起動・停止）</summary><select data-k="acc">'+ACCOUNTS.map(a=>'<option>'+a+'</option>').join('')+'</select>'+
    '<div class="small" data-k="st" role="status" style="margin:10px 0">「状態を確認」を押してください</div>'+
    '<div class="actions"><button type="button" class="primary" data-k="start">GPUを起動</button><button type="button" class="secondary" data-k="check">状態を確認</button></div>'+
    '<div class="actions" style="margin-top:8px"><button type="button" class="secondary" data-k="ext">停止を延ばす</button><button type="button" class="secondary" data-k="stop">GPUを停止</button></div>'+
    '<div class="small" style="margin-top:8px">起動中は1時間 約$2.3。使わないと20分で自動停止し、動画は消えます。</div>';
  /* LoRA 欄は作成ページの先頭に入るので、このカードはページの外(すぐ上)に置き、作成タブのときだけ出す */
  page.parentNode.insertBefore(card,page);
  const show=()=>{card.style.display=page.classList.contains('active')?'':'none';};
  new MutationObserver(show).observe(page,{attributes:true,attributeFilter:['class']});show();
  const q=k=>card.querySelector('[data-k="'+k+'"]');
  const acc=q('acc'),st=q('st');
  try{const s=localStorage.getItem('h3ModalAccount');if(ACCOUNTS.includes(s))acc.value=s;}catch(e){}
  let timer=null,waiting=null;
  function connect(a){
    const url=base(a),pods=getPods();let p=pods.find(x=>x.baseUrl===url);
    if(!p){p={id:'modal-'+a,name:'Modal '+a,baseUrl:url};pods.push(p);savePods(pods);}
    const active=getActivePod();
    if(!active||active.id!==p.id){setActivePod(p.id);renderPods();reconnectPod();}
  }
  async function check(){
    clearTimeout(timer);const a=acc.value;
    try{
      const [s,u]=await Promise.all([fetch(base(a)+'/h3modal/status',{cache:'no-store'}).then(r=>r.json()),
        fetch(base(a)+'/h3modal/usage',{cache:'no-store'}).then(r=>r.json()).catch(()=>null)]);
      if(a!==acc.value)return;
      let t=L[s.status]||s.status;
      if(s.status==='starting')t+='（'+Math.max(0,Math.round(Date.now()/1000-s.since))+'秒）';
      if(s.status==='ready')t+='・自動停止まで約'+Math.ceil((s.idle_left||0)/60)+'分';
      if(u&&u.left!=null)t+='／無料分の残り $'+u.left.toFixed(2);
      if(s.error)t+='／エラー: '+s.error;
      st.textContent=t;
      if(s.status==='ready'){connect(a);waiting=null;}
      else if(s.status==='starting'&&!document.hidden)timer=setTimeout(check,5000);
      else waiting=null;
    }catch(e){st.textContent='状態を取得できませんでした';if(waiting===a&&!document.hidden)timer=setTimeout(check,5000);}
  }
  async function post(path){try{await fetch(base(acc.value)+'/h3modal/'+path,{method:'POST'});}catch(e){st.textContent='送れませんでした';return;}await check();}
  q('start').onclick=()=>{waiting=acc.value;st.textContent='起動しています…';post('start');};
  q('check').onclick=()=>check();
  q('ext').onclick=()=>post('extend');
  q('stop').onclick=()=>{if(confirm('GPUを止めますか？（動画は消えます）'))post('stop');};
  acc.onchange=()=>{clearTimeout(timer);waiting=null;try{localStorage.setItem('h3ModalAccount',acc.value);}catch(e){}st.textContent='「状態を確認」を押してください';};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else if(waiting)check();});
})();
