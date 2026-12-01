// The gift dialog's fields on the fake DOM.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName } from '../../src/share/birthday.js';
import { COPY } from '../../src/share/copy.js';
import { MESSAGES } from '../../src/share/messages.js';
import { giftFormControls } from '../../src/share/gift-form.js';
import { BIRTH_MAX_YEAR, BIRTH_MIN_YEAR, checkBirthDate } from '../../src/share/date.js';
import { FIRST_YEAR, LAST_YEAR } from '../../src/dial/year.js';
import { byId, createFakeDocument, find, walk } from './fake-dom.js';

beforeEach(() => (globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

function setup() {
  const calls = [];
  const form = giftFormControls({ id: 'g', onChange: (v) => calls.push(v) });
  const type = (value, badInput = false) => {
    form.date.value = value;
    form.date.validity = { badInput };
    form.date.dispatch('input');
    form.date.dispatch('change'); // the browser's change for a finished date
    return calls.at(-1);
  };
  // One key of a date being typed: `input` only, no change, no blur.
  const key = (value) => {
    form.date.value = value;
    form.date.validity = { badInput: false };
    form.date.dispatch('input');
    return calls.at(-1);
  };
  return { form, calls, type, key };
}

test('each wrong date shows its own error and gives a null date', () => {
  const { form, type } = setup();
  const cases = [
    ['', false, COPY.giftDateEmpty],
    ['', true, COPY.giftDateUnreal],
    ['1999-02-29', false, COPY.giftDateUnreal],
    ['2023-02-30', false, COPY.giftDateUnreal],
    ['1939-12-31', false, COPY.giftDateRange],
    ['2026-01-01', false, COPY.giftDateRange],
  ];
  for (const [value, badInput, text] of cases) {
    assert.equal(type(value, badInput).birthDate, null, value);
    assert.equal(form.error.textContent, text, `${value} ${badInput}`);
  }
});

test('typing the year one key at a time announces nothing and withholds the link until the date is valid', () => {
  const { form, key } = setup();
  for (const value of ['0001-03-15', '0019-03-15', '0198-03-15']) {
    assert.equal(key(value).birthDate, null, value);
    assert.equal(form.error.textContent, '', value);
  }
  assert.equal(key('1985-03-15').birthDate, '1985-03-15');
  assert.equal(form.error.textContent, '');
});

test('a wrong date is announced on change or blur, and the next valid key clears it', () => {
  const { form, key } = setup();
  key('0198-03-15');
  form.date.dispatch('blur');
  assert.equal(form.error.textContent, COPY.giftDateRange);
  key('1985-03-15');
  assert.equal(form.error.textContent, '');
  key('0198-03-15');
  assert.equal(form.error.textContent, '', 'a new wrong key stays quiet');
  form.date.dispatch('change');
  assert.equal(form.error.textContent, COPY.giftDateRange);
});

test('leaving an untouched empty date field announces nothing', () => {
  const { form } = setup();
  form.date.dispatch('blur');
  assert.equal(form.error.textContent, '');
});

test('a valid date clears the error, including 29 February in a leap year and the range ends', () => {
  const { form, type } = setup();
  type('');
  for (const value of ['1985-05-12', '1944-02-29', '1940-01-01', '2025-12-31']) {
    assert.equal(type(value).birthDate, value);
    assert.equal(form.error.textContent, '');
  }
});

test('the date input range is the dial\'s year range', () => {
  const { form } = setup();
  assert.equal(form.date.min, `${FIRST_YEAR}-01-01`);
  assert.equal(form.date.max, `${LAST_YEAR}-12-31`);
  assert.equal(BIRTH_MIN_YEAR, FIRST_YEAR);
  assert.equal(BIRTH_MAX_YEAR, LAST_YEAR);
  assert.equal(checkBirthDate(`${FIRST_YEAR - 1}-12-31`), 'TXT_ENTRY_09');
  assert.equal(checkBirthDate(`${LAST_YEAR + 1}-01-01`), 'TXT_ENTRY_09');
  assert.equal(checkBirthDate(`${FIRST_YEAR}-01-01`), `${FIRST_YEAR}-01-01`);
  assert.equal(checkBirthDate(`${LAST_YEAR}-12-31`), `${LAST_YEAR}-12-31`);
  for (const text of [COPY.giftDateEmpty, COPY.giftDateUnreal, COPY.giftDateRange]) {
    assert.ok(text.includes(String(FIRST_YEAR)) && text.includes(String(LAST_YEAR)), text);
  }
});

test('the date input is a native date with the 1940 to 2025 limits and no skip path', () => {
  const { form } = setup();
  assert.equal(form.date.type, 'date');
  assert.equal(form.date.min, '1940-01-01');
  assert.equal(form.date.max, '2025-12-31');
  assert.equal([...walk(form.node)].filter((n) => n.type === 'checkbox').length, 0, 'no tick box');
});

test('the name filter and limit are the postcard\'s', () => {
  const { form, calls } = setup();
  form.name.value = "Ann<a>-Ma'rie 2!";
  form.name.dispatch('input');
  assert.equal(form.name.value, "Anna-Ma'rie ");
  assert.equal(form.name.maxLength, 20);
  assert.equal(calls.at(-1).name, "Anna-Ma'rie ");
  assert.equal(cleanName(calls.at(-1).name), "Anna-Ma'rie");
});

test('the message list is No message plus the 12 lines and has no free text', () => {
  const { form, calls } = setup();
  const radios = [...walk(form.picker)].filter((n) => n.type === 'radio');
  assert.equal(radios.length, 1 + MESSAGES.length);
  assert.equal(radios.filter((r) => r.checked).length, 1);
  assert.equal(find(form.picker, (n) => n.textContent === COPY.noMessage) !== undefined, true);
  assert.equal([...walk(form.node)].filter((n) => n.tagName === 'TEXTAREA').length, 0);
  const text = [...walk(form.node)].filter((n) => n.type === 'text');
  assert.deepEqual(text, [form.name], 'the name is the only text input');
  radios[3].checked = true;
  radios[0].checked = false;
  form.picker.dispatch('change');
  assert.equal(calls.at(-1).messageId, radios[3].value);
});

test('the error and privacy lines are linked to the fields', () => {
  const { form } = setup();
  const [errorId, privacyId] = form.date.getAttribute('aria-describedby').split(' ');
  assert.equal(byId(form.node, errorId), form.error);
  assert.equal(form.error.getAttribute('role'), 'alert');
  assert.equal(byId(form.node, privacyId).textContent, COPY.giftPrivacy);
  assert.equal(form.name.getAttribute('aria-describedby'), privacyId);
});

test('onChange fires inside the same event as each field change', () => {
  const { form, calls, key } = setup();
  key('1985-05-12');
  assert.equal(calls.length, 1);
  form.name.value = 'Anna';
  form.name.dispatch('input');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.at(-1), { birthDate: '1985-05-12', name: 'Anna', messageId: null });
});

test('naming someone before a date does not show a date error', () => {
  const { form } = setup();
  form.name.value = 'Anna';
  form.name.dispatch('input');
  assert.equal(form.error.textContent, '');
});
