/* b3 only: immediate handle drag, edge scrolling and one-step position changes.
   Save only the displayed projects' slots; never move other groups or archives. */
(function () {
  if (window.__b3ProjectOrder) return;
  window.__b3ProjectOrder = true;
  const root = document.getElementById('projectActiveList');
  if (!root) return;
  const rows = () => [...root.querySelectorAll('.proj-row')];
  let drag = null, frame = null, modal = null;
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
      if (!row.querySelector('[data-b3-order]')) {
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'secondary compact'; button.dataset.b3Order = row.dataset.projId;
        button.textContent = '順番'; row.querySelectorAll('.row')[1]?.appendChild(button);
      }
    });
    if (!document.getElementById('b3OrderHint')) {
      const hint = document.createElement('div'); hint.id = 'b3OrderHint'; hint.className = 'small';
      hint.textContent = '左の⠿を押したままドラッグ。遠くへ動かすときは「順番」で位置を指定できます。';
      root.before(hint);
    }
  }
  function closeModal() { modal?.remove(); modal = null; }
  function positionDialog(id) {
    closeModal(); const list = rows(); const index = list.findIndex(r => r.dataset.projId === id);
    if (index < 0) return;
    const project = getProjects().find(p => p.id === id); if (!project) return;
    modal = document.createElement('div'); modal.className = 'grp-ov';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'b3OrderTitle');
    modal.innerHTML = '<div class="grp-box"><h2 id="b3OrderTitle"></h2><label for="b3OrderIndex">表示中の案件の何番目へ移動しますか？</label><input id="b3OrderIndex" type="number" inputmode="numeric" min="1"><button type="button" class="primary" data-order-apply>この順番へ移動</button><div class="row"><button type="button" class="secondary" data-order-first>先頭へ</button><button type="button" class="secondary" data-order-last>最後へ</button></div><button type="button" class="secondary" data-order-cancel>やめる</button><div class="small" data-order-error role="status"></div></div>';
    modal.querySelector('h2').textContent = project.name + 'の順番';
    const input = modal.querySelector('input'); input.max = list.length; input.value = index + 1;
    modal.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (e.target === modal || button?.hasAttribute('data-order-cancel')) { closeModal(); return; }
      if (!button) return;
      let target = button.hasAttribute('data-order-first') ? 1 : button.hasAttribute('data-order-last') ? list.length : Number(input.value);
      if (!Number.isInteger(target) || target < 1 || target > list.length) {
        modal.querySelector('[data-order-error]').textContent = '1〜' + list.length + 'の整数を入力してください。'; return;
      }
      closeModal(); move(id, target - 1);
    });
    document.body.appendChild(modal); input.focus(); input.select();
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
    try { current.handle.releasePointerCapture(current.pointerId); } catch (_) {}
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
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    frame = requestAnimationFrame(animate);
  }, true);
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation(); drag.y = e.clientY;
  }, {capture: true, passive: false});
  document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pointerId) { e.preventDefault(); e.stopImmediatePropagation(); drag.y = e.clientY; finish(false); } }, true);
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pointerId) finish(true); }, true);
  document.addEventListener('lostpointercapture', e => { if (drag && e.pointerId === drag.pointerId) finish(true); }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { finish(true); closeModal(); return; }
    const handle = e.target.closest?.('#projectActiveList [data-proj-drag]');
    if (!handle || !['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault(); const id = handle.dataset.projDrag; const index = rows().findIndex(r => r.dataset.projId === id);
    if (e.key === 'Enter' || e.key === ' ') { positionDialog(id); return; }
    move(id, e.key === 'Home' ? 0 : e.key === 'End' ? rows().length - 1 : index + (e.key === 'ArrowUp' ? -1 : 1));
  });
  document.addEventListener('click', e => { const button = e.target.closest?.('[data-b3-order]'); if (button) positionDialog(button.dataset.b3Order); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true); });
  const css = document.createElement('style');
  css.textContent = '#projectActiveList .proj-drag-handle{touch-action:none;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:grab}#projectActiveList .b3-order-placeholder{opacity:.25;border:2px dashed var(--accent,#ff6a3d)}.b3-order-ghost{will-change:transform;box-shadow:0 12px 35px #0009;border:1px solid var(--accent,#ff6a3d);opacity:.95}body.b3-order-dragging{user-select:none;-webkit-user-select:none}.b3-order-ghost button{pointer-events:none}#b3OrderHint{margin:8px 0 12px}';
  document.head.appendChild(css);
  new MutationObserver(decorate).observe(root, {childList: true});
  decorate();
})();
