// Birthday links in the S08 dialogs: the birthday invitation, and
// the postcard's Birthday tick box, name field and privacy line, which
// build the link that Copy and Share… send.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, mountSharedEntry, mountSharePrompt } from '../../src/share/dialogs.js';
import { byId, button, createFakeDocument, find, focusables, spokenText } from './fake-dom.js';

let doc;
beforeEach(() => (doc = globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const LINK = 'https://d.test/?year=1985';
const settle = () => new Promise((resolve) => setImmediate(resolve));
const title = (node) => byId(node, node.getAttribute('aria-labelledby'));
const part = (node, className) => find(node, (n) => n.className === className);

test('the approved copy rows', () => {
  assert.equal(COPY.inviteBirthday('Anna'), 'Anna… someone dialed the year you were born.');
  assert.equal(COPY.inviteBirthday(null), 'Someone dialed the year you were born.');
  assert.equal(COPY.birthday, 'Birthday');
  assert.equal(COPY.nameLabel, 'Their name (optional)');
  assert.equal(COPY.privacy, 'The name is in the link. Anyone with the link can see it.');
});

test('entry: a birthday link swaps the heading for the birthday line, with or without a name', () => {
  let node = mountSharedEntry({ year: 1985, birthday: { year: 1985, name: 'Anna' }, onEnter() {}, onExplore() {} });
  assert.equal(title(node).textContent, `${COPY.inviteBirthday('Anna')} 1985`);
  assert.equal(spokenText(node), `${COPY.inviteBirthday('Anna')} 1985${COPY.inviteAsk}${COPY.enter(1985)}${COPY.explore}`);
  assert.equal(doc.activeElement, button(node, COPY.enter(1985)));
  node.dispatch('cancel');

  node = mountSharedEntry({ year: 1985, birthday: { year: 1985, name: null }, onEnter() {}, onExplore() {} });
  assert.equal(title(node).textContent, `${COPY.inviteBirthday(null)} 1985`);
  node.dispatch('cancel');

  node = mountSharedEntry({ year: 1985, onEnter() {}, onExplore() {} });
  assert.equal(title(node).textContent, COPY.invite(1985), 'no birthday: the usual invitation');
});

test('entry: the name is text, never markup', () => {
  const name = '<img src=x onerror=alert(1)>';
  const node = mountSharedEntry({ year: 1985, birthday: { year: 1985, name }, onEnter() {}, onExplore() {} });
  const hand = find(title(node), (n) => n.className === 'sd-hand');
  assert.equal(hand.children.length, 1);
  assert.equal(typeof hand.children[0].value, 'string', 'one text node');
  assert.equal(find(node, (n) => n.tagName === 'IMG' && n.getAttribute('onerror')), undefined);
});

test('invite: the Birthday tick box shows the name field and privacy line, and builds the link', () => {
  const node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  const check = part(node, 'sd-bday-check');
  const field = part(node, 'sd-link');
  const more = part(node, 'sd-bday-more');
  assert.equal(more.hidden, true, 'name and note wait for the tick');
  assert.equal(field.value, LINK);

  check.checked = true;
  check.dispatch('change');
  assert.equal(more.hidden, false);
  assert.equal(field.value, 'https://d.test/?year=1985&bday=1');
  const name = part(node, 'sd-bday-name');
  assert.equal(name.maxLength, 20);
  assert.ok(focusables(node).includes(name));
  assert.equal(byId(node, name.getAttribute('aria-describedby')).textContent, COPY.privacy);
  assert.equal(find(node, (n) => n.tagName === 'LABEL' && n.getAttribute('for') === name.id).textContent, COPY.nameLabel);

  name.value = 'Anna';
  name.dispatch('input');
  assert.equal(field.value, 'https://d.test/?year=1985&for=Anna&bday=1');

  check.checked = false;
  check.dispatch('change');
  assert.equal(more.hidden, true);
  assert.equal(field.value, LINK, 'unticked: the plain link again');
});

test('invite: the name field keeps only letters, spaces, hyphens and apostrophes', () => {
  const node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  const check = part(node, 'sd-bday-check');
  check.checked = true;
  check.dispatch('change');
  const name = part(node, 'sd-bday-name');
  name.value = "Ann<a>-Ma'rie 2!";
  name.dispatch('input');
  assert.equal(name.value, "Anna-Ma'rie ");
  assert.equal(part(node, 'sd-link').value, 'https://d.test/?year=1985&for=Anna-Ma%27rie&bday=1');
});

test('invite: Copy and Share… send the birthday link', async () => {
  const written = [];
  const shared = [];
  const navigator = { clipboard: { writeText: async (t) => written.push(t) }, share: async (d) => shared.push(d) };
  const node = mountSharePrompt({ year: 1990, link: 'https://d.test/?year=1990', onClose() {}, navigator });
  const check = part(node, 'sd-bday-check');
  check.checked = true;
  check.dispatch('change');
  const name = part(node, 'sd-bday-name');
  name.value = 'Anna';
  name.dispatch('input');
  const want = 'https://d.test/?year=1990&for=Anna&bday=1';
  button(node, COPY.copyLink).click();
  await settle();
  assert.deepEqual(written, [want]);
  assert.equal(find(node, (n) => n.getAttribute('role') === 'status').textContent, COPY.copied);
  button(node, COPY.shareNative).click();
  assert.deepEqual(shared, [{ url: want }]);

  name.value = 'Anna Maria';
  name.dispatch('input');
  assert.equal(find(node, (n) => n.getAttribute('role') === 'status').textContent, '', 'a new link clears the old status');
});

test('invite: the postcard never carries born=, has no date field, and shows its privacy line only when ticked', () => {
  const node = mountSharePrompt({ year: 1985, link: LINK, onClose() {}, navigator: {} });
  const check = part(node, 'sd-bday-check');
  const field = part(node, 'sd-link');
  const more = part(node, 'sd-bday-more');
  const privacy = () => find(node, (n) => n.className === 'sd-privacy');
  const noDate = () => assert.equal(find(node, (n) => n.tagName === 'INPUT' && n.type === 'date'), undefined, 'no date field');

  assert.ok(!field.value.includes('born'));
  assert.equal(more.hidden, true, 'the privacy line waits for the tick');
  noDate();

  check.checked = true;
  check.dispatch('change');
  const name = part(node, 'sd-bday-name');
  name.value = 'Anna';
  name.dispatch('input');
  assert.equal(more.hidden, false);
  assert.equal(privacy().textContent, COPY.privacy);
  assert.ok(!field.value.includes('born'));
  noDate();

  check.checked = false;
  check.dispatch('change');
  assert.equal(more.hidden, true);
  assert.ok(!field.value.includes('born'));
});
