/* b3 only: recover server jobs after a page reload/reconnect; never resubmit. */
(function () {
  if (window.__h3RunningRestore) return;
  window.__h3RunningRestore = true;
  const buckets = new Map();
  const requests = new Map();
  let currentBase = typeof apiUrl === 'function' ? apiUrl('') : '';
  const root = () => document.getElementById('queue');
  function base() { return typeof apiUrl === 'function' ? apiUrl('') : ''; }
  function selectBase(value) {
    if (value === currentBase) return;
    buckets.set(currentBase, { jobs: state.jobs, nodes: [...root().childNodes] });
    const saved = buckets.get(value);
    state.jobs = saved ? saved.jobs : new Map();
    root().replaceChildren(...(saved ? saved.nodes : []));
    currentBase = value;
  }
  function notice(text) {
    let el = document.getElementById('b3QueueNotice');
    if (!el) {
      el = document.createElement('div'); el.id = 'b3QueueNotice'; el.className = 'small';
      root().prepend(el);
    }
    el.textContent = text;
  }
  function recover(item, phase) {
    if (!Array.isArray(item) || !item[1]) return;
    const id = String(item[1]);
    const existing = state.jobs.get(id);
    if (existing) {
      if (existing.card && !root().contains(existing.card)) root().appendChild(existing.card);
      return;
    }
    const extra = item[3]?.h3_mobile || item[3]?.extra_data?.h3_mobile || {};
    const number = x => Number.isFinite(Number(x)) ? Number(x) : 0;
    const title = String(extra.title || '再接続したジョブ');
    const prompt = String(extra.prompt || '');
    const card = jobCard(title, extra.mode === 'i2v' ? 'I2V' : extra.mode === 'ref2va' ? 'Ref2VA' : 'ComfyUI',
      number(extra.seconds), number(extra.steps), String(extra.ratio || '--'), number(extra.megapixels), prompt,
      phase === 'running' ? '実行中' : '待機中');
    const info = document.createElement('div'); info.className = 'small';
    info.textContent = 'prompt_id: ' + id + '（経過時間は再接続後の計測）'; card.appendChild(info);
    const now = Date.now();
    state.jobs.set(id, { title, prompt, card, startedAt: now, phase,
      executionStartedAt: phase === 'running' ? now : undefined });
    root().appendChild(card);
  }
  function restore() {
    if (typeof state === 'undefined' || !root()) return Promise.resolve();
    const target = base(); selectBase(target);
    if (requests.has(target)) return requests.get(target);
    const pending = (async () => {
      try {
        const response = await fetch(target + '/queue', { cache: 'no-store' });
        if (!response.ok) throw new Error('queue unavailable');
        const data = await response.json();
        if (base() !== target) return; // A late response belongs to the old Pod.
        for (const item of data.queue_running || []) recover(item, 'running');
        for (const item of data.queue_pending || []) recover(item, 'queued');
        const old = document.getElementById('b3QueueNotice'); if (old) old.remove();
        if (!state.jobs.size) notice('実行中・待機中のジョブはありません。');
        if (typeof window.h3Tick === 'function') window.h3Tick();
      } catch (_) {
        if (base() === target) notice('実行状態を確認できません。表示中の項目は残しています。');
      } finally { requests.delete(target); }
    })();
    requests.set(target, pending);
    return pending;
  }
  window.h3RestoreRunning = restore;
  const refresh = document.getElementById('refreshQueue'); if (refresh) refresh.onclick = restore;
  if (typeof window.page === 'function') {
    const original = window.page;
    window.page = function (name) { const result = original.apply(this, arguments); if (name === 'running') restore(); return result; };
  }
  if (typeof window.reconnectPod === 'function') {
    const original = window.reconnectPod;
    window.reconnectPod = function () { const result = original.apply(this, arguments); restore(); return result; };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) restore(); });
  restore();
})();
