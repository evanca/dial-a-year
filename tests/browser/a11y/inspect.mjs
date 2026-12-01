// The checks for one scene as chain steps, and the verdict steps at the end
// of a suite. A scene's checks only record (report.mjs), so one finding
// never stops the walk; the verdicts then fail on any serious or critical
// axe violation, focus trap, or control with no visible focus that
// is not listed as open (OPEN below).
import assert from 'node:assert/strict';
import { SERIOUS } from '../../../tools/browser/axe.mjs';
import { audit } from './audit.mjs';
import { focusWalk } from './focus.mjs';
import { reflow } from './reflow.mjs';

// Known open findings, as `rule-id` or
// `rule-id target` (for the focus checks, the control as the walk names it).
export const OPEN = [];

const isOpen = (id, target) => OPEN.some((o) => o === id || o === `${id} ${target}`);

// `walk`: Tab through the scene; `shots`: zoom and reflow evidence under
// that file name; `baseline`: the page's reduced-motion setting.
export async function inspect(step, page, report, scene, { walk = true, shots = null, baseline = false } = {}) {
  await step(`${scene}: axe, contrast and target size recorded`, () => audit(page, report, scene));
  if (walk) await step(`${scene}: keyboard focus walk recorded`, () => focusWalk(page, report, scene, { baseline }));
  if (shots) await step(`${scene}: 320 px and 200% zoom recorded`, () => reflow(page, report, scene, shots));
}

export async function verdicts(step, report) {
  const scenes = () => Object.entries(report.data.scenes);
  await step('verdict: no serious or critical axe violations', () => {
    const found = scenes().flatMap(([scene, e]) => (e.violations ?? [])
      .filter((v) => SERIOUS.includes(v.impact))
      .flatMap((v) => v.nodes.filter((n) => !isOpen(v.id, n.target)).map((n) => `${scene}: ${v.id} (${v.impact}) ${n.target}`)));
    assert.deepEqual(found, []);
  });
  await step('verdict: no focus traps; every focus stop has a visible indicator and is not hidden', () => {
    const found = scenes().flatMap(([scene, e]) => [
      ...(e.focus?.trap ? [`${scene}: focus ${e.focus.ending}`] : []),
      ...(e.focus?.stops ?? []).filter((s) => s.indicator === 'none' && !isOpen('focus-visible', s.name))
        .map((s) => `${scene}: no visible focus on ${s.name}`),
      ...(e.focus?.stops ?? []).filter((s) => s.obscured && !isOpen('focus-obscured', s.name))
        .map((s) => `${scene}: focus hidden under other content on ${s.name}`),
    ]);
    assert.deepEqual(found, []);
  });
}
