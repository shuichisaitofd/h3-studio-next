/* H3 Studio β: one-tap RunPod start / delete.
   Uses its own RunPod API key (saved without a Pod), or else the key saved for the balance display.
   The phone cannot call the RunPod API directly (CORS), so requests go through the H3 Modal page server,
   which passes them on and keeps nothing. */
(function () {
  // Two Modal accounts: if the first one is out of credits or down, the second one passes the requests on.
  var RELAYS = ['https://shu-saito25--h3-modal-web.us-east.modal.run/h3modal/runpod',
                'https://shuichisaitofd--h3-modal-web.us-east.modal.run/h3modal/runpod',
                'https://saitopod25--h3-modal-web.us-east.modal.run/h3modal/runpod'];
  var RELAY = RELAYS[0];
  function rpost(path, body, base) {
    var list = base ? [base] : RELAYS.slice();
    function go(i) {
      return fetch(list[i] + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store' })
        .then(function (r) { if (r.status >= 500 || r.status === 402 || r.status === 429) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { d._base = list[i]; return d; })
        .catch(function (e) { var safe = path !== '/watch' || /HTTP (402|429)/.test(String(e && e.message)); if (safe && i + 1 < list.length) return go(i + 1); throw e; });
    }
    return go(0);
  }
  var IMAGE = 'ghcr.io/shuichisaitofd/runpod-h3-mobile:h3-b3-fast-start-8b5c47733bd9dda06df65124306b5e5e70e3e58a';
  var GPUS = [['both', 'どちらでも（先に空いた方）'], ['NVIDIA RTX A6000', 'A6000（$0.59/時・ふつう）'], ['NVIDIA L40S', 'L40S（$1.12/時・速い）']];
  window.H3_RELAYS = RELAYS; window.H3_IMAGE = IMAGE; // shared with vast.js
  var PENDING_KEY = 'h3nextRunpodPending';
  var GPU_KEY = 'h3nextRunpodGpu';

  function q(s) { return document.querySelector(s); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var OWN_KEY = 'h3nextRunpodKey';
  function apiKey() {
    try { var own = localStorage.getItem(OWN_KEY); if (own) return own; } catch (e) {}
    var list = load('h3RunPodBillingAccountsV1', []);
    if (!Array.isArray(list) || !list.length) return '';
    var id = localStorage.getItem('h3RunPodBillingActiveAccountV1');
    var a = list.filter(function (x) { return x && x.id === id; })[0] || list[0];
    return (a && a.key) || '';
  }
  function relay(path, body) {
    body.key = apiKey();
    if (!body.key) return Promise.reject(new Error('API キーがありません（このカードの「API キー」に RunPod の API キーを入れて「保存」を押してください）'));
    return rpost(path, body)
      .then(function (d) { if (!d.ok) throw new Error(d.error || '失敗しました'); return d; });
  }
  function podUrl(id) { return 'https://' + id + '-8188.proxy.runpod.net'; }
  function gpuLabel(g) { var m = GPUS.filter(function (x) { return x[0] === g; })[0]; return m ? m[1].split('（')[0] : g; }

  var card, msgEl, listEl, btn, sel, timer = null;
  function msg(t) { if (msgEl) msgEl.textContent = t; }

  function tellPod(url) {
    // give the Pod the ntfy topic once, so it can say "ready" when the model and LoRAs are all in
    var topic = '';
    try { topic = localStorage.getItem(NTFY_KEY) || ''; } catch (e) {}
    if (!topic) return;
    var n = 0;
    (function go() {
      fetch(url + '/h3-mobile/api/notify', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ topic: topic }), cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d || !d.ok) throw new Error('x'); })
        .catch(function () { if (++n < 40) setTimeout(go, 8000); });
    })();
  }
  function ntfyTopic() {
    var t = '';
    try { t = localStorage.getItem(NTFY_KEY) || ''; } catch (e) {}
    return t.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  }
  function ntfyState() {
    var t = ntfyTopic(), el = q('#nxRpNtfyState');
    if (el) el.textContent = t ? '通知先: 設定済み（' + t.slice(0, 4) + '…）。確保と準備完了を通知します。' : '通知先: 未設定（通知は来ません）';
    // the iPhone app keeps a copy to pass it at Modal start (does nothing in Safari)
    try { window.webkit.messageHandlers.h3ntfy.postMessage(t); } catch (e) {}
  }
  function ntfyTest() {
    var t = ntfyTopic();
    if (!t) { msg('先に「通知（ntfy）」にトピック名を入れてください。'); return; }
    msg('テスト通知を送っています…');
    // ntfy.sh refuses publishes from web pages, so the Modal relay sends it (same path as the "確保しました" notice)
    rpost('/ntfy-test', { ntfy: t })
      .then(function (d) { msg(d && d.ok ? 'テスト通知を送りました。ntfy アプリに届いたか確認してください。' : 'テスト通知を送れませんでした: ' + ((d && d.error) || '不明')); })
      .catch(function (e) { msg('テスト通知を送れませんでした: ' + (e.message || e)); });
  }
  function registerPod(p) {
    if (typeof getPods !== 'function' || typeof savePods !== 'function') return;
    var pods = getPods();
    var url = podUrl(p.id);
    var have = pods.filter(function (x) { return x.baseUrl === url; })[0];
    if (!have) {
      have = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(), name: (p.name || ('RunPod ' + (p.gpu ? gpuLabel(p.gpu) : ''))) + ' ' + p.id, baseUrl: url, runpodId: p.id };
      pods.push(have);
      savePods(pods);
    }
    tellPod(url);
    if (typeof setActivePod === 'function') setActivePod(have.id);
    if (typeof renderPods === 'function') renderPods();
    if (typeof reconnectPod === 'function') reconnectPod();
  }
  function unregisterPod(id) {
    if (typeof getPods !== 'function') return;
    var url = podUrl(id);
    var pods = getPods();
    var left = pods.filter(function (x) { return x.baseUrl !== url; });
    if (left.length === pods.length) return;
    savePods(left);
    var active = typeof getActivePod === 'function' ? getActivePod() : null;
    if (!active && typeof setActivePod === 'function') setActivePod(left.length ? left[0].id : null);
    if (typeof renderPods === 'function') renderPods();
    if (typeof reconnectPod === 'function') reconnectPod();
  }

  function cleanStale(list) {
    if (typeof getPods !== 'function' || typeof savePods !== 'function') return;
    var alive = {};
    list.forEach(function (p) { alive[p.id] = true; });
    var pend = load(PENDING_KEY, null);
    var pods = getPods();
    var left = pods.filter(function (x) {
      var m = /^https:\/\/([a-z0-9]+)-8188\.proxy\.runpod\.net/.exec(x.baseUrl || '');
      var rid = x.runpodId || (m && m[1]);
      return !rid || alive[rid] || (pend && pend.id === rid);
    });
    if (left.length === pods.length) return;
    savePods(left);
    var act = typeof getActivePod === 'function' ? getActivePod() : null;
    if (!act && typeof setActivePod === 'function') setActivePod(left.length ? left[0].id : null);
    if (typeof renderPods === 'function') renderPods();
    if (typeof reconnectPod === 'function') reconnectPod();
  }

  function poll() {
    var p = load(PENDING_KEY, null);
    if (!p) { timer = null; return; }
    var mins = Math.floor((Date.now() - p.started) / 60000);
    fetch(podUrl(p.id) + '/system_stats', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('not ready'); return r.json(); })
      .then(function () {
        save(PENDING_KEY, null);
        registerPod(p);
        msg('起動しました（' + mins + '分）。Pod に登録して切り替えました。モデルの準備が終わるまで、もう少し待つことがあります。');
        refreshList();
        timer = null;
      })
      .catch(function () {
        if (Date.now() - p.started > 30 * 60000) {
          save(PENDING_KEY, null);
          msg('30分たっても起動しませんでした。下の一覧から削除して、もう一度試してください。');
          timer = null;
          return;
        }
        msg('起動中…（' + mins + '分たちました。ふつう5〜10分かかります。この画面を閉じても大丈夫です）');
        timer = setTimeout(poll, 15000);
      });
  }

  // The watch runs on the Modal server (5 minutes, every 10 s), so this page can be closed.
  // The watch id is kept in this browser; when the page opens again it picks up the result.
  var WATCH_KEY = 'h3nextRunpodWatch', NTFY_KEY = 'h3nextNtfyTopic';
  var wtimer = null;
  function setBtn() { btn.textContent = load(WATCH_KEY, null) ? 'やめる' : '起動'; }
  function watchPoll() {
    wtimer = null;
    var w = load(WATCH_KEY, null);
    setBtn();
    if (!w) return;
    rpost('/watch-status', { watch: w.id }, w.base || RELAY)
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || 'status');
        if (d.status === 'ok') {
          save(WATCH_KEY, null); setBtn();
          if (!load(PENDING_KEY, null)) save(PENDING_KEY, { id: d.id, gpu: d.gpu, started: (d.at || Date.now() / 1000) * 1000 });
          msg(gpuLabel(d.gpu) + ' を確保しました（' + d.id + '）。起動を待っています…');
          refreshList();
          if (!timer) poll();
          return;
        }
        if (d.status === 'timeout') { save(WATCH_KEY, null); setBtn(); msg('5分間、空きがありませんでした。もう一度「起動」を押すと、また5分見張ります。'); return; }
        if (d.status === 'stopped') { save(WATCH_KEY, null); setBtn(); msg('見張りをやめました。'); return; }
        if (d.status === 'error') { save(WATCH_KEY, null); setBtn(); msg('起動できませんでした: ' + (d.error || '')); return; }
        var left = Math.max(0, Math.ceil(300 - (Date.now() / 1000 - d.started)));
        msg('空き待ち…（' + (d.gpus || []).map(gpuLabel).join(' / ') + '、' + (d.tries || 0) + '回目、残り約' + Math.floor(left / 60) + '分' + (left % 60) + '秒）。この画面は閉じても大丈夫です。');
        wtimer = setTimeout(watchPoll, 10000);
      })
      .catch(function (e) {
        if (Date.now() - w.at > 8 * 60000) { save(WATCH_KEY, null); setBtn(); msg('見張りの結果がわかりませんでした。下の一覧を確認してください。'); refreshList(); return; }
        wtimer = setTimeout(watchPoll, 10000);
      });
  }
  function start() {
    var w = load(WATCH_KEY, null);
    if (w) {
      rpost('/watch-stop', { watch: w.id }, w.base || RELAY).catch(function () {});
      msg('見張りを止めています…');
      if (!wtimer) watchPoll();
      return;
    }
    if (load(PENDING_KEY, null)) { msg('いま起動中の Pod があります。終わるまで待ってください。'); return; }
    var choice = sel.value;
    save(GPU_KEY, choice);
    var order = choice === 'both' ? ['NVIDIA RTX A6000', 'NVIDIA L40S'] : [choice];
    btn.disabled = true;
    msg('見張りを始めています…');
    var topic = '';
    try { topic = localStorage.getItem(NTFY_KEY) || ''; } catch (e) {}
    relay('/watch', { gpus: order, image: IMAGE, ntfy: topic })
      .then(function (d) {
        save(WATCH_KEY, { id: d.watch, at: Date.now(), base: d._base });
        setBtn();
        msg('見張りを始めました。この画面は閉じても大丈夫です。');
        if (!wtimer) wtimer = setTimeout(watchPoll, 3000);
      })
      .catch(function (e) { msg('始められませんでした: ' + (e.message || e)); })
      .then(function () { btn.disabled = false; });
  }

  function del(p) {
    if (!confirm('Pod「' + (p.name || p.id) + '」を削除（Terminate）します。中の動画も消えます。よろしいですか？')) return;
    msg('削除しています…');
    relay('/delete', { id: p.id })
      .then(function () {
        var pend = load(PENDING_KEY, null);
        if (pend && pend.id === p.id) save(PENDING_KEY, null);
        unregisterPod(p.id);
        msg('削除しました。お金はもうかかりません。');
        refreshList();
      })
      .catch(function (e) { msg('削除できませんでした: ' + (e.message || e)); });
  }

  function refreshList() {
    if (!listEl) return;
    if (!apiKey()) { listEl.innerHTML = '<div class="small">上の「API キー」に RunPod の API キーを入れて「保存」を押すと使えます。</div>'; return; }
    relay('/pods', {})
      .then(function (d) {
        listEl.innerHTML = '';
        cleanStale(d.pods);
        if (!d.pods.length) { listEl.innerHTML = '<div class="small">動いている Pod はありません（お金はかかっていません）。</div>'; return; }
        d.pods.forEach(function (p) {
          var row = document.createElement('div');
          row.className = 'nx-rp-row';
          row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0';
          var info = document.createElement('div');
          info.style.cssText = 'flex:1;min-width:0;font-size:13px';
          var gname = p.gpu || (p.costPerHr != null ? (Number(p.costPerHr) < 0.8 ? 'A6000' : 'L40S') : '');
          var active = (typeof getActivePod === 'function') && getActivePod() && getActivePod().baseUrl === podUrl(p.id);
          info.textContent = (p.name || p.id) + ' / ' + gname + ' / ' + (p.desiredStatus || '') + (p.costPerHr != null ? ' / $' + Number(p.costPerHr).toFixed(2) + '/時' : '') + (active ? ' / 使用中' : '') + (p.image ? ' / ' + (p.image === IMAGE ? '最新イメージ' : '古いイメージ（' + String(p.image).slice(-7) + '）') : '');
          if (!active && p.desiredStatus === 'RUNNING') {
            var c = document.createElement('button');
            c.textContent = '接続';
            c.onclick = function () { registerPod(p); msg('「' + (p.name || p.id) + '」に切り替えました。準備中のときは、使えるまで数分かかります。'); refreshList(); };
            row.appendChild(info);
            row.appendChild(c);
          }
          var b = document.createElement('button');
          b.className = 'secondary';
          b.textContent = '削除';
          b.onclick = function () { del(p); };
          if (!info.parentNode) row.appendChild(info);
          row.appendChild(b);
          listEl.appendChild(row);
        });
      })
      .catch(function (e) { listEl.innerHTML = '<div class="small">一覧を読めませんでした: ' + String(e.message || e).replace(/</g, '&lt;') + '</div>'; });
  }

  function place() {
    var page = q('section[data-page="settings"]');
    if (!page) return false;
    if (q('#nxRunpodCard')) return true;
    card = document.createElement('div');
    card.className = 'card'; card.id = 'nxRunpodCard';
    card.innerHTML = '<h2>RunPod をワンタップで起動（テスト）</h2>' +
      '<div class="small">GPU を選んで「起動」を押すと、Pod を作って、準備ができたら自動で登録・切り替えします。空きがないときは、5分間見張って空いたら確保します（画面を閉じても見張ります）。使い終わったら下の一覧で「削除」を押してください（削除するまでお金がかかります）。30分生成がないと Pod は自動で削除されます（中の動画も消えます）。</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><select id="nxRpGpu" style="flex:1"></select><button id="nxRpStart">起動</button></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px;align-items:center"><span class="small" style="white-space:nowrap">通知（ntfy）</span><input id="nxRpNtfy" type="password" autocomplete="off" placeholder="トピック名（空欄なら通知なし）" style="flex:1;min-width:0"></div>' +
      '<div style="display:flex;gap:8px;margin-top:6px;align-items:center"><span class="small" id="nxRpNtfyState" style="flex:1;min-width:0"></span><button class="secondary" id="nxRpNtfyTest">テスト通知</button></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px;align-items:center"><span class="small" style="white-space:nowrap">API キー</span><input id="nxRpKey" type="password" autocomplete="off" placeholder="RunPod の API キー（All）" style="flex:1;min-width:0"><button class="secondary" id="nxRpKeySave">保存</button></div>' +
      '<div class="small" id="nxRpMsg" style="margin-top:8px"></div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px"><b style="font-size:14px">動いている Pod</b><button class="secondary" id="nxRpReload">更新</button></div>' +
      '<div id="nxRpList" style="margin-top:4px"></div>';
    var first = page.querySelector('.card');
    if (first && first.nextSibling) page.insertBefore(card, first.nextSibling); else page.appendChild(card);
    sel = q('#nxRpGpu'); btn = q('#nxRpStart'); msgEl = q('#nxRpMsg'); listEl = q('#nxRpList');
    GPUS.forEach(function (g) { var o = document.createElement('option'); o.value = g[0]; o.textContent = g[1]; sel.appendChild(o); });
    var last = load(GPU_KEY, null); if (last) sel.value = last;
    btn.onclick = start;
    var kin = q('#nxRpKey');
    try { if (localStorage.getItem(OWN_KEY)) kin.placeholder = '登録済み（変えるときだけ入力）'; } catch (e) {}
    q('#nxRpKeySave').onclick = function () {
      var v = kin.value.trim();
      if (!v) { msg('API キーを入れてください。'); return; }
      msg('キーを確認しています…');
      rpost('/pods', { key: v })
        .then(function (d) {
          if (!d.ok) throw new Error(d.error || '確認できませんでした');
          try { localStorage.setItem(OWN_KEY, v); } catch (e) {}
          kin.value = ''; kin.placeholder = '登録済み（変えるときだけ入力）';
          msg('API キーを保存しました（Pod がなくても登録できます）。');
          refreshList();
        })
        .catch(function (e) { msg('このキーは使えませんでした: ' + (e.message || e)); });
    };
    var nt = q('#nxRpNtfy');
    try { nt.value = localStorage.getItem(NTFY_KEY) || ''; } catch (e) {}
    nt.onchange = function () { try { localStorage.setItem(NTFY_KEY, nt.value.trim()); } catch (e) {} ntfyState(); };
    q('#nxRpNtfyTest').onclick = ntfyTest;
    ntfyState();
    setBtn();
    if (load(WATCH_KEY, null) && !wtimer) watchPoll();
    q('#nxRpReload').onclick = refreshList;
    refreshList();
    if (load(PENDING_KEY, null) && !timer) poll();
    return true;
  }

  if (!place()) {
    var tries = 0;
    var iv = setInterval(function () { if (place() || ++tries > 40) clearInterval(iv); }, 250);
  }
})();
