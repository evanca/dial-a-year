// On the dare ticket: each line once on screen (the question floats in
// the air, so the ticket's title only names the dialog), and no frame of the
// coward switch shows an empty ticket.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createAirText } from '../../src/air-text/index.js';
import { COPY, WORDS } from '../../src/dare/copy.js';
import { mountDare } from '../../src/dare/dialog.js';
import { GUARD_MS } from '../../src/dare/timing.js';
import { button, byId, createFakeDocument, find, walk } from '../share/fake-dom.js';

let doc;
let clock;
beforeEach(() => {
  doc = globalThis.document = createFakeDocument({ animations: true });
  clock = 0;
});
afterEach(() => delete globalThis.document);

function open({ withWords = true, reduced = false } = {}) {
  const air = createAirText({ schedule: () => () => {}, now: () => clock });
  doc.body.append(air.layer);
  const words = withWords ? air.show(WORDS, { id: 'dare-words', manual: true, instant: true }) : null;
  const dare = mountDare({ onChoice() {}, now: () => clock, air, words, reduced });
  dare.open();
  clock += GUARD_MS;
  return { dare, node: dare.node };
}

// What a sighted player can read: text not under `hidden`, nor in the
// air's screen-reader mirror (the glyphs beside it carry the same words).
function onScreen(root) {
  const out = [];
  (function visit(node) {
    if (node.hidden || node.className?.includes?.('air-mirror')) return;
    for (const child of node.children ?? []) {
      if (typeof child.value === 'string') out.push(child.value);
      else visit(child);
    }
  })(root);
  return out.join('').replace(/\s+/g, ' ');
}
const times = (text, part) => text.toLowerCase().split(part.toLowerCase()).length - 1;
const ticket = (node) => find(node, (n) => n.className === 'dr-ticket');
const opacityEnd = (a) => a.frames.at(-1).opacity;

test('the question floats once: the ticket title is hidden but still names the dialog', () => {
  const { node } = open();
  const title = node.getAttribute('aria-labelledby') && byId(node, node.getAttribute('aria-labelledby'));
  assert.equal(title.textContent, COPY.TXT_DARE_01, 'screen readers hear the question as the name');
  assert.equal(title.hidden, true, 'not drawn on the ticket');
  assert.equal(times(onScreen(ticket(node)), 'call the past'), 0, 'the ticket never repeats it');
  const glyphs = find(node, (n) => n.className === 'air-glyphs');
  assert.equal(times(onScreen(glyphs).replace(/ /g, ''), 'callthepast'), 1, 'the air says it once');
});

test('without words in the air, the ticket shows its own title', () => {
  const { node } = open({ withWords: false });
  const title = byId(node, node.getAttribute('aria-labelledby'));
  assert.equal(title.hidden, false);
  assert.equal(times(onScreen(node), COPY.TXT_DARE_01), 1);
});

test('back from the coward branch, the title stays hidden while the words return', () => {
  const { dare, node } = open();
  dare.beginCoward();
  dare.showCowardChoices();
  dare.backToDare();
  const title = byId(node, node.getAttribute('aria-labelledby'));
  assert.equal(title.textContent, COPY.TXT_DARE_01);
  assert.equal(title.hidden, true);
});

for (const reduced of [false, true]) {
  test(`coward switch${reduced ? ' (reduced motion)' : ''}: the ticket is never empty`, () => {
    const { dare, node } = open({ reduced });
    const content = find(node, (n) => n.className === 'dr-content');
    dare.beginCoward();
    const out = doc.running.filter((a) => a.node === content).at(-1);
    assert.ok(opacityEnd(out) > 0, `the dare's text steps back, never gone: ${opacityEnd(out)}`);
    assert.ok(onScreen(content).includes(COPY.TXT_DARE_02));

    dare.showCowardChoices();
    const ghost = find(ticket(node), (n) => n.className?.includes('dr-ghost'));
    assert.ok(ghost, 'the old face lies over the new one');
    assert.equal(ghost.getAttribute('aria-hidden'), 'true');
    assert.ok(onScreen(ghost).includes(COPY.TXT_DARE_02));
    assert.ok(onScreen(ghost).includes(COPY.BTN_DARE_01));
    assert.equal([...walk(ghost)].some((n) => n.tagName === 'BUTTON' || n.id), false, 'decoration: no buttons, no ids');

    const ghostFade = doc.running.filter((a) => a.node === ghost).at(-1);
    const fadeIn = doc.running.filter((a) => a.node === content).at(-1);
    assert.equal(ghostFade.frames[0].opacity, opacityEnd(out), 'the ghost starts where the text stood');
    assert.equal(ghostFade.options.duration, fadeIn.options.duration, 'one cross-fade');
    for (let k = 0; k <= 10; k++) {
      const at = k / 10;
      const lerp = (a) => a.frames[0].opacity + (opacityEnd(a) - a.frames[0].opacity) * at;
      assert.ok(lerp(ghostFade) + lerp(fadeIn) >= 0.5, `ink on the ticket at ${at}`);
    }
    ghostFade.finish();
    assert.equal(ghost.isConnected, false, 'the ghost goes when its fade ends');
    assert.ok(onScreen(content).includes(COPY.TXT_COWARD_02));
    assert.ok(button(node, COPY.BTN_COWARD_01));
  });
}
