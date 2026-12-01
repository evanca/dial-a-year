// A chain of steps on one live page. The 3D room takes minutes to load in
// software WebGL, so each suite loads it once and walks the game forward;
// every step is its own reported test. A step fails on any console error,
// uncaught exception or failed load since the step before. After a failure
// the rest of the chain is skipped: it would start from the wrong scene.
//
// `known: 'reason'` marks a real bug the step finds: it is skipped with
// that reason, unless BROWSER_TESTS_KNOWN=1 runs it to see if it is fixed.
// Known-failure steps only check; they never move the game on.
import assert from 'node:assert/strict';

export function createChain(t, page) {
  let broken = null;
  return async function step(name, fn, { known } = {}) {
    if (broken) return t.test(name, { skip: `earlier step failed: ${broken}` }, () => {});
    if (known && !process.env.BROWSER_TESTS_KNOWN) return t.test(name, { skip: `known failure: ${known}` }, () => {});
    let ok = false;
    await t.test(name, async () => {
      page.problems.length = 0;
      await fn();
      assert.deepEqual(page.problems, [], 'console errors, exceptions or failed loads');
      ok = true;
    });
    if (!ok && !known) broken = name;
  };
}
