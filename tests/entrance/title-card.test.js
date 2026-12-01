// The S01 title card: its copy against the spec, each line once, both
// choices (audio or none), focus and keys, reduced motion, and Leave.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY } from '../../src/entrance/copy.js';
import { createGiftOpener } from '../../src/entrance/gift.js';
import { mountGiftFlow } from '../../src/share/gift-flow.js';
import { forAll } from '../share/pbt.js';
import { CONTENT_NOTE } from '../../src/settings/panel.js';
import { button, createFakeDocument, find, focusables, spokenText, walk } from '../share/fake-dom.js';
import { flush, setup } from './setup.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const card = () => find(doc.body, (n) => n.className === 'en-title');
const LINES = ['TXT_ENTRY_01', 'TXT_ENTRY_02', 'TXT_ENTRY_03', 'BTN_ENTRY_01', 'TXT_ENTRY_04', 'BTN_ENTRY_02', 'BTN_ENTRY_03'];

test('every line of the title copy shows on the card', () => {
  const t = setup();
  t.scene.showTitle();
  const texts = [...walk(card())].filter((n) => n.children.every((c) => !c.tagName)).map((n) => n.textContent);
  for (const id of LINES) assert.ok(texts.includes(COPY[id]), `${id} shows`);
  assert.ok(texts.includes(CONTENT_NOTE));
  assert.equal(find(card(), (n) => n.tagName === 'H2').textContent, COPY.TXT_ENTRY_02, 'the title names the card');
});

test('each line is spoken once; the printed running head is hidden', () => {
  const t = setup();
  t.scene.showTitle();
  const spoken = spokenText(card());
  for (const text of [...LINES.map((id) => COPY[id]), CONTENT_NOTE]) {
    assert.equal(spoken.split(text).length, 2, `once: ${text}`);
  }
  const head = find(card(), (n) => n.className === 'en-head');
  assert.equal(head.getAttribute('aria-hidden'), 'true');
  assert.ok(!spoken.includes('PAST 4'));
});

test('Enter the Room starts audio inside its own click', () => {
  const t = setup();
  t.scene.showTitle();
  assert.equal(t.contexts.length, 0, 'no audio before the click');
  button(doc.body, COPY.BTN_ENTRY_01).click();
  assert.equal(t.contexts.length, 1, 'created during the click');
  assert.equal(t.director.unlocked, true);
  assert.equal(t.settings.soundOn, true);
});

test('Continue Muted never creates an audio context', async () => {
  const t = setup({ savedMuted: false });
  t.scene.showTitle();
  button(doc.body, COPY.BTN_ENTRY_02).click();
  t.loop.advance(12000);
  await flush();
  assert.equal(t.contexts.length, 0);
  assert.equal(t.settings.values.muted, true);
  assert.equal(t.experience.state.name, 'WORDS_APPEARING', 'the same pass, muted');
});

test('keyboard: Enter is focused first, then Continue Muted; the helper describes Enter', () => {
  const t = setup();
  t.scene.showTitle();
  const enter = button(doc.body, COPY.BTN_ENTRY_01);
  const muted = button(doc.body, COPY.BTN_ENTRY_02);
  assert.equal(doc.activeElement, enter);
  const gift = button(doc.body, COPY.BTN_ENTRY_03);
  assert.deepEqual(focusables(card()), [enter, muted, gift], 'tab order: Enter, Continue Muted, then the gift');
  for (const b of [enter, muted, gift]) assert.equal(b.type, 'button', 'real buttons');
  const helper = find(card(), (n) => n.id === enter.getAttribute('aria-describedby'));
  assert.equal(helper.textContent, COPY.TXT_ENTRY_04);
  // A key press on a focused button is a click: the pressed one keeps focus.
  muted.focus();
  muted.click();
  assert.equal(doc.activeElement, muted);
  assert.equal(enter.getAttribute('aria-disabled'), 'true');
  assert.equal(muted.getAttribute('aria-disabled'), 'true');
  assert.equal(gift.getAttribute('aria-disabled'), 'true');
});

test('pressing Enter sets aria-disabled on all three buttons and keeps Enter focused', () => {
  const t = setup();
  t.scene.showTitle();
  const enter = button(doc.body, COPY.BTN_ENTRY_01);
  enter.click();
  for (const text of [COPY.BTN_ENTRY_01, COPY.BTN_ENTRY_02, COPY.BTN_ENTRY_03]) {
    assert.equal(button(doc.body, text).getAttribute('aria-disabled'), 'true', text);
  }
  assert.equal(doc.activeElement, enter);
});

test('the gift button calls onGift only: nothing leaves, nothing is disabled, no choice is made', () => {
  const opened = [];
  const t = setup({ mountGift: (o) => opened.push(o), reportGift: (e) => { throw e; } });
  globalThis.location = { href: 'https://dial.test/?x=1' };
  try {
    t.scene.showTitle();
    const gift = button(doc.body, COPY.BTN_ENTRY_03);
    gift.click();
    assert.equal(opened.length, 1);
    assert.equal(card().dataset.leaving, undefined);
    for (const text of [COPY.BTN_ENTRY_01, COPY.BTN_ENTRY_02, COPY.BTN_ENTRY_03]) {
      assert.equal(button(doc.body, text).getAttribute('aria-disabled'), null, text);
    }
    assert.equal(t.experience.state.name, 'ENTRY');
    assert.equal(t.contexts.length, 0, 'no audio');
  } finally {
    delete globalThis.location;
  }
});

test('Feature: birthday-gift, Property 11: Repeated Gift_Action activation never produces more than one Gift_Flow', () => {
  globalThis.document = createFakeDocument({ animations: true });
  globalThis.location = { href: 'https://dial.test/' };
  try {
    forAll('repeated gift clicks', 200, (r) => Array.from({ length: r.int(1, 40) }, () => r.pick(['click', 'click', 'close', 'finish'])), (ops) => {
      globalThis.document = createFakeDocument({ animations: true });
      const body = globalThis.document.body;
      const dialogs = () => [...walk(body)].filter((n) => n.tagName === 'DIALOG').length;
      const onGift = createGiftOpener({
        reduced: () => false, focusBack() {},
        mount: (o) => mountGiftFlow({ ...o, navigator: {}, art: '/art/' }),
      });
      for (const op of ops) {
        if (op === 'click') onGift();
        else if (op === 'close') find(body, (n) => n.tagName === 'BUTTON' && n.textContent === 'Close')?.click();
        else for (const a of globalThis.document.running.splice(0)) a.finish();
        assert.ok(dialogs() <= 1, `at most one dialog after ${op}`);
      }
    });
  } finally {
    delete globalThis.location;
  }
});

test('Escape on the title card does nothing: there is nothing to skip yet', () => {
  const t = setup();
  t.scene.showTitle();
  const event = t.keys.press('Escape');
  assert.equal(event.defaultPrevented, false);
  assert.equal(t.experience.state.name, 'ENTRY');
  assert.ok(card());
});

test('motion: the card says which it is, and follows a change while it is up', () => {
  const full = setup();
  full.scene.showTitle();
  assert.equal(card().dataset.motion, 'full');
  full.scene.titleCard.setReduced(true);
  assert.equal(card().dataset.motion, 'reduced', 'Reduce Motion stills the grain at once');
  doc = globalThis.document = createFakeDocument();
  const reduced = setup({ reduced: true });
  reduced.scene.showTitle();
  assert.equal(card().dataset.motion, 'reduced');
});

test('the stylesheet stills the grain and the arrival when motion is reduced', () => {
  const css = readFileSync(new URL('../../app/main/title-card.css', import.meta.url), 'utf8');
  const animated = css.match(/^[^{}\n]*\{[^}]*animation:[^}]*\}/gm);
  assert.ok(animated.length >= 3);
  for (const rule of animated) assert.match(rule, /\[data-motion="full"\]/, `full motion only: ${rule.split('{')[0]}`);
  assert.match(css, /steps\(1\)/, 'grain changes in steps, not a smooth crawl');
});

// The machine's way back to ENTRY from S02 (coward branch) and S09 (exit).
const LEAVE_FROM = { S02: ['NO', 'LEAVE'], S09: ['YES', 'EXIT', 'LEAVE'] };

for (const [scene, events] of Object.entries(LEAVE_FROM)) test(`Leave the Room from ${scene} returns to one fresh card, Enter focused`, () => {
  const t = setup();
  t.scene.showTitle();
  button(doc.body, COPY.BTN_ENTRY_01).click();
  t.loop.advance(800);
  t.scene.skip();
  for (const type of events) t.experience.send({ type });
  assert.equal(t.experience.state.name, 'ENTRY', `${scene} Leave goes to ENTRY`);
  t.scene.showTitle();
  const cards = [...walk(doc.body)].filter((n) => n.className === 'en-title');
  assert.equal(cards.length, 1, 'one title card');
  assert.equal(cards[0].dataset.leaving, undefined, 'a fresh card');
  const enter = button(doc.body, COPY.BTN_ENTRY_01);
  assert.equal(enter.getAttribute('aria-disabled'), null);
  assert.equal(doc.activeElement, enter);
  enter.click();
  assert.equal(t.experience.state.name, 'ROOM_ENTERING');
});
