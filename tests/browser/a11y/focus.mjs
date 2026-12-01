// Keyboard-only checks for one scene (WCAG 2.1.1, 2.1.2, 2.4.3, 2.4.7,
// 2.4.11, 1.4.11): Tab through every control until focus comes round
// again, shooting each control's box while it has keyboard focus; then
// blur, and shoot each box again unfocused, scrolled the same way, to
// measure what the focus indicator adds. Run with reduced motion, so a
// lifted pin or card cannot stand in for a ring the player with Reduce
// Motion would not see.
import { focusChange } from '../../../tools/browser/pixels.mjs';
import { CONTROLS, NAME, settle } from './audit.mjs';
import { boxPixels } from './shots.mjs';

const PAD = 12;
const WAIT_MS = 350;

// The focused control (index `i` in window.__a11yStops), or { key: 'body' }.
const describe = (page, i) => page.evaluate(`(() => {
  const n = document.activeElement;
  if (!n || n === document.body) return { key: 'body' };
  const stops = (window.__a11yStops ??= []);
  // The same element again: where in the walk it was first met.
  const seen = stops.indexOf(n);
  if (seen !== -1) return { key: 'seen', seen };
  stops[${i}] = n;
  const r = n.getBoundingClientRect();
  const centre = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    key: 'new',
    name: ${NAME}(n),
    under: centre && !(n === centre || n.contains(centre) || centre.contains(n)) ? ${NAME}(centre) : null,
    box: { x: r.left - ${PAD}, y: r.top - ${PAD}, width: r.width + ${PAD * 2}, height: r.height + ${PAD * 2} },
    size: [Math.round(r.width), Math.round(r.height)],
    visibleMatch: n.matches(':focus-visible'),
    // Some of it shows, not hidden under other content.
    obscured: [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].every(([fx, fy]) => {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true;
      const top = document.elementFromPoint(x, y);
      return !(top && (n === top || n.contains(top) || top.contains(n)));
    }),
    inModal: Boolean(document.querySelector('dialog:modal')?.contains(n)),
  };
})()`);

// The same control unfocused, brought into view as focus brought it.
const unfocusedBox = (page, i) => page.evaluate(`(() => {
  const n = window.__a11yStops[${i}];
  n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = n.getBoundingClientRect();
  return { x: r.left - ${PAD}, y: r.top - ${PAD}, width: r.width + ${PAD * 2}, height: r.height + ${PAD * 2} };
})()`);

// Indicator verdict: enough changed pixels for a line around the control,
// at 3:1 against what was there before (WCAG 1.4.11's focus indicator).
const verdict = ({ changed, ring }, [w, h]) => (changed >= w + h && ring >= 3 ? 'pass' : changed >= 8 ? 'weak' : 'none');

// `baseline`: the page's own reduced-motion setting, put back at the end.
export async function focusWalk(page, report, scene, { max = 50, baseline = false } = {}) {
  await page.setReducedMotion(true);
  await page.evaluate(`(window.__a11yStart = document.activeElement, window.__a11yStops = [], true)`);
  const stops = [];
  let ending = 'limit';
  let wrapped = false;
  let segments = 0;
  try {
    for (let i = 0; i < max; i++) {
      await page.press('Tab');
      await page.sleep(WAIT_MS);
      const now = await describe(page, stops.length);
      // Past the last control focus leaves the page, then comes round again.
      if (now.key === 'body') {
        if (wrapped) {
          ending = 'nothing focusable';
          break;
        }
        wrapped = true;
        continue;
      }
      if (now.key === 'seen') {
        // A date field is three tab stops in one element (month, day, year):
        // Tab on the same node is not stuck until it has been round them.
        if (now.seen === stops.length - 1 && segments < 3 && await page.evaluate(`document.activeElement?.type === 'date'`)) {
          segments += 1;
          continue;
        }
        // Back to the first stop: a full round. Anything else: Tab is stuck
        // on one control, or loops inside part of the scene.
        ending = now.seen === 0 ? 'cycle' : now.seen === stops.length - 1 ? 'stuck' : 'loop';
        break;
      }
      await settle(page, { ms: 0, timeout: 1500 });
      segments = 0;
      stops.push({ ...now, after: await boxPixels(page, now.box) });
    }
    await page.evaluate(`(document.activeElement?.blur(), true)`);
    await settle(page, { ms: WAIT_MS, timeout: 1500 });
    for (const [i, stop] of stops.entries()) {
      const before = await boxPixels(page, await unfocusedBox(page, i));
      Object.assign(stop, focusChange(before, stop.after));
    }
  } finally {
    await page.evaluate(`(window.__a11yStart?.isConnected && window.__a11yStart.focus(), true)`);
    await page.setReducedMotion(baseline);
  }
  const entry = {
    // How many controls Tab could reach (in the open modal, if any).
    controls: await page.evaluate(`${CONTROLS}.length`),
    ending,
    leavesPage: wrapped,
    trap: ending === 'stuck' || ending === 'loop' || ending === 'limit',
    stops: stops.map((s) => ({
      name: s.name, inModal: s.inModal, focusVisible: s.visibleMatch, obscured: s.obscured, under: s.under,
      changed: s.changed, ring: s.ring, indicator: verdict(s, s.size),
    })),
  };
  report.scene(scene, { focus: entry });
  return entry;
}
