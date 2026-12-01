import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invitationPlate, untilted } from '../../src/tunnel/invitation-plate.js';
import { COPY } from '../../src/share/copy.js';
import { fakeDoc } from './fake-canvas.js';

const texts = (c) => c.ctx.calls.filter((x) => x[0] === 'fillText').map((x) => x[1]);

test('untilted undoes the 2 degree tilt: a tilted box maps back to its own size', () => {
  const a = (2 * Math.PI) / 180;
  const w = 200;
  const h = 320;
  const tilted = { width: w * Math.cos(a) + h * Math.sin(a), height: h * Math.cos(a) + w * Math.sin(a) };
  const { width, height } = untilted(tilted);
  assert.ok(Math.abs(width - w) < 1e-9);
  assert.ok(Math.abs(height - h) < 1e-9);
});

test('plate canvas is the size times dpr, scaled by dpr', () => {
  const doc = fakeDoc();
  const c = invitationPlate({ width: 400, height: 300, year: 1985, dpr: 1.5, doc });
  assert.equal(c.width, 600);
  assert.equal(c.height, 450);
  assert.deepEqual(c.ctx.calls[0], ['scale', 1.5, 1.5]);
});

test('plain card: lead, year, tail, question and seal; centred without a rect', () => {
  const c = invitationPlate({ width: 400, height: 800, year: 1985, doc: fakeDoc() });
  const t = texts(c);
  assert.ok(t.some((x) => COPY.inviteLead.startsWith(x.split(' ')[0])));
  assert.ok(t.includes(COPY.inviteTail));
  assert.ok(t.includes(COPY.inviteAsk));
  assert.ok(t.includes(COPY.enterWord));
  assert.equal(t.filter((x) => x === '1985').length, 3, 'shadow, year and seal');
  assert.deepEqual(c.ctx.calls.find((x) => x[0] === 'translate').slice(1), [200, 400]);
});

test('birthday card: the birthday lead replaces the tail; name optional', () => {
  const named = invitationPlate({ width: 400, height: 800, year: 1990, birthday: { name: 'Ada' }, doc: fakeDoc() });
  assert.ok(texts(named).join(' ').includes('Ada'));
  assert.ok(!texts(named).includes(COPY.inviteTail));
  const anon = invitationPlate({ width: 400, height: 800, year: 1990, birthday: {}, doc: fakeDoc() });
  assert.ok(texts(anon).join(' ').includes('dialed the year you were born'));
});

test('the card stands where it was: translate to the rect centre; room and door are drawn, door keeps its own aspect', () => {
  const room = { width: 100, height: 50 };
  const door = { width: 210, height: 300 };
  const rect = { left: 50, top: 100, width: 200, height: 300 };
  const c = invitationPlate({ width: 400, height: 800, year: 1985, rect, room, door, doc: fakeDoc() });
  assert.deepEqual(c.ctx.calls.find((x) => x[0] === 'translate').slice(1), [150, 250]);
  const draws = c.ctx.calls.filter((x) => x[0] === 'drawImage');
  assert.equal(draws.length, 2);
  assert.equal(draws[0][1], room);
  assert.equal(draws[1][1], door);
  assert.ok(Math.abs(draws[1][5] - (draws[1][4] * 300) / 210) < 1e-6);
  // A door image with no size falls back to the door's own 210x300 shape.
  const bare = invitationPlate({ width: 400, height: 800, year: 1985, rect, room, door: {}, doc: fakeDoc() });
  const d = bare.ctx.calls.filter((x) => x[0] === 'drawImage')[1];
  assert.ok(Math.abs(d[5] - (d[4] * 300) / 210) < 1e-6);
  const noRoom = invitationPlate({ width: 400, height: 800, year: 1985, room: {}, doc: fakeDoc() });
  assert.equal(noRoom.ctx.calls.filter((x) => x[0] === 'drawImage').length, 0);
});
