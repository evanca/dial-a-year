// Game-specific helpers shared by the browser suites: what the dial shows,
// and the moves that get from one scene to the next.
import assert from 'node:assert/strict';

export const GAME = '/?quality=low';

// The game with its ambient lightning held dark, so no run depends on when
// a flash lands: __lightning.preview(0) freezes the flash channel at 0 (the
// flash timer still runs but draws nothing). The haunts have no such hook
// outside review links (?haunt= also skips S01–S02, dare-entry.js), so they
// stay on; they only move 3D props and never touch the page's DOM, and they
// start only after 8 s with no input, which this run rarely leaves.
// `query` is more of the search string, e.g. '&year=1985'.
export async function openGame(page, query = '', options = {}) {
  await page.open(`${GAME}${query}`, options);
  await page.waitFor(`window.__lightning`, { timeout: 60_000, what: 'the lightning hook' });
  await page.evaluate(`(window.__lightning.preview(0), true)`);
}
export const CALL_CARD = 'dialog.share-dialog--call[open]';
export const PRIMARY = 'dialog[open] .ex-btn--primary';
export const SECONDARY = 'dialog[open] .ex-btn:not(.ex-btn--primary)';

// The dial panel as the player sees it.
export const readDial = (page) => page.evaluate(`(() => {
  const whisper = document.querySelector('.whisper');
  return {
    digits: [...document.querySelectorAll('#year-buffer span')].map((s) => s.textContent).join(''),
    status: document.getElementById('dial-status').textContent,
    line: whisper.hidden ? '' : whisper.textContent,
  };
})()`);

export const waitDial = (page) => page.waitFor(
  `window.__call.experience.state.name === 'PHONE_READY' && !document.getElementById('dial-panel').hidden`,
  { timeout: 30_000, what: 'the dial panel' },
);

// Number keys, as on a keyboard: each digit rides the wheel back first.
export async function dialKeys(page, digits) {
  await page.type(digits);
  await page.waitFor(`[...document.querySelectorAll('#year-buffer span')].map((s) => s.textContent).join('') === ${JSON.stringify(digits)}`,
    { what: `the buffer to read ${digits}` });
}

// The typed field: open it if needed, replace its text, submit with Enter.
export async function dialTyped(page, year) {
  if (await page.evaluate(`document.getElementById('type-form').hidden`)) await page.click('#type-toggle');
  await page.evaluate(`document.getElementById('type-input').select()`);
  await page.type(year);
  await page.press('Enter');
}

// The Operator's rejection line shows, then the dial settles back.
// `lines`: the texts any one of which may show (a slot's takes).
export async function expectRejected(page, lines) {
  // One check for all three: the hint shows only while the reaction runs.
  await page.waitFor(`${JSON.stringify(lines)}.includes(document.querySelector('.whisper').textContent)
    && !document.querySelector('.whisper').hidden
    && document.getElementById('dial-status').textContent === 'Choose a year from 1940 to 2025.'
    && window.__call.experience.state.name === 'PHONE_READY'`,
  { what: `one of the lines ${JSON.stringify(lines)} with the range hint, back at the phone` });
  await page.waitFor(`document.getElementById('dial-status').textContent === ''`, { what: 'the rejection to settle' });
}

export async function openWarning(page, year) {
  await page.click('#dial-clear');
  await dialKeys(page, year);
  await page.waitFor(`document.querySelector(${JSON.stringify(CALL_CARD)})`, { what: 'the final warning' });
  assert.match(await page.text(CALL_CARD), new RegExp(`OUTGOING TRANSMISSION\\s*${year}`));
}

// From the dial to the caller's question for `year`.
export async function callYear(page, year, { beforeSkip = async () => {} } = {}) {
  await openWarning(page, year);
  await page.clickUntil(PRIMARY, `window.__call.experience.state.name === 'CALL_CONNECTING'`);
  await beforeSkip();
  await page.click('.cl-skip');
  await page.waitState('CALLER_PROMPT');
  await page.waitFor(`document.querySelector(${JSON.stringify(PRIMARY)})?.disabled === false`, { what: 'the question buttons' });
}

// The chosen branch into the tunnel. `wait`: no press at all; the lines,
// the chuckle and the room stretch play and move on by themselves,
// and once the card has closed focus stays on Skip
// the whole way, never on a button that is gone. Otherwise Skip cuts the
// lines short.
export async function chooseAndTravel(page, { wait = false } = {}) {
  await page.clickUntil({ name: 'I am the chosen one!' }, `window.__call.experience.state.name === 'CHOSEN_CONFIRMED'`);
  await watchTunnel(page);
  if (!wait) {
    await page.click('.cl-skip');
    await page.waitState('TIME_TUNNEL');
    return;
  }
  await page.waitFor(`document.activeElement?.classList.contains('cl-skip')`, { what: 'focus on Skip in the chosen lines' });
  await page.evaluate(`(() => {
    const seen = (window.__chosenFocus = new Set());
    const look = () => {
      if (window.__call.experience.state.name !== 'CHOSEN_CONFIRMED') return clearInterval(timer);
      seen.add(document.activeElement?.className || document.activeElement?.tagName);
      if ([...document.querySelectorAll('button')].some((b) => b.textContent === 'Continue the call')) seen.add('Continue the call');
    };
    const timer = setInterval(look, 50);
    look();
    return true;
  })()`);
  // The whisper is text on the room's TV: on its glass in 3D, or, when the
  // TV is off camera or too small, in a box of its own in the reading face,
  // over nothing the player needs.
  await page.waitFor(`document.body.dataset.tvLine`, { timeout: 30_000, what: "the whisper's line on the TV" });
  const tv = await page.evaluate(`(() => {
    const where = document.body.dataset.tvLine;
    const line = document.querySelector('.tv-line');
    if (where === 'glass') return { where, hidden: line.hidden };
    const box = line.getBoundingClientRect();
    const hit = (el) => {
      const r = el?.getBoundingClientRect();
      return Boolean(r && r.width && box.left < r.right && r.left < box.right && box.top < r.bottom && r.top < box.bottom);
    };
    return {
      where, text: line.textContent, size: parseFloat(getComputedStyle(line).fontSize),
      inView: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      overControls: [...document.querySelectorAll('.cl-skip, .utility-cluster')].some(hit),
    };
  })()`);
  if (tv.where === 'glass') assert.ok(tv.hidden, 'on the glass, no second line in the page');
  else {
    assert.ok(tv.text.length > 0, 'the TV line has words');
    assert.ok(tv.size >= 16, `TV line at ${tv.size}px`);
    assert.ok(tv.inView && !tv.overControls, 'the TV line is on screen and clear of the controls');
  }
  await page.waitState('TIME_TUNNEL', { timeout: 40_000 });
  assert.deepEqual(await page.evaluate(`[...window.__chosenFocus]`), ['cl-skip'], 'focus on Skip through the lines and the stretch');
}

// Records the tunnel's first picture before it mounts. The tunnel marks
// `data-tier` with its WebGL tier, or `fallback` for the still card; later
// marks are the frame-rate watchdog stepping down, which in software WebGL
// soon gives up on the vortex too, so only the first mark tells what the
// tunnel chose to draw.
export function watchTunnel(page) {
  return page.evaluate(`(() => {
    window.__tunnelTiers = [];
    new MutationObserver(() => {
      const tier = document.querySelector('.tn-root')?.dataset.tier;
      const log = window.__tunnelTiers;
      if (tier && log.at(-1) !== tier) log.push(tier);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-tier'] });
    return true;
  })()`);
}

// What the tunnel drew first, once it plays: the WebGL vortex or the still card.
export async function tunnelView(page) {
  await page.waitFor(`document.querySelector('.tn-root')?.dataset.tunnel === 'playing'`,
    { timeout: 120_000, what: 'the tunnel to play' });
  const first = await page.evaluate(`window.__tunnelTiers[0]`);
  return first === 'fallback' ? 'still card' : `vortex (${first})`;
}

export async function skipTravel(page, year) {
  await page.click('.tn-skip');
  await page.waitState('YEAR_BOARD', { timeout: 60_000 });
  assert.equal(await page.text('#board-title'), `${year} board`);
}

export async function openExit(page) {
  await page.clickUntil('#exit-open', `window.__call.experience.state.name === 'EXIT_PROMPT'`);
  await page.waitFor(`document.querySelector('dialog[open] .ex-btn')`, { what: 'the exit dialog' });
}

export async function expectButtons(page, selector, names) {
  assert.deepEqual(await page.waitButtons(selector, names), names);
}

// Focus moves after the scene's own transition, which software WebGL slows.
// `timeout` is for moves timed on a cue timeline (see board.mjs, S09).
export async function expectFocus(page, check, what, { timeout = 10_000 } = {}) {
  try {
    await page.waitFor(`(() => { const n = document.activeElement; return ${check}; })()`, { timeout });
  } catch {
    assert.fail(`expected focus on ${what}, found ${JSON.stringify(await page.focused())}`);
  }
}

export const focusInDial = `document.getElementById('dial-panel').contains(n) || n.id === 'view-toggle'`;
