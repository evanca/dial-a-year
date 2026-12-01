// Page helpers for the browser tests: open the game fresh, wait on a page
// condition, and drive it the way a player does, with trusted mouse and key
// events (they count as user gestures, so audio unlocks as it would).
import { keyEvents } from './keys.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The 3D room holds the main thread for about two minutes on load in
// software WebGL (SwiftShader), so the first wait is long.
const LOAD_TIMEOUT_MS = 420_000;

// The first visible, enabled, not inert match: a CSS selector, or
// { name } for a button by its text or aria-label.
function finder(target) {
  const all = typeof target === 'string'
    ? `[...document.querySelectorAll(${JSON.stringify(target)})]`
    : `[...document.querySelectorAll('button, a, [role=button]')].filter((n) =>
        (n.getAttribute('aria-label') || n.textContent).trim().replace(/\\s+/g, ' ') === ${JSON.stringify(target.name)})`;
  return `${all}.find((n) => n.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })
    && !n.disabled && n.getAttribute('aria-disabled') !== 'true' && !n.closest('[inert]'))`;
}

export function createPage({ send, on, problems }, origin) {
  async function evaluate(expression) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    });
    if (exceptionDetails) throw new Error(`evaluate: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result?.value;
  }

  async function waitFor(expression, { timeout = 20_000, what = expression } = {}) {
    const end = Date.now() + timeout;
    for (;;) {
      const value = await evaluate(`(() => { try { return ${expression}; } catch { return false; } })()`);
      if (value) return value;
      if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
      await sleep(100);
    }
  }

  // Fresh profile state per load: no storage carried over, the chosen
  // motion preference, a small window (software WebGL cost grows with
  // pixels), and no web fonts (the page waits at most 3 s for them;
  // blocking keeps runs offline-safe). Headless Chrome can mark a tab
  // hidden, which stops requestAnimationFrame: the tab is brought to the
  // front and kept focused.
  // `block` adds URL patterns to block (a topic file, for the data checks).
  async function open(path, { reduced = false, width = 800, height = 560, ready = 'window.__call?.experience', block = [] } = {}) {
    await send('Page.navigate', { url: 'about:blank' });
    await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    await send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*', ...block] });
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await setReducedMotion(reduced);
    await send('Page.bringToFront');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    problems.length = 0;
    const { errorText } = await send('Page.navigate', { url: `${origin}${path}` });
    if (errorText) throw new Error(`Could not load ${path}: ${errorText}`);
    await waitFor(ready, { timeout: LOAD_TIMEOUT_MS, what: `page ready (${ready})` });
    const status = await evaluate(`performance.getEntriesByType('navigation')[0]?.responseStatus ?? 0`);
    if (status >= 400) throw new Error(`Could not load ${path}: HTTP ${status}`);
  }

  const setReducedMotion = (on) => send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }],
  });

  // On a timeout the error names what was in the way: no match, or the
  // element on top of it.
  async function pointFor(target, timeout) {
    const probe = `(() => {
      const node = ${finder(target)};
      if (!node) return { why: 'no visible, enabled match' };
      node.scrollIntoView({ block: 'nearest' });
      const r = node.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && (node === top || node.contains(top))) return { x, y };
      const name = (n) => n && n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\\s+/).join('.') : '');
      return { why: 'covered by ' + (name(top) ?? 'nothing') + (top?.parentElement ? ' in ' + name(top.parentElement) : '') };
    })()`;
    try {
      return await waitFor(`(() => { const p = ${probe}; return p.why ? false : p; })()`, { timeout });
    } catch {
      const { why } = await evaluate(probe).catch(() => ({ why: 'page gone' }));
      throw new Error(`Timed out waiting for clickable ${JSON.stringify(target)}: ${why ?? 'clickable at the end'}`);
    }
  }

  // A real click at the centre of the target, once nothing covers it.
  async function click(target, { timeout } = {}) {
    const { x, y } = await pointFor(target, timeout);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
  }

  // Dialog buttons ignore presses for a short guard after they open (so a
  // held key cannot pass through), so this clicks until `until` is true.
  // Once the target is gone, locked or covered, the click was taken and
  // the scene is on its way: then it only waits.
  async function clickUntil(target, until, { timeout = 20_000 } = {}) {
    const end = Date.now() + timeout;
    await click(target, { timeout });
    for (;;) {
      try {
        return await waitFor(until, { timeout: 700 });
      } catch (error) {
        if (Date.now() > end) throw error;
      }
      const again = await pointFor(target, 0).catch(() => null);
      if (!again) return waitFor(until, { timeout: Math.max(0, end - Date.now()), what: until });
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: again.x, y: again.y, button: 'left', clickCount: 1 });
      }
    }
  }

  async function press(key, options) {
    for (const event of keyEvents(key, options)) await send('Input.dispatchKeyEvent', event);
  }

  // The same guard applies to keys (Escape on a dialog that just armed).
  async function pressUntil(key, until, { timeout = 20_000 } = {}) {
    const end = Date.now() + timeout;
    for (;;) {
      await press(key);
      try {
        return await waitFor(until, { timeout: 700 });
      } catch (error) {
        if (Date.now() > end) throw error;
      }
    }
  }

  async function type(text) {
    for (const ch of text) await press(ch);
  }

  // The experience machine's state (the app exposes it for review on
  // window.__call).
  const state = () => evaluate(`window.__call?.experience.state.name ?? null`);
  const waitState = (name, { timeout } = {}) =>
    waitFor(`window.__call?.experience.state.name === ${JSON.stringify(name)}`, { timeout, what: `state ${name}` });
  const visible = (selector) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})]
    .some((n) => n.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }))`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.trim().replace(/\\s+/g, ' ') ?? null`);
  const buttons = (selector = 'button') => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})]
    .filter((n) => n.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }))
    .map((n) => (n.getAttribute('aria-label') || n.textContent).trim().replace(/\\s+/g, ' '))`);
  // Waits until exactly these buttons match `selector` (they often fade in).
  async function waitButtons(selector, names, { timeout } = {}) {
    const end = Date.now() + (timeout ?? 15_000);
    for (;;) {
      const now = await buttons(selector);
      if (JSON.stringify(now) === JSON.stringify(names) || Date.now() > end) return now;
      await sleep(150);
    }
  }
  const focused = () => evaluate(`(() => {
    const n = document.activeElement;
    if (!n) return null;
    return { tag: n.tagName, id: n.id, name: (n.getAttribute('aria-label') || n.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60) };
  })()`);

  return {
    // clickable(target, timeout): the point a click would hit; throws, naming what is in the way.
    evaluate, waitFor, open, setReducedMotion, click, clickUntil, clickable: pointFor, press, pressUntil, type,
    state, waitState, visible, text, buttons, waitButtons, focused, problems, send, on, origin, sleep,
  };
}
