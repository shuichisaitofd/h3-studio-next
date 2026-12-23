/* H3 Studio b3: one-tap Vast.ai start / delete, next to the RunPod card (runpod.js).
   Requests go through the same H3 Modal page server, which passes them on and keeps no key.
   The server rents the cheapest good L40S, deletes a machine that does not start within 5 minutes and tries
   the next one. The machine deletes itself after 30 minutes without a generation. */
(function () {
  var RELAYS = (window.H3_RELAYS || []).map(function (u) { return u.replace(/\/runpod$/, '/vast'); });
  var KEY = 'h3nextVastKey', WATCH = 'h3nextVastWatch', TAB = 'h3nextProvider', NTFY = 'h3nextNtfyTopic';
  var card, msgEl, listEl, btn, timer = null;

  function q(s) { return document.querySelector(s); }
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function watch() { try { return JSON.parse(get(WATCH) || 'null'); } catch (e) { return null; } }
  function msg(t) { if (msgEl) msgEl.textContent = t; }

  // A start request is not sent to a second server (that could rent two machines) unless the first one refused it.
  function post(path, body, base) {
    var list = base ? [base] : RELAYS.slice();
    function go(i) {
      return fetch(list[i] + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { d._base = list[i]; return d; })
        .catch(function (e) { var safe = path !== '/watch' || /HTTP (402|404|429)/.test(String(e && e.message)); if (safe && i + 1 < list.length) return go(i + 1); throw e; });
    }
    return go(0);
  }
  function call(path, body) {
    body.key = get(KEY);
    if (!body.key) return Promise.reject(new Error('Vast の API キーを入れて「保存」を押してください'));
    return post(path, body).then(function (d) { if (!d.ok) throw new Error(d.error || '失敗しました'); return d; });
  }

  function redraw() {
    if (typeof renderPods === 'function') renderPods();
    if (typeof reconnectPod === 'function') reconnectPod();
  }
  function register(p) {
    if (typeof getPods !== 'function' || typeof savePods !== 'function') return;
    var pods = getPods();
    var have = pods.filter(function (x) { return x.baseUrl === p.url; })[0];
    if (!have) {
      have = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(), name: 'Vast L40S ' + p.id, baseUrl: p.url, vastId: String(p.id) };
      pods.push(have);
      savePods(pods);
    }
    if (typeof setActivePod === 'function') setActivePod(have.id);
    redraw();
  }
  // forget the entries of machines that no longer exist (deleted here, on the Vast site, or by the 30 minute stop)
  function forget(isGone) {
    if (typeof getPods !== 'function' || typeof savePods !== 'function') return;
    var pods = getPods();
    var left = pods.filter(function (x) { return !(x.vastId && isGone(x.vastId)); });
    if (left.length === pods.length) return;
    savePods(left);
    var active = typeof getActivePod === 'function' ? getActivePod() : null;
    if (!active && typeof setActivePod === 'function') setActivePod(left.length ? left[0].id : null);
    redraw();
  }

  function setBtn() { if (btn) btn.textContent = watch() ? 'やめる' : '起動'; }
  function poll() {
    timer = null;
    var w = watch();
    setBtn();
    if (!w) return;
    post('/watch-status', { watch: w.id }, w.base)
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || 'status');
        var spent = Math.max(0, Math.floor((Date.now() - w.at) / 60000));
        var about = d.price != null ? ' $' + Number(d.price).toFixed(2) + '/時' : '';
        if (d.status === 'ok') {
          set(WATCH, ''); setBtn();
          register({ id: d.id, url: d.url });
          msg('起動しました（' + spent + '分' + about + '）。接続先を切り替えました。モデルの準備が終わるまで、もう少し待つことがあります。');
          refresh();
          return;
        }
        if (d.status === 'stopped') { set(WATCH, ''); setBtn(); msg('やめました。借りた機械は削除しました。'); refresh(); return; }
        if (d.status === 'error') { set(WATCH, ''); setBtn(); msg('起動できませんでした: ' + (d.error || '')); refresh(); return; }
        if (d.status === 'booting') msg('起動中…（' + d.attempt + '台目' + about + '、' + spent + '分経過）。この画面は閉じても大丈夫です。');
        else if (d.status === 'retrying') msg(d.attempt + '台目は起動しなかったので削除しました。次の機械を借ります…');
        else msg('空きを探しています…');
        timer = setTimeout(poll, 10000);
      })
      .catch(function () {
        if (Date.now() - w.at > 45 * 60000) { set(WATCH, ''); setBtn(); msg('結果がわかりませんでした。下の一覧を確認してください。'); refresh(); return; }
        timer = setTimeout(poll, 10000);
      });
  }
  function start() {
    var w = watch();
    if (w) {
      post('/watch-stop', { watch: w.id }, w.base).catch(function () {});
      msg('やめています…');
      if (!timer) poll();
      return;
    }
    btn.disabled = true;
    msg('始めています…');
    call('/watch', { image: window.H3_IMAGE, ntfy: get(NTFY) })
      .then(function (d) {
        set(WATCH, JSON.stringify({ id: d.watch, at: Date.now(), base: d._base }));
        setBtn();
        if (!timer) timer = setTimeout(poll, 3000);
      })
      .catch(function (e) { msg('始められませんでした: ' + (e.message || e)); })
      .then(function () { btn.disabled = false; });
  }

  function remove(p) {
    if (!confirm('Vast の機械 ' + p.id + ' を削除します。中の動画も消えます。よろしいですか？')) return;
    msg('削除しています…');
    call('/delete', { id: p.id })
      .then(function () {
        forget(function (id) { return id === String(p.id); });
        msg('削除しました。お金はもうかかりません。');
        refresh();
      })
      .catch(function (e) { msg('削除できませんでした: ' + (e.message || e)); });
  }
  function refresh() {
    if (!listEl) return;
    if (!get(KEY)) { listEl.innerHTML = '<div class="small">上の「API キー」に Vast の API キーを入れて「保存」を押すと使えます。</div>'; return; }
    call('/pods', {})
      .then(function (d) {
        listEl.innerHTML = '';
        var alive = {};
        d.pods.forEach(function (p) { alive[String(p.id)] = true; });
        billData = d;
        forget(function (id) { return !alive[id]; });
        drawBill();
        if (!d.pods.length) { listEl.innerHTML = '<div class="small">借りている機械はありません（お金はかかっていません）。</div>'; return; }
        d.pods.forEach(function (p) {
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0';
          var info = document.createElement('div');
          info.style.cssText = 'flex:1;min-width:0;font-size:13px';
          info.textContent = p.id + ' / ' + (p.gpu || '') + ' / ' + (p.status || '') + (p.costPerHr != null ? ' / $' + Number(p.costPerHr).toFixed(2) + '/時' : '');
          row.appendChild(info);
          if (p.url) {
            var c = document.createElement('button');
            c.textContent = '接続';
            c.onclick = function () { register(p); msg(p.id + ' に切り替えました。'); };
            row.appendChild(c);
          }
          var b = document.createElement('button');
          b.className = 'secondary';
          b.textContent = '削除';
          b.onclick = function () { remove(p); };
          row.appendChild(b);
          listEl.appendChild(row);
        });
      })
      .catch(function (e) { listEl.innerHTML = '<div class="small">一覧を読めませんでした: ' + String(e.message || e).replace(/</g, '&lt;') + '</div>'; });
  }

  // The top line (balance / time left / rate) is RunPod's. While a Vast machine is selected, show Vast's numbers there.
  var bill = null, billData = null, billAt = 0, billFor = '';
  function activeVast() {
    var p = typeof getActivePod === 'function' ? getActivePod() : null;
    return p && p.vastId ? String(p.vastId) : '';
  }
  function hm(min) { min = Math.max(0, Math.floor(min)); return Math.floor(min / 60) + '時間' + (min % 60) + '分'; }
  function money(n) { return n == null || isNaN(n) ? '--' : '$' + Number(n).toFixed(2); }
  // Connected time is the header's "Pod hh:mm:ss" clock, so the two never disagree.
  function podTime() {
    var el = q('#runtime'), m = el && /(\d+):(\d\d):\d\d/.exec(el.textContent);
    return m ? hm(Number(m[1]) * 60 + Number(m[2])) : '--';
  }
  function drawBill() {
    var rp = q('#billing');
    if (!rp) return;
    var id = activeVast();
    if (!bill) {
      bill = document.createElement('div');
      bill.id = 'nxVaBilling'; bill.className = 'billing';
      rp.parentNode.insertBefore(bill, rp.nextSibling);
    }
    // !important: inside the iPhone app a plain inline 'none' did not hide this line.
    if (id) rp.style.setProperty('display', 'none', 'important'); else rp.style.removeProperty('display');
    bill.style.display = id ? '' : 'none';
    if (!id) return;
    var pods = billData ? billData.pods : [];
    var rate = pods.reduce(function (t, x) { return t + (Number(x.costPerHr) || 0); }, 0);
    var balance = billData ? billData.balance : null;
    bill.textContent = 'Vast 残高 ' + money(balance) +
      ' / 残り ' + (balance != null && rate > 0 ? '約' + hm(balance / rate * 60) : '--') +
      ' / 使用額 ' + (rate > 0 ? money(rate) + '/時' : '--') +
      ' / 接続 ' + podTime();
  }
  function syncBill() {
    var id = activeVast();
    if (id && get(KEY) && !document.hidden && (id !== billFor || Date.now() - billAt > 60000)) {
      billFor = id; billAt = Date.now();
      refresh();
    }
    drawBill();
  }

  function show(tabs, name) {
    var rp = q('#nxRunpodCard');
    if (rp) rp.style.display = name === 'vast' ? 'none' : '';
    card.style.display = name === 'vast' ? '' : 'none';
    tabs.querySelectorAll('button').forEach(function (b) { b.className = b.dataset.p === name ? '' : 'secondary'; });
    set(TAB, name);
    if (name === 'vast') refresh();
  }
  function place() {
    var rp = q('#nxRunpodCard');
    if (!rp) return false;
    if (q('#nxVastCard')) return true;
    var tabs = document.createElement('div');
    tabs.id = 'nxProviderTabs';
    tabs.style.cssText = 'display:flex;gap:8px;margin:12px 0 0';
    [['runpod', 'RunPod'], ['vast', 'Vast.ai']].forEach(function (t) {
      var b = document.createElement('button');
      b.dataset.p = t[0]; b.textContent = t[1]; b.style.flex = '1';
      b.onclick = function () { show(tabs, t[0]); };
      tabs.appendChild(b);
    });
    card = document.createElement('div');
    card.className = 'card'; card.id = 'nxVastCard';
    card.innerHTML = '<h2>Vast.ai をワンタップで起動（テスト）</h2>' +
      '<div class="small">「起動」を押すと、条件に合う一番安い L40S（上限 $1.00/時）を借りて、準備ができたら自動で接続します。5分で起動しない機械は削除して、次の機械を借ります（3台まで）。30分生成がないと自動で削除します（中の動画も消えます）。通知（ntfy）のトピックは RunPod の欄と共通です。</div>' +
      '<div style="display:flex;margin-top:10px"><button id="nxVaStart" style="flex:1">起動</button></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px;align-items:center"><span class="small" style="white-space:nowrap">API キー</span><input id="nxVaKey" type="password" autocomplete="off" placeholder="Vast の API キー" style="flex:1;min-width:0"><button class="secondary" id="nxVaKeySave">保存</button></div>' +
      '<div class="small" id="nxVaMsg" style="margin-top:8px"></div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px"><b style="font-size:14px">借りている機械</b><button class="secondary" id="nxVaReload">更新</button></div>' +
      '<div id="nxVaList" style="margin-top:4px"></div>';
    rp.parentNode.insertBefore(tabs, rp);
    rp.parentNode.insertBefore(card, rp.nextSibling);
    btn = q('#nxVaStart'); msgEl = q('#nxVaMsg'); listEl = q('#nxVaList');
    btn.onclick = start;
    q('#nxVaReload').onclick = refresh;
    var kin = q('#nxVaKey');
    if (get(KEY)) kin.placeholder = '登録済み（変えるときだけ入力）';
    q('#nxVaKeySave').onclick = function () {
      var v = kin.value.trim();
      if (!v) { msg('API キーを入れてください。'); return; }
      msg('キーを確認しています…');
      post('/pods', { key: v })
        .then(function (d) {
          if (!d.ok) throw new Error(d.error || '確認できませんでした');
          set(KEY, v);
          kin.value = ''; kin.placeholder = '登録済み（変えるときだけ入力）';
          msg('API キーを保存しました。');
          refresh();
        })
        .catch(function (e) { msg('このキーは使えませんでした: ' + (e.message || e)); });
    };
    show(tabs, get(TAB) === 'vast' ? 'vast' : 'runpod');
    setBtn();
    if (watch() && !timer) poll();
    setInterval(syncBill, 1000);
    syncBill();
    return true;
  }

  if (!place()) {
    var tries = 0;
    var iv = setInterval(function () { if (place() || ++tries > 40) clearInterval(iv); }, 250);
  }
})();
