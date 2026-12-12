/* b3 only: generation names come from the selected project, never a second title.
   Keep the compatibility inputs for shared scripts, but do not show them. */
(function () {
  if (window.__b3ProjectFilenames) return;
  window.__b3ProjectFilenames = true;
  function projectName() {
    if (typeof getProjects !== 'function' || typeof getActiveProjectId !== 'function') return '案件';
    const project = getProjects().find(p => p.id === getActiveProjectId());
    return String(project?.name || '案件');
  }
  for (const id of ['title', 'batchTitle']) {
    const input = document.getElementById(id); if (!input) continue;
    input.type = 'hidden';
    const value = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: projectName,
      // Old project restore code may still assign its legacy title. Ignore it
      // for generation naming without changing how that restore flow operates.
      set(next) { value.set.call(this, String(next ?? '')); }
    });
  }
  const duplicate = document.getElementById('dup');
  if (duplicate) {
    duplicate.textContent = '案件をコピー';
    duplicate.onclick = () => {
      if (typeof window.h3CopyProject === 'function') window.h3CopyProject(getActiveProjectId());
    };
  }
})();
