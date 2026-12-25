/* TriPrism test page: rename the current project from the 作成 / 一括 screens. Same code as the iPhone app (h3-app H3App/ProjectRename.js, 9f41d9a). */
(() => {
  if (window.__h3ProjectRename) return;
  function current() {
    if (typeof getProjects !== 'function' || typeof getActiveProjectId !== 'function') return null;
    return getProjects().find(p => p.id === getActiveProjectId()) || null;
  }
  function rename() {
    const project = current(); if (!project || typeof saveProjects !== 'function') return;
    const answer = window.prompt('案件名を変更', String(project.name || ''));
    if (answer === null) return;
    const name = answer.trim();
    if (!name) { window.alert('案件名を入力してください。'); return; }
    // Read again after the prompt. Keep the same project ID and every other field.
    const projects = getProjects(), target = projects.find(p => p.id === project.id);
    if (!target || target.name === name) return;
    target.name = name;
    try { saveProjects(projects); }
    catch (_) { window.alert('案件名を保存できませんでした。'); return; }
    if (typeof renderProjectTabs === 'function') renderProjectTabs();
    if (typeof renderProjectSettings === 'function') renderProjectSettings();
    sync();
  }
  function sync() {
    const project = current();
    document.querySelectorAll('.page[data-page=create],.page[data-page=batch]').forEach(page => {
      let button = page.querySelector('.h3-project-rename');
      if (!project) { if (button) button.remove(); return; }
      if (!button) {
        button = document.createElement('button'); button.type = 'button';
        button.className = 'secondary h3-project-rename'; button.onclick = rename;
        const heading = page.querySelector(':scope > .nd-heading');
        if (heading) heading.after(button); else page.prepend(button);
      }
      const label = String(project.name || '案件') + '  ✎';
      if (button.textContent !== label) button.textContent = label;
      button.title = '案件名を変更'; button.setAttribute('aria-label', '案件名を変更：' + String(project.name || '案件'));
    });
  }
  const style = document.createElement('style');
  style.textContent = '.h3-project-rename{display:block;max-width:100%;min-height:36px;margin:0 0 12px!important;padding:6px 12px!important;font-size:16px!important;line-height:1.4!important;white-space:normal;overflow-wrap:anywhere;text-align:left!important}';
  document.head.append(style);
  new MutationObserver(sync).observe(document.body, {childList:true,subtree:true});
  window.addEventListener('h3:project-changed',sync);
  window.__h3ProjectRename = {sync}; sync();
})();
