// Zoom and reflow for one scene (WCAG 1.4.4, 1.4.10): the same page at a
// 320 CSS px wide viewport (what 400% zoom gives on a 1280 px window) and at
// 200% zoom of a 1280×800 desktop (640×400 CSS px at device scale 2). Each
// view records horizontal scrolling, controls that cannot be brought on
// screen, controls that overlap, and text cut off by an overflow box, and
// saves a JPEG as evidence.
import { CONTROLS, NAME, settle } from './audit.mjs';
import { saveJpeg } from './shots.mjs';

export const VIEWS = [
  { name: '320', width: 320, height: 640, deviceScaleFactor: 2 },
  { name: 'zoom200', width: 640, height: 400, deviceScaleFactor: 2 },
];

// Overlap is checked between controls that scroll together; a fixed
// control over scrolling content is checked the way focus would meet it:
// each control scrolled into view must not be hidden under another.
export const PROBE = `(() => {
  const W = innerWidth, H = innerHeight, name = ${NAME};
  const issues = [];
  const doc = document.scrollingElement;
  if (doc.scrollWidth > W + 1) issues.push('horizontal scroll: page is ' + doc.scrollWidth + ' px wide');
  const modal = document.querySelector('dialog:modal');
  if (modal) {
    const r = modal.getBoundingClientRect(), cs = getComputedStyle(modal);
    if (r.top < -1 || r.bottom > H + 1 || r.left < -1 || r.right > W + 1) {
      issues.push('dialog box past the viewport: ' + name(modal) + ' at ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')
        + ' (max-height ' + cs.maxHeight + ', overflow-y ' + cs.overflowY + ')');
    }
  }
  const scrolled = [...document.querySelectorAll('*'), doc].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e, e.scrollLeft, e.scrollTop]);
  const fixed = (n) => { for (let e = n; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  const covered = (n, r) => [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]].every(([fx, fy]) => {
    const top = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
    return !(top && (n === top || n.contains(top) || top.contains(n)));
  });
  const controls = ${CONTROLS};
  for (const n of controls) {
    n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = n.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) {
      issues.push('off screen: ' + name(n) + ' at ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
    } else if (covered(n, r)) {
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      issues.push('hidden when scrolled to: ' + name(n) + ' under ' + (top ? name(top) : 'nothing'));
    }
  }
  for (const [e, x, y] of scrolled) e.scrollTo(x, y);
  for (const e of document.querySelectorAll('*')) if (!scrolled.some(([s]) => s === e) && (e.scrollTop || e.scrollLeft)) e.scrollTo(0, 0);
  // A box is what shows: cut to the overflow boxes it sits in (a card
  // scrolled out of a collage is not under the header).
  const shown = (n) => {
    let { left, top, right, bottom } = n.getBoundingClientRect();
    for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect();
      left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const boxes = controls.map((n) => [n, shown(n), fixed(n)]).filter(([, r]) => r.width >= 1 && r.height >= 1);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, ra, fa] = boxes[i], [b, rb, fb] = boxes[j];
      if (a.contains(b) || b.contains(a) || fa !== fb) continue;
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) issues.push('overlap: ' + name(a) + ' and ' + name(b));
    }
  }
  const scope = document.querySelector('dialog:modal') ?? document.body;
  // Text (and the dial's year slots, empty until dialled) a control sits
  // on. Air text takes no pointer, so the hit test finds what covers it.
  const clippedAway = (n, x, y) => {
    for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect();
      if (x < c.left || x > c.right || y < c.top || y > c.bottom) return true;
    }
    return false;
  };
  const isControl = (e) => Boolean(e) && controls.some((c) => c === e || c.contains(e));
  for (const n of scope.querySelectorAll('*')) {
    if (isControl(n) || n.closest('[aria-hidden="true"]:not(.air-glyphs), .obj-back')) continue;
    if (!n.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const own = [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || n.matches('#year-buffer > span');
    const r = n.getBoundingClientRect();
    if (!own || r.width <= 2 || r.height <= 2 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    // Text scrolled out of its own scroll box (a list in a fieldset) is not
    // on screen, so what lies under that spot says nothing about it.
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (clippedAway(n, cx, cy)) continue;
    const top = document.elementFromPoint(Math.min(W - 1, Math.max(0, cx)), Math.min(H - 1, Math.max(0, cy)));
    if (isControl(top) && !n.contains(top)) issues.push('covered by a control: ' + name(n) + ' under ' + name(top));
  }
  for (const n of scope.querySelectorAll('*')) {
    if (!n.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || n.closest('[aria-hidden="true"]')) continue;
    const text = [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
    if (!text) continue;
    const box = n.getBoundingClientRect();
    if (box.width <= 2 || box.height <= 2) continue; // visually hidden, for screen readers
    const cs = getComputedStyle(n);
    const cutX = /hidden|clip/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 1;
    const cutY = /hidden|clip/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1;
    if (cutX || cutY) issues.push('text cut off: ' + name(n) + (cutX ? ' (width)' : ' (height)'));
  }
  return [...new Set(issues)].slice(0, 40);
})()`;

// WCAG 1.4.12 Text Spacing: the spacing the criterion names, forced on
// every element, must lose no text (cut off by an overflow box) and push
// no control off screen or under another.
const SPACING = `*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important}p{margin-bottom:2em !important}`;

export async function reflow(page, report, scene, file, { restore = { width: 800, height: 560 } } = {}) {
  const views = {};
  try {
    for (const view of VIEWS) {
      const { name, ...metrics } = view;
      await page.send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false });
      await settle(page, { ms: 1200 });
      const issues = await page.evaluate(PROBE);
      const shot = await saveJpeg(page, report.shot(`${file}-${name}.jpg`));
      views[name] = { issues, shot };
    }
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await page.evaluate(`(() => { const s = new CSSStyleSheet(); s.replaceSync(${JSON.stringify(SPACING)}); window.__spacing = s; document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; dispatchEvent(new Event('resize')); })()`);
    await settle(page, { ms: 800 });
    views.spacing = { issues: await page.evaluate(PROBE), shot: await saveJpeg(page, report.shot(`${file}-spacing.jpg`)) };
  } finally {
    await page.evaluate(`document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== window.__spacing)`);
    await page.send('Emulation.setDeviceMetricsOverride', { ...restore, deviceScaleFactor: 1, mobile: false });
    await settle(page, { ms: 800 });
  }
  report.scene(scene, { reflow: views });
  return views;
}
