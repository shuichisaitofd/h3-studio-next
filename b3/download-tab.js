/* b3 only. Settings ZIP downloads must not start history preview requests. Load before app.js. */
(function () {
  if (window.__h3DownloadTab) return;
  window.__h3DownloadTab = true;
  const history = () => document.querySelector('.page[data-page="history"]');
  const visible = () => !!history()?.classList.contains('active');
  const originalFetch = window.fetch.bind(window);
  const pending = new Set();
  function historyListRequest(input, options) {
    try {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      const method = String(options?.method || input?.method || 'GET').toUpperCase();
      // Per-job history and seed-recovery queries remain available in the background.
      return method === 'GET' && /\/history$/.test(url.pathname) && !url.search;
    } catch (_) { return false; }
  }
  window.fetch = async function (input, options) {
    if (!historyListRequest(input, options)) return originalFetch(input, options);
    if (!visible()) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const controller = new AbortController();
    const signal = options?.signal || (typeof input !== 'string' ? input.signal : null);
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    pending.add(controller);
    const release = () => { pending.delete(controller); signal?.removeEventListener('abort', abort); };
    try {
      const response = await originalFetch(input, { ...options, signal: controller.signal });
      for (const method of ['json', 'text', 'blob', 'arrayBuffer']) {
        const read = response[method].bind(response);
        response[method] = async function () { try { return await read(); } finally { release(); } };
      }
      if (!response.body) release();
      return response;
    } catch (error) { release(); throw error; }
  };
  function sync() {
    if (visible()) {
      history()?.querySelectorAll('video[data-h3-suspended-src]').forEach(v => {
        v.setAttribute('src', v.dataset.h3SuspendedSrc); delete v.dataset.h3SuspendedSrc;
      });
      return;
    }
    for (const controller of pending) controller.abort();
    pending.clear();
    history()?.querySelectorAll('video').forEach(v => {
      v.pause(); v.preload = 'none';
      const src = v.getAttribute('src');
      if (src) { v.dataset.h3SuspendedSrc = src; v.removeAttribute('src'); v.load(); }
    });
  }
  const section = history();
  if (section) new MutationObserver(sync).observe(section, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  sync();
})();
