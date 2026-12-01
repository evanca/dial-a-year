import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY } from '../../src/share/dialogs.js';
import { setupShareEntry } from '../../src/scene/share-entry.js';
import { installDom, walk } from '../board/fake-dom.js';

afterEach(() => delete globalThis.document);

// The game page around the share dialogs (share-entry.js): a URL with a
// history that only records, and the room's Go to the dial button.
function setup(search) {
  const { doc } = installDom();
  const toggle = doc.createElement('button');
  toggle.id = 'view-toggle';
  doc.body.append(toggle);
  doc.getElementById = (id) => (id === 'view-toggle' ? toggle : null);
  const url = new URL(`https://dial.test/game/${search}`);
  const browser = {
    history: { state: null, replaceState: (_s, _t, next) => (url.href = new URL(next, url).href), pushState() {} },
    location: { get href() { return url.href; }, get search() { return url.search; } },
    window: { addEventListener() {} },
  };
  const { experience } = setupShareEntry({ params: url.searchParams, preference: { reduced: true }, browser });
  const press = (name) => {
    const button = [...walk(doc.body)].find((n) => n.tagName === 'BUTTON' && n.textContent === name);
    button.click();
    // The dialog fades out, then closes and runs its handler.
    for (const a of doc.running.splice(0)) a.finish();
  };
  return { doc, toggle, experience, press, url };
}

test('closing the bad-link landing puts focus on Go to the dial, not <body>', () => {
  const { doc, toggle, press, url } = setup('?year=1200');
  assert.equal(url.searchParams.has('year'), false, 'the bad year is dropped');
  assert.equal(doc.activeElement?.textContent, COPY.enterRoom, 'focus starts in the dialog');
  press(COPY.enterRoom);
  assert.equal(doc.body.querySelector('dialog'), null, 'the dialog is gone');
  assert.equal(doc.activeElement, toggle);
});

test('a birthday link opens the birthday invitation; another link the usual one', () => {
  const heading = (doc) => [...walk(doc.body)].find((n) => n.id === 'shared-entry-title').textContent;
  let { doc } = setup('?year=1990&for=Anna&bday=1');
  assert.equal(heading(doc), `${COPY.inviteBirthday('Anna')} 1990`);
  ({ doc } = setup('?year=1990&for=Anna%3Cb%3E&bday=1'));
  assert.equal(heading(doc), `${COPY.inviteBirthday(null)} 1990`, 'a bad name is dropped, the birthday kept');
  ({ doc } = setup('?year=1990&for=Anna'));
  assert.equal(heading(doc), COPY.invite(1990), 'no bday=1: no birthday');
});

test('Explore the Room First lands in the room with focus on Go to the dial', () => {
  const { doc, toggle, experience, press } = setup('?year=1985');
  assert.equal(experience.state.name, 'SHARED_ENTRY');
  press(COPY.explore);
  assert.equal(experience.state.name, 'ROOM_ENTERING');
  assert.equal(doc.activeElement, toggle);
});
