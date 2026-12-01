// The birthday card and line on the board: on a
// birthday link the board pins MANY UNHAPPY RETURNS under the year card in
// every skin, and the Operator says the birthday line instead of
// TXT_BOARD_01. Without one, nothing changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOARD_COPY } from '../../src/board/copy.js';
import { SKINS } from '../../src/board/skin.js';
import { setupBoard } from './setup.js';

const YEARS = { 1950: 'faded', 1969: 'kodachrome', 1985: 'instant', 1999: 'mixtape', 2010: 'printout' };
const BIRTHDAY = { year: 0, name: 'Anna' };
const css = (name) => readFileSync(new URL(`../../src/board/${name}`, import.meta.url), 'utf8');

test('the approved copy rows', () => {
  assert.equal(BOARD_COPY.birthday, "HAPPY BIRTHDAY. THE PAST REMEMBERS YOU… EVEN IF YOU DON'T REMEMBER IT.");
  assert.equal(BOARD_COPY.birthdayCard, 'MANY UNHAPPY RETURNS');
});

for (const [y, skin] of Object.entries(YEARS)) {
  test(`${y} (${skin}): the card under the year card, and the birthday line`, async () => {
    const year = Number(y);
    const s = await setupBoard({ year, birthday: { ...BIRTHDAY, year } });
    await s.drain();
    assert.equal(s.board.skin, skin);
    const card = s.doc.body.querySelector('.slot--bday');
    assert.ok(card, 'the card is pinned');
    assert.equal(card.parentElement, s.board.heading.closest('.board-head'), 'in the board head, after the year card');
    assert.equal(card.querySelector('.bday__text').textContent, BOARD_COPY.birthdayCard);
    assert.equal(card.querySelectorAll('.bday-candle').length, 3);
    assert.equal(card.querySelector('.bday-cake').getAttribute('aria-hidden'), 'true');
    assert.equal(card.querySelector('button, a, [tabindex]'), null, 'nothing to focus');
    assert.ok(!s.doc.body.textContent.includes('Anna'), 'the name is never on the board');

    const line = s.doc.body.querySelector('.operator');
    assert.ok(line.classList.contains('operator--long'));
    s.win.runTimers();
    assert.equal(line.textContent, BOARD_COPY.birthday);
    assert.equal(line.getAttribute('aria-live'), 'polite');
  });
}

test('no birthday: no card, and the welcome line', async () => {
  const s = await setupBoard({ year: 1985 });
  await s.drain();
  assert.equal(s.doc.body.querySelector('.slot--bday'), null);
  const line = s.doc.body.querySelector('.operator');
  assert.ok(!line.classList.contains('operator--long'));
  s.win.runTimers();
  assert.equal(line.textContent, BOARD_COPY.welcome(1985));
});

test('the card lands with a pin drop and turns to dust with the papers', async () => {
  const s = await setupBoard({ year: 1985, birthday: { ...BIRTHDAY, year: 1985 } });
  const card = s.doc.body.querySelector('.slot--bday');
  assert.ok(s.doc.running.some((a) => a.node === card), 'dropped on arrival');
  assert.ok(card.querySelector('.bday').classList.contains('paper'), 'a .paper, so it crumbles (dust.js)');
});

test('every skin dresses the card, and reduced motion stills the flames', () => {
  const skins = css('birthday-skins.css');
  for (const skin of SKINS) assert.match(skins, new RegExp(`\\[data-skin="${skin}"\\] \\.bday\\b`), skin);
  const base = css('birthday.css');
  assert.match(base, /&\[data-motion="reduced"\] \.bday-flame \{ animation: none; \}/);
  assert.match(base, /\.slot--bday \{ --x: 4; --y: 37; --w: 16; --h: 28; \}/);
});
