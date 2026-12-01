// axe-core in the headless browser suite. The
// vendored copy (tools/vendor/axe-core/, MPL-2.0, dev-only: never served)
// is evaluated into the page over the DevTools protocol, which the page's
// CSP does not govern, and run against the WCAG 2.0–2.2 A and AA rules.
import { readFileSync } from 'node:fs';

const SOURCE = readFileSync(new URL('../vendor/axe-core/axe.min.js', import.meta.url), 'utf8');
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Violations, plus the nodes axe could not decide for colour contrast
// (text over the 3D room, an image or a gradient), which contrast.mjs
// measures from pixels instead.
export async function runAxe(page) {
  if (!(await page.evaluate(`typeof window.axe?.run === 'function'`))) await page.evaluate(`${SOURCE};true`);
  return page.evaluate(`axe.run(document, {
    runOnly: { type: 'tag', values: ${JSON.stringify(AXE_TAGS)} },
    resultTypes: ['violations', 'incomplete'],
  }).then((r) => ({
    violations: r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.map((n) => ({ target: n.target.join(' '), summary: n.failureSummary })),
    })),
    contrastUnsure: (r.incomplete.find((v) => v.id === 'color-contrast')?.nodes ?? []).map((n) => n.target.join(' ')),
  }))`);
}

export const SERIOUS = ['serious', 'critical'];
