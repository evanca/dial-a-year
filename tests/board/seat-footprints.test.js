// Every pin's title tape stays visible on the wide board with 6 and 7 pins.
// seats.test.js checks the seats against the slots'
// nominal sizes; a paper's real height comes from its content, and fit.js
// then lifts a tall one, which can bring it over the tape of the pin above
// (the 1985 photo pile covered "The World"). So this models
// each skin's papers as measured on the laptop board (1280 × 800: cork
// 1184 × 630 px, 1 cqw = 11.84 px, 1 cqh = 6.3 px) in review shots,
// the tallest content each skin shows, and checks that no later pin
// (drawn on top) covers an earlier pin's tape. The faded skin was not in
// those shots: its papers are the flattest, and it is
// checked with instant's heights, the tallest of all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowOf, seatsFor } from '../../src/board/seats.js';
import { SLOTS } from '../../src/board/slots.js';
import { MARGIN } from '../../src/board/fit.js';

const CQH = 6.3;
// Paper plus its tape, top to the tape's bottom, in cqh.
const HEIGHT = {
  instant: { music: 31, news: 32.1, movies: 40.6, events: 46.3, prices: 59.8, people: 49.2, mystery: 42 },
  kodachrome: { music: 45.6, news: 37.1, movies: 34.1, events: 24.9, prices: 25.7, people: 39.4, mystery: 41.7 },
  mixtape: { music: 41.3, news: 32.1, movies: 40.3, events: 29.6, prices: 29.4, people: 44.8, mystery: 42.4 },
  printout: { music: 45.6, news: 33.2, movies: 34, events: 36.8, prices: 34.8, people: 46.3, mystery: 42.4 },
};
HEIGHT.faded = HEIGHT.instant;
// The paper's horizontal reach from its seat, in cqw: its width at the
// laptop board, plus what peeks out (the people pile, the LP's record).
const REACH = {
  music: [-1, 24.6], news: [-1, 14.8], movies: [-1.5, 12.2], events: [-1, 16.4],
  prices: [-1, 15.4], people: [-3.4, 17.1], mystery: [-1, 12.7],
};
// The tape: where it starts from the seat and how tall it is, and how far
// it runs in each skin (cqw; instant's embossed capitals run widest).
const TAPE = { left: -1.2, height: 4.6 };
const TAPE_WIDTH = {
  instant: { music: 17.6, news: 10.1, movies: 13.7, events: 11, prices: 17.7, people: 16.6, mystery: 20 },
  kodachrome: { music: 13.9, news: 8.4, movies: 10.8, events: 8.4, prices: 12.2, people: 12.7, mystery: 18.2 },
  mixtape: { music: 13, news: 7.7, movies: 10.2, events: 7.9, prices: 11.5, people: 11.9, mystery: 17 },
  printout: { music: 13.9, news: 8.8, movies: 11.2, events: 8.8, prices: 12.5, people: 13.3, mystery: 17.8 },
};
TAPE_WIDTH.faded = TAPE_WIDTH.instant;

// Covering means more than a sliver: over 1 cqw across and 1 cqh (6 px)
// down. Papers that only touch, as the measured boards do, pass.
const overlap = (a, b, by = 1) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > by
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > by;

// The pins `topics` take their seats; a tall one is lifted as fit.js does.
function place(topics, skin) {
  return topics.map((topic, i) => {
    const [x, seatY] = seatsFor(topics.length)[i];
    const h = HEIGHT[skin][topic];
    const y = Math.min(seatY, 100 - h - MARGIN / CQH);
    const [left, right] = REACH[topic];
    return {
      topic,
      // Drawn order: the top row over the bottom row, then DOM order.
      layer: (rowOf(seatY) === 'top' ? 1 : 0) * 10 + i,
      paper: { x: x + left, y, w: right - left, h },
      tape: { x: x + TAPE.left, y: y + h - TAPE.height, w: TAPE_WIDTH[skin][topic], h: TAPE.height },
    };
  });
}

function* subsets(list, k, start = 0, picked = []) {
  if (picked.length === k) yield picked;
  else for (let i = start; i < list.length; i++) yield* subsets(list, k, i + 1, [...picked, list[i]]);
}

for (const count of [6, 7]) {
  test(`${count} pins: no pin covers the title tape of a pin drawn before it, in any skin`, () => {
    const covered = new Set();
    for (const skin of Object.keys(HEIGHT)) {
      for (const picked of subsets(SLOTS.map((s) => s.topic), count)) {
        const pins = place(picked, skin);
        for (const under of pins) {
          for (const over of pins.filter((p) => p.layer > under.layer)) {
            if (overlap(over.paper, under.tape)) covered.add(`${skin}, ${picked.join(',')}: ${over.topic} covers the ${under.topic} tape`);
          }
        }
      }
    }
    assert.deepEqual([...covered], []);
  });
}

test('the model catches the reviewed overlap: the 1985 people pile over the events tape at the old six seats', () => {
  const old = [[23, 8], [3, 60], [50, 6], [68, 8], [28, 57], [54, 55]];
  const topics = ['music', 'news', 'movies', 'events', 'prices', 'people'];
  const events = old[3];
  const people = old[5];
  const tape = { x: events[0] + TAPE.left, y: events[1] + HEIGHT.instant.events - TAPE.height, w: TAPE_WIDTH.instant.events, h: TAPE.height };
  const y = Math.min(people[1], 100 - HEIGHT.instant.people - MARGIN / CQH);
  const pile = { x: people[0] + REACH.people[0], y, w: REACH.people[1] - REACH.people[0], h: HEIGHT.instant.people };
  assert.equal(topics.length, old.length);
  assert.ok(overlap(pile, tape));
});
