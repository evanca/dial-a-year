// The decade boards end to end: the skin
// comes from the year's index `theme`, every topic with data gets its pin in
// the skin's object, the room's own things are the same in every skin, and
// nothing anywhere says that something is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS } from '../../src/artifacts/copy.js';
import { BOARD_COPY } from '../../src/board/copy.js';
import { OBJECTS } from '../../src/board/faces-state.js';
import { file } from '../year-data/fake-net.js';
import { gapsIn } from './gap-text.js';
import { setupBoard } from './setup.js';

const YEARS = { 1969: 'kodachrome', 1975: 'kodachrome', 1985: 'instant', 1999: 'mixtape', 2010: 'printout' };
// Of these, the years with a famous mystery or UFO case; the rest show six pins.
const MYSTERY_YEARS = [1969, 1975];

for (const [y, skin] of Object.entries(YEARS)) {
  test(`${y}: the ${skin} board, a pin per topic in its object, the room unchanged, no gap words`, async () => {
    const s = await setupBoard({ year: Number(y) });
    await s.drain();
    assert.equal(s.board.skin, skin);
    assert.equal(s.doc.body.querySelector('.board').dataset.skin, skin);
    // Every topic the year's index lists, in board order; no other pin.
    const listed = new Set(file(Number(y), 'index').topics.map((t) => t.topic));
    assert.deepEqual(s.board.shown.map((p) => p.topic), TOPICS.filter((t) => listed.has(t)));
    assert.equal(listed.has('mystery'), MYSTERY_YEARS.includes(Number(y)), `${y} mystery`);
    for (const pin of s.board.shown) {
      assert.equal(pin.li.dataset.state, 'ready', pin.topic);
      const is = (name) => Boolean(pin.face.querySelector(`.${name}`) ?? pin.face.classList.contains(name));
      // A reported UFO is a sighting photo; other cases are the case file.
      assert.ok(is(OBJECTS[skin][pin.topic]) || (pin.topic === 'mystery' && is('sighting')), `${y} ${pin.topic}`);
      assert.equal(pin.button.getAttribute('aria-describedby'), `face-${pin.topic}`);
    }
    // The room's own things: the same DOM and words in every skin.
    assert.equal(s.board.share.textContent, BOARD_COPY.share);
    assert.equal(s.doc.body.querySelector('.dont').textContent, "DON'TDO IT.");
    assert.ok(s.doc.body.querySelector('.thread'));
    assert.equal(s.board.phone.getAttribute('aria-label'), BOARD_COPY.hangUp);
    assert.equal(s.doc.body.querySelector('.year__label h1'), s.board.heading);
    assert.deepEqual(gapsIn(s.doc), []);
  });
}
