/* H3 Studio b3: アプリ（H3App）の中で開いたときだけ、Safari 前提の案内文を書き換える。ふつうのブラウザでは何もしない。 */
(function(){
  try{if(!(window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.h3))return;}catch(e){return;}
  const RE=/(進み具合は)?Safariのアドレスバーのダウンロード表示（↓）で確認できます。?/g;
  const TO='完了すると、保存の画面が出ます。';
  function fix(el){
    if(!el||el.nodeType!==1)return;
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode())){if(n.nodeValue&&n.nodeValue.indexOf('Safari')>=0){const v=n.nodeValue.replace(RE,TO);if(v!==n.nodeValue)n.nodeValue=v;}}
  }
  // 一括ダウンロード／パーツ一括ダウンロードを押したら、アプリに知らせて「準備中」の表示を出してもらう（古いアプリでは何も起きない）
  document.addEventListener('click',function(e){
    try{
      const t=e.target&&e.target.closest&&e.target.closest('#downloadAll,#longPartsDl');
      if(t&&window.webkit.messageHandlers.h3dl)window.webkit.messageHandlers.h3dl.postMessage('wait');
    }catch(err){}
  },true);
  function start(){
    new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData'){const n=m.target;if(n.nodeValue&&n.nodeValue.indexOf('Safari')>=0){const v=n.nodeValue.replace(RE,TO);if(v!==n.nodeValue)n.nodeValue=v;}}else{m.addedNodes.forEach(x=>x.nodeType===1?fix(x):(x.nodeType===3&&x.parentNode&&fix(x.parentNode)));if(m.target&&m.target.nodeType===1)fix(m.target);}}})
      .observe(document.body,{childList:true,subtree:true,characterData:true});
    fix(document.body);
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();
