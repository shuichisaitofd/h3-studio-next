/* b3 only: continuous handle drag and compact project rows.
   Save only the displayed projects' slots; never move other groups or archives. */
(function () {
  if (window.__b3ProjectOrder) return;
  window.__b3ProjectOrder = true;
  const root = document.getElementById('projectActiveList');
  if (!root) return;
  const rows = () => [...root.querySelectorAll('.proj-row')];
  let drag = null, frame = null;
  function commit(ids) {
    const projects = getProjects();
    const byId = new Map(projects.map(p => [p.id, p]));
    const unique = [...new Set(ids)].filter(id => byId.has(id) && !byId.get(id).archived);
    const slots = new Set(unique); let next = 0;
    // Re-read before saving, preserving concurrent changes to project contents.
    saveProjects(projects.map(p => slots.has(p.id) ? byId.get(unique[next++]) : p));
    renderProjectTabs();
  }
  function move(id, index) {
    const ids = rows().map(r => r.dataset.projId);
    const from = ids.indexOf(id); if (from < 0) return;
    const to = Math.max(0, Math.min(ids.length - 1, index));
    if (from === to) return;
    ids.splice(from, 1); ids.splice(to, 0, id); commit(ids);
    rows().find(r => r.dataset.projId === id)?.querySelector('[data-proj-drag]')?.focus();
  }
  function decorate() {
    if (drag) return;
    rows().forEach(row => {
      let handle = row.querySelector('[data-proj-drag]');
      if (!handle) {
        handle = document.createElement('span'); handle.className = 'proj-drag-handle';
        handle.dataset.projDrag = row.dataset.projId; handle.textContent = '⠿';
        row.querySelector('.row')?.prepend(handle);
      }
      handle.setAttribute('role', 'button'); handle.tabIndex = 0;
      handle.setAttribute('aria-label', '押したままドラッグして案件を並べ替え');
      row.querySelectorAll('[data-b3-order]').forEach(button => button.remove());
      const name = row.querySelector('.model-name'); if (name) name.title = name.textContent;
    });
    if (!document.getElementById('b3OrderHint')) {
      const hint = document.createElement('div'); hint.id = 'b3OrderHint'; hint.className = 'small';
      hint.textContent = '左の⠿を押したまま、続けてドラッグできます。画面端で自動スクロールします。';
      root.before(hint);
    }
  }
  function update() {
    if (!drag) return;
    const {row, ghost, y, grabY, initialTop} = drag;
    ghost.style.transform = 'translate3d(0,' + (y - grabY - initialTop) + 'px,0)';
    const height = window.innerHeight;
    const speed = y < 100 ? -Math.min(24, (100 - y) / 3) : y > height - 120 ? Math.min(24, (y - height + 120) / 3) : 0;
    if (speed) window.scrollBy(0, speed);
    const candidates = rows().filter(r => r !== row);
    let low = 0, high = candidates.length;
    while (low < high) {
      const mid = (low + high) >>> 1; const box = candidates[mid].getBoundingClientRect();
      if (y < box.top + box.height / 2) high = mid; else low = mid + 1;
    }
    const target = candidates[low];
    if (target && row.nextElementSibling !== target) root.insertBefore(row, target);
    else if (!target && root.lastElementChild !== row) root.appendChild(row);
  }
  function animate() { frame = null; if (!drag) return; if (drag.row.parentElement !== root) { finish(true); return; } update(); frame = requestAnimationFrame(animate); }
  function finish(cancel) {
    if (!drag) return;
    if (drag.row.parentElement !== root) cancel = true;
    if (!cancel) update();
    const current = drag; drag = null;
    if (frame !== null) cancelAnimationFrame(frame); frame = null;
    current.ghost.remove(); current.row.classList.remove('b3-order-placeholder');
    document.body.classList.remove('b3-order-dragging');
    try { root.releasePointerCapture(current.pointerId); } catch (_) {}
    const ids = rows().map(r => r.dataset.projId);
    if (cancel) { renderProjectTabs(); decorate(); return; }
    if (ids.some((id, index) => id !== current.original[index])) commit(ids);
    decorate();
  }
  document.addEventListener('pointerdown', e => {
    const handle = e.target.closest?.('#projectActiveList [data-proj-drag]');
    if (drag || !handle || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); e.stopImmediatePropagation(); // Replace the older drag handler.
    const row = handle.closest('.proj-row'); const rect = row.getBoundingClientRect();
    const ghost = row.cloneNode(true); ghost.classList.add('b3-order-ghost');
    ghost.removeAttribute('data-proj-id'); ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = 'position:fixed;left:' + rect.left + 'px;top:' + rect.top + 'px;width:' + rect.width + 'px;margin:0;pointer-events:none;z-index:10001';
    drag = {row, handle, ghost, y: e.clientY, grabY: e.clientY - rect.top, initialTop: rect.top, pointerId: e.pointerId,
      original: rows().map(r => r.dataset.projId)};
    row.classList.add('b3-order-placeholder'); document.body.appendChild(ghost);
    document.body.classList.add('b3-order-dragging');
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
    frame = requestAnimationFrame(animate);
  }, true);
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation(); drag.y = e.clientY;
  }, {capture: true, passive: false});
  document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointerId) { e.preventDefault(); e.stopImmediatePropagation(); drag.y = e.clientY; finish(false); } }, true);
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pointerId) finish(true); }, true);
  document.addEventListener('lostpointercapture', e => { if (drag && e.target === root && e.pointerId === drag.pointerId) finish(true); }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { finish(true); return; }
    const handle = e.target.closest?.('#projectActiveList [data-proj-drag]');
    if (!handle || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault(); const id = handle.dataset.projDrag; const index = rows().findIndex(r => r.dataset.projId === id);
    move(id, e.key === 'Home' ? 0 : e.key === 'End' ? rows().length - 1 : index + (e.key === 'ArrowUp' ? -1 : 1));
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true); });
  const css = document.createElement('style');
  css.textContent = `
    :is(#projectActiveList .proj-row,.b3-order-ghost){padding:7px 8px!important;margin-bottom:6px!important;border-radius:10px}
    :is(#projectActiveList .proj-row,.b3-order-ghost)>.row:first-child{gap:4px;min-height:34px}
    :is(#projectActiveList .proj-row,.b3-order-ghost) .model-name{font-size:13px;line-height:1.3;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    :is(#projectActiveList,.b3-order-ghost) .proj-drag-handle{touch-action:none;width:32px;min-width:32px;min-height:34px;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:grab}
    :is(#projectActiveList,.b3-order-ghost) .proj-fav{width:32px;min-width:32px;padding:0;font-size:21px;line-height:32px}
    :is(#projectActiveList .proj-row,.b3-order-ghost)>.row:nth-child(2){display:grid!important;grid-template-columns:.8fr .8fr 1.6fr 1fr .8fr;gap:4px!important;margin-top:4px!important}
    :is(#projectActiveList .proj-row,.b3-order-ghost)>.row:nth-child(2)>button{width:100%;min-width:0;min-height:34px;padding:6px 5px!important;margin:0!important;font-size:12px;line-height:1.2;white-space:nowrap;border-radius:7px}
    #projectArchiveList .model-item{padding:7px 8px!important;margin-bottom:6px!important}
    #projectArchiveList .row{gap:4px;min-height:34px}
    #projectArchiveList .model-name{min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #projectArchiveList .secondary.compact{padding:6px!important;margin-top:0!important;font-size:12px;white-space:nowrap}
    #projectActiveList .b3-order-placeholder{opacity:.25;border:2px dashed var(--accent,#ff6a3d)}
    .b3-order-ghost{will-change:transform;box-shadow:0 12px 35px #0009;border:1px solid var(--accent,#ff6a3d);opacity:.95}
    body.b3-order-dragging{user-select:none;-webkit-user-select:none}.b3-order-ghost button{pointer-events:none}
    #b3OrderHint{margin:6px 0 8px;font-size:11px;line-height:1.4}
  `;
  document.head.appendChild(css);
  new MutationObserver(decorate).observe(root, {childList: true});
  decorate();
})();
