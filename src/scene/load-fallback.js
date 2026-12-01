// A classic script, run right after the parser meets the module script: if
// main.js or any module it imports fails to load, the module never runs, so
// this listener hands the page to the 2D fallback through the boot gate
// (boot-gate.js). If even the gate cannot load, the page shows the plain
// "line is dead" sentence. It replaces an inline onerror attribute, so the
// CSP needs no 'unsafe-hashes'.
document.getElementById('main-module').addEventListener('error', () => {
  import('./boot-gate.js')
    .then(({ gate }) => gate.fallback('error'))
    .catch(() => {
      document.documentElement.dataset.fallback = 'dead';
      document.getElementById('scene').hidden = true;
      document.getElementById('fallback').hidden = false;
    });
});
