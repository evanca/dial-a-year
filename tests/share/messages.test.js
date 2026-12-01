// Birthday messages: the fixed list, id validation, the link, the
// receiver and the picker.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES, messageById } from '../../src/share/messages.js';
import { birthdayFromSearch, birthdayLink } from '../../src/share/birthday.js';
import { urlWithYear } from '../../src/share/link.js';
import { mountSharedEntry, mountSharePrompt } from '../../src/share/dialogs.js';
import { createFakeDocument, find, walk } from './fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const LINK = 'https://d.test/?year=1985';
const part = (node, className) => find(node, (n) => n.className === className);

test('the list: 10-12 lines, fixed ids, the two owner lines verbatim', () => {
  assert.ok(MESSAGES.length >= 10 && MESSAGES.length <= 12);
  assert.deepEqual(MESSAGES.map((m) => m.id), MESSAGES.map((_, i) => i + 1));
  assert.equal(new Set(MESSAGES.map((m) => m.text)).size, MESSAGES.length);
  assert.equal(messageById('1'), "It's SCARY how old you are, lol! Happy birthday!");
  assert.equal(messageById('2'), 'Only the ancient people remember this stuff... And YOUR MOM!');
  for (const { text } of MESSAGES) assert.ok(text.length <= 90, text);
});

test('ids: only plain digits on the list count; anything else is no message', () => {
  assert.equal(messageById('12'), MESSAGES[11].text);
  for (const bad of [null, undefined, '', '0', '13', '99', '01', '1e0', '-1', '1.0', ' 1', '1 ', '<b>1</b>', 'constructor', '__proto__', '1;2', '1'.repeat(500), {}, [1]]) {
    assert.equal(messageById(bad), null, String(bad));
  }
});

test('read: a good id gives its text; a bad or old id falls back silently to the plain birthday', () => {
  assert.deepEqual(birthdayFromSearch('?year=1990&for=Anna&msg=3&bday=1'), { year: 1990, name: 'Anna', message: MESSAGES[2].text });
  assert.deepEqual(birthdayFromSearch('?year=1990&msg=99&bday=1'), { year: 1990, name: null, message: null });
  assert.deepEqual(birthdayFromSearch('?year=1990&msg=%3Cscript%3E&bday=1'), { year: 1990, name: null, message: null });
  assert.equal(birthdayFromSearch('?year=1990&msg=3'), null, 'no bday=1: a plain link');
});

test('round trip: the link built from a name and an id reads back the same', () => {
  for (const { id, text } of MESSAGES) {
    const link = birthdayLink('https://d.test/x/', 1985, "Zoë O'Neil", id);
    assert.deepEqual(birthdayFromSearch(new URL(link).search), { year: 1985, name: "Zoë O'Neil", message: text });
  }
  assert.equal(birthdayLink('https://d.test/', 1985, null, 4), 'https://d.test/?year=1985&msg=4&bday=1');
  assert.equal(birthdayLink('https://d.test/', 1985, null, 77), 'https://d.test/?year=1985&bday=1', 'unknown id is not written');
  assert.equal(birthdayLink('https://d.test/', 1985, 'Anna', null), 'https://d.test/?year=1985&for=Anna&bday=1');
});

test('link length stays short, even for the longest accented name', () => {
  assert.ok(birthdayLink('https://dial-a-year.pages.dev/', 1985, 'Anna', 12).length < 80);
  assert.ok(birthdayLink('https://dial-a-year.pages.dev/', 1985, 'é'.repeat(20), 12).length < 200);
});

test('the link holds an id, never message text', () => {
  const link = birthdayLink('https://d.test/', 1985, null, 2);
  assert.ok(!decodeURIComponent(link).includes('ancient'));
});

test('another year drops the message with the rest of the birthday', () => {
  const href = 'https://d.test/?year=1985&for=Anna&msg=3&bday=1';
  assert.equal(urlWithYear(href, 1990), 'https://d.test/?year=1990');
  assert.equal(urlWithYear(href, null), 'https://d.test/');
});

test('receiver: the message is drawn once, as text, under the heading', () => {
  const birthday = birthdayFromSearch('?year=1985&for=Anna&msg=2&bday=1');
  const node = mountSharedEntry({ year: 1985, birthday, onEnter() {}, onExplore() {} });
  const lines = [...walk(node)].filter((n) => n.className === 'sd-bday-msg');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].textContent, MESSAGES[1].text);
  assert.equal(lines[0].children.length, 1, 'one text node, no markup');
  node.dispatch('cancel');
});

test('receiver: no message, no line and no gap text', () => {
  const node = mountSharedEntry({ year: 1985, birthday: { year: 1985, name: 'Anna', message: null }, onEnter() {}, onExplore() {} });
  assert.equal([...walk(node)].filter((n) => String(n.className).includes('sd-bday-msg')).length, 0);
  node.dispatch('cancel');
});

test('picker: radio slips with a label, no message first; picking one puts its id in the link', () => {
  const node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  const radios = [...walk(node)].filter((n) => n.className === 'sd-msg-radio');
  assert.equal(radios.length, MESSAGES.length + 1);
  assert.equal(radios[0].checked, true, 'No message is the default');
  assert.equal(new Set(radios.map((r) => r.name)).size, 1, 'one group: arrow keys move between them');
  const check = part(node, 'sd-bday-check');
  check.checked = true;
  check.dispatch('change');
  const field = part(node, 'sd-link');
  assert.equal(field.value, 'https://d.test/?year=1985&bday=1');
  radios[0].checked = false;
  radios[3].checked = true;
  radios[3].dispatch('change');
  assert.equal(field.value, 'https://d.test/?year=1985&msg=3&bday=1');
  check.checked = false;
  check.dispatch('change');
  assert.equal(field.value, LINK, 'unticked: the plain link again');
  assert.ok(find(node, (n) => n.tagName === 'FIELDSET'));
});
