// One scene's automatic checks: axe-core, the text
// contrast axe could not decide (measured from pixels), and every control
// under 24×24 CSS px (WCAG 2.5.8).
import { writeFileSync } from 'node:fs';
import { runAxe } from '../../../tools/browser/axe.mjs';
import { textContrast } from '../../../tools/browser/pixels.mjs';
import { boxPixels } from './shots.mjs';

// In-page: the controls a player can reach, inside the open modal if any.
export const CONTROLS = `(() => {
  const SELECTOR = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=slider], [tabindex]:not([tabindex="-1"])';
  const scope = document.querySelector('dialog:modal') ?? document;
  return [...scope.querySelectorAll(SELECTOR)].filter((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    && !n.closest('[inert], [aria-hidden="true"]') && !n.disabled);
})()`;

export const NAME = `((n) => n.tagName.toLowerCase() + (n.id ? '#' + n.id : '')
  + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')
  + ((n.getAttribute('aria-label') || n.textContent || '').trim() ? ' "' + (n.getAttribute('aria-label') || n.textContent).trim().replace(/\\s+/g, ' ').slice(0, 40) + '"' : ''))`;

// Waits out the scene's fades and moves (infinite loops excepted).
export async function settle(page, { ms = 700, timeout = 8000 } = {}) {
  await page.sleep(ms);
  await page.waitFor(`document.getAnimations().every((a) => a.playState !== 'running'
    || !Number.isFinite(a.effect?.getComputedTiming().endTime))`, { timeout }).catch(() => {});
}

// Text axe left undecided: the line boxes of the element's own text are
// found, all its text is made transparent, the boxes are shot, and the text
// colour is checked against the background pixels under it. A text shadow
// stays: a dark halo round light letters is part of what they are read
// against. Text clipped to nothing (visually hidden labels) is skipped.
const HIDE_PROPS = ['color', '-webkit-text-fill-color'];

// `shot(suffix)` names a crop file for this scene.
async function measureContrast(page, selectors, shot) {
  const out = [];
  for (const selector of selectors) {
    const info = await page.evaluate(`(() => {
      const n = document.querySelector(${JSON.stringify(selector)});
      if (!n) return null;
      const modal = document.querySelector('dialog:modal');
      if (modal && !modal.contains(n)) return { skipped: 'behind the open dialog', text: n.textContent.trim().slice(0, 40) };
      const rects = [];
      for (const c of n.childNodes) {
        if (c.nodeType !== 3 || !c.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(c);
        // Only line boxes wholly on screen: past the edge a shot is black.
        for (const r of range.getClientRects()) {
          if (r.width >= 2 && r.height >= 4 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) {
            rects.push({ x: r.left, y: r.top, width: r.width, height: r.height });
          }
        }
      }
      const cs = getComputedStyle(n);
      const rgb = cs.color.match(/[\\d.]+/g).slice(0, 3).map(Number);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const text = n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40);
      if (!rects.length) return { skipped: 'no text box wholly on screen', text };
      const saved = [n, ...n.querySelectorAll('*')].map((e) => [e, ${JSON.stringify(HIDE_PROPS)}.map((p) => [p, e.style.getPropertyValue(p), e.style.getPropertyPriority(p)])]);
      window.__a11yText = saved;
      for (const [e] of saved) {
        e.style.setProperty('color', 'transparent', 'important');
        e.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
      }
      return { rects: rects.slice(0, 3), rgb, large, text };
    })()`);
    if (!info) continue;
    if (info.skipped) {
      out.push({ selector, text: info.text, skipped: info.skipped });
      continue;
    }
    const ratios = [];
    try {
      // The middle of the line box, where the glyphs are: a line box's
      // corners can reach past a rotated paper onto the cork.
      const inner = ({ x, y, width, height }) => ({ x: x + width * 0.04, y: y + height * 0.2, width: width * 0.92, height: height * 0.6 });
      for (const rect of info.rects) ratios.push(textContrast(await boxPixels(page, inner(rect)), info.rgb));
    } finally {
      await page.evaluate(`(() => {
        for (const [e, props] of window.__a11yText ?? []) {
          for (const [p, v, prio] of props) v ? e.style.setProperty(p, v, prio) : e.style.removeProperty(p);
        }
        return true;
      })()`);
    }
    const ratio = Math.min(...ratios);
    const needed = info.large ? 3 : 4.5;
    const entry = { selector, text: info.text, ratio, needed, pass: ratio >= needed };
    // A failure keeps a crop of the text as it shows, for a person to judge.
    if (!entry.pass) {
      const r = info.rects[0];
      const clip = { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 16), width: r.width + 32, height: r.height + 32, scale: 2 };
      const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 85, clip });
      entry.crop = shot(`contrast-${out.length}.jpg`);
      writeFileSync(entry.crop, Buffer.from(data, 'base64'));
    }
    out.push(entry);
  }
  return out;
}

async function smallTargets(page) {
  return page.evaluate(`${CONTROLS}.map((n) => [n, n.getBoundingClientRect()])
    .filter(([n, r]) => (r.width < 24 || r.height < 24) && !(n.tagName === 'A' && n.closest('p, li')))
    .map(([n, r]) => ${NAME}(n) + ' ' + Math.round(r.width) + '×' + Math.round(r.height))`);
}

export async function audit(page, report, scene, { contrastLimit = 24 } = {}) {
  await settle(page);
  const { violations, contrastUnsure } = await runAxe(page);
  const stem = scene.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  const contrast = await measureContrast(page, contrastUnsure.slice(0, contrastLimit), (suffix) => report.shot(`${stem}-${suffix}`));
  const entry = {
    state: await page.evaluate(`(window.__call ?? window.__fallback)?.experience.state.name ?? window.__experience?.state.name ?? null`),
    violations,
    contrastMeasured: contrast,
    contrastUnmeasured: Math.max(0, contrastUnsure.length - contrastLimit),
    smallTargets: await smallTargets(page),
  };
  report.scene(scene, entry);
  return entry;
}
