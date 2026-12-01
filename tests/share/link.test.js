import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalLink, copyText, urlWithYear, yearFromSearch } from '../../src/share/link.js';

test('yearFromSearch accepts only years the dial would accept', () => {
  assert.equal(yearFromSearch('?year=1985'), 1985);
  assert.equal(yearFromSearch('?year=%201940%20'), 1940);
  assert.equal(yearFromSearch('?year=2025'), 2025);
  for (const bad of ['?year=1939', '?year=2026', '?year=abc', '?year=', '?yr=1985', '', '?year=85']) {
    assert.equal(yearFromSearch(bad), null, bad);
  }
});

test('urlWithYear keeps the fragment born while the year stays and drops it with for, msg and bday when the year changes or goes', () => {
  const href = 'https://d.test/?year=1990&for=Anna&msg=3&bday=1#born=1990-07-10';
  assert.equal(urlWithYear(href, 1990), href);
  assert.equal(urlWithYear(href, 1991), 'https://d.test/?year=1991');
  assert.equal(urlWithYear(href, null), 'https://d.test/');
  assert.equal(urlWithYear('https://d.test/?year=1990&bday=1#a=1&born=1990-07-10', 1991), 'https://d.test/?year=1991#a=1');
});

test('urlWithYear sets or drops only the year, keeping other params and the hash', () => {
  assert.equal(urlWithYear('https://d.test/?view=dial#a', 1985), 'https://d.test/?view=dial&year=1985#a');
  assert.equal(urlWithYear('https://d.test/?year=1970&view=dial', 1985), 'https://d.test/?year=1985&view=dial');
  assert.equal(urlWithYear('https://d.test/?year=1985&view=dial', null), 'https://d.test/?view=dial');
  assert.equal(urlWithYear('https://d.test/sub/?year=1985', null), 'https://d.test/sub/');
});

test('canonicalLink is the site root with only the year, /?year=YYYY', () => {
  assert.equal(canonicalLink('https://d.test/?view=dial&reactions#x', 1985), 'https://d.test/?year=1985');
  // Even from the old game address, the link points at the root.
  assert.equal(canonicalLink('https://d.test/app/main/?view=dial', 1985), 'https://d.test/?year=1985');
});

test('copyText uses the Clipboard API when it works', async () => {
  const written = [];
  const result = await copyText('link', { clipboard: { writeText: async (t) => written.push(t) } });
  assert.deepEqual(result, { ok: true, via: 'clipboard' });
  assert.deepEqual(written, ['link']);
});

function fakeDocument({ execResult = true } = {}) {
  const field = { value: '', selected: false, removed: false, select() { this.selected = true; }, setAttribute() {}, style: {}, remove() { this.removed = true; } };
  return {
    field,
    commands: [],
    createElement: () => field,
    body: { append: () => {} },
    execCommand(name) {
      this.commands.push([name, field.value, field.selected]);
      return execResult;
    },
  };
}

test('copyText falls back to a selected field without the Clipboard API', async () => {
  const document = fakeDocument();
  const result = await copyText('link', { clipboard: undefined, document });
  assert.deepEqual(result, { ok: true, via: 'select' });
  assert.deepEqual(document.commands, [['copy', 'link', true]]);
  assert.equal(document.field.removed, true);
});

test('copyText falls back when the Clipboard API refuses', async () => {
  const document = fakeDocument();
  const clipboard = { writeText: async () => { throw new Error('NotAllowedError'); } };
  assert.deepEqual(await copyText('link', { clipboard, document }), { ok: true, via: 'select' });
});

test('copyText selects a given visible field and leaves it in place', async () => {
  const document = fakeDocument();
  const field = { selected: false, removed: false, select() { this.selected = true; }, remove() { this.removed = true; } };
  assert.deepEqual(await copyText('link', { clipboard: undefined, document, field }), { ok: true, via: 'select' });
  assert.equal(field.selected, true);
  assert.equal(field.removed, false);
});

test('copyText reports failure when nothing can copy', async () => {
  assert.deepEqual(await copyText('link', { clipboard: undefined, document: fakeDocument({ execResult: false }) }), { ok: false });
  assert.deepEqual(await copyText('link', { clipboard: undefined, document: undefined }), { ok: false });
});
