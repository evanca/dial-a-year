// The 2D year panel (src/fallback/year-form.js) judges a typed year exactly
// as the 3D dial does: for every kind of entry, the same Operator line and
// status as the dial session on the real wheel mechanism, the same holds
// and clears, and only a valid year goes on.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDialMechanism, createDialSession, REACTION_MS } from '../../src/dial/index.js';
import { COPY as ENTRY } from '../../src/entrance/copy.js';
import { COPY } from '../../src/fallback/copy.js';
import { GREETING_MS, yearForm } from '../../src/fallback/year-form.js';
import { LINES } from '../../src/scene/lines.js';
import { byId, createFakeDocument, find, focusables, spokenText } from '../share/fake-dom.js';
import { fakeTimers } from './timers.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

// What the 3D dial shows for a typed entry: its session on the real wheel.
function dialSays(text) {
  const timers = fakeTimers();
  const seen = { line: null, status: null, results: [] };
  let session;
  session = createDialSession({
    mechanism: createDialMechanism({ onDigit: (d) => session.digit(d) }),
    timers,
    view: {
      line: (cue) => (seen.line = cue),
      status: (cue) => (seen.status = cue),
      buffer() {},
      result: (r) => seen.results.push(r),
    },
  });
  session.setActive(true);
  session.typed(text.trim());
  return { seen, timers };
}

function setup() {
  const timers = fakeTimers();
  const years = [];
  const form = yearForm({ lines: LINES, timers, onYear: (y) => years.push(y) });
  doc.body.append(form.node);
  const part = (cls) => find(form.node, (n) => n.className.split(' ').includes(cls));
  const view = {
    get line() {
      return part('fb-line').hidden ? null : part('fb-line').textContent;
    },
    get status() {
      return part('fb-status').textContent;
    },
    get rangeShown() {
      return !part('fb-range').hidden;
    },
    get live() {
      return find(form.node, (n) => n.getAttribute('aria-live') === 'polite').textContent;
    },
  };
  const submit = (text) => {
    form.input.value = text;
    return part('fb-form').dispatch('submit');
  };
  return { form, timers, years, view, submit, part };
}

const ENTRIES = ['', '19', '198', '19a5', '0000', '1200', '1939', '1940', '1985', '2025', '2026', '2050', '9999', ' 1985 '];

test('every typed entry shows what the dial shows for it', () => {
  for (const text of ENTRIES) {
    const dial = dialSays(text).seen;
    const t = setup();
    t.form.show();
    const event = t.submit(text);
    assert.ok(event.defaultPrevented, 'the page never navigates');
    if (dial.line) assert.equal(t.view.line, LINES[dial.line], `line for "${text}"`);
    else assert.equal(t.view.line, COPY.OP_DIAL_01, `"${text}" leaves the greeting`);
    assert.equal(t.view.status, dial.status ? LINES[dial.status] : '', `status for "${text}"`);
    assert.equal(t.view.rangeShown, !dial.status, 'the hint gives way to the status');
    const valid = dial.results.find((r) => r.kind === 'valid');
    assert.deepEqual(t.years, valid ? [valid.year] : [], `only a valid year goes on ("${text}")`);
  }
});

test('a rejection holds for REACTION_MS, like the dial, then the hint comes back', () => {
  const t = setup();
  t.form.show();
  t.submit('1200');
  assert.equal(t.view.line, LINES.OP_OLD_01);
  assert.equal(t.view.live, LINES.OP_OLD_01, 'the Operator cue is announced');
  t.timers.advance(REACTION_MS - 1);
  assert.equal(t.view.status, LINES.TXT_RANGE_01);
  t.timers.advance(1);
  assert.equal(t.view.line, null);
  assert.equal(t.view.status, '');
  assert.equal(t.view.rangeShown, true);
  assert.equal(doc.activeElement, t.form.input, 'focus stays in the field for the next try');
});

test('a malformed entry marks the field, keeps focus, and clears on the next keystroke', () => {
  const t = setup();
  t.form.show();
  t.submit('19a5');
  assert.equal(t.view.status, LINES.TXT_INPUT_01);
  assert.equal(t.form.input.getAttribute('aria-invalid'), 'true');
  assert.equal(doc.activeElement, t.form.input);
  t.form.input.dispatch('input');
  assert.equal(t.view.status, '');
  assert.equal(t.form.input.getAttribute('aria-invalid'), null);
  t.submit('x');
  assert.equal(t.view.status, LINES.TXT_INPUT_01, 'a second bad entry is announced again');
  t.timers.advance(REACTION_MS);
  assert.equal(t.view.status, '', 'and clears by itself after REACTION_MS');
});

test('a valid year says OP_VALID_01 and takes no second entry', () => {
  const t = setup();
  t.form.show();
  t.submit('1985');
  assert.equal(t.view.line, LINES.OP_VALID_01);
  assert.deepEqual(t.years, [1985]);
  assert.equal(t.form.input.readOnly, true);
  assert.equal(t.part('fb-call').getAttribute('aria-disabled'), 'true');
  t.submit('1990');
  assert.deepEqual(t.years, [1985]);
  t.form.show();
  t.submit('1990');
  assert.deepEqual(t.years, [1985, 1990], 'a new arrival takes entries again');
});

test('arrival: the greeting for GREETING_MS, a prefill, focus in the field', () => {
  const t = setup();
  assert.equal(t.form.node.hidden, true);
  t.form.show({ prefill: 1985 });
  assert.equal(t.form.node.hidden, false);
  assert.equal(t.form.input.value, '1985');
  assert.equal(doc.activeElement, t.form.input);
  assert.equal(t.view.line, COPY.OP_DIAL_01);
  t.timers.advance(GREETING_MS);
  assert.equal(t.view.line, null);
  t.form.hide();
  assert.equal(t.form.node.hidden, true);
});

test('the room description and the dead line come first; the field is labelled and described', () => {
  const t = setup();
  const texts = t.form.node.children.map((n) => n.textContent);
  assert.equal(texts[0], ENTRY.TXT_ROOM_01);
  assert.equal(texts[1], COPY.TXT_WEBGL_01);
  const label = find(t.form.node, (n) => n.tagName === 'LABEL');
  assert.equal(label.textContent, COPY.TXT_DIAL_01);
  assert.equal(label.getAttribute('for'), t.form.input.id);
  for (const id of t.form.input.getAttribute('aria-describedby').split(' ')) assert.ok(byId(t.form.node, id), id);
  assert.equal(t.part('fb-status').getAttribute('role'), 'status');
  assert.equal(t.part('fb-line').getAttribute('aria-live'), null, 'the visible line is not live');
  assert.deepEqual(focusables(t.form.node).map((n) => n.tagName), ['INPUT', 'BUTTON'], 'field, then Call');
  assert.equal(spokenText(t.form.node).split(COPY.TXT_WEBGL_01).length, 2, 'said once');
});
