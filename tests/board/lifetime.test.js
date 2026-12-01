import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';
import { setupYearBoard } from '../../src/scene/board-entry.js';

// The game's board wiring (board-entry.js) over the real machine, with a
// stand-in board that records whether it is still on the page.
function setup() {
  const experience = createExperience({ yearParam: '1985' });
  const mounted = [];
  const mount = ({ year }) => {
    const board = { year, root: { isConnected: true }, disposed: 0 };
    board.dispose = () => {
      board.disposed++;
      board.root.isConnected = false;
    };
    mounted.push(board);
    return board;
  };
  const year = setupYearBoard({ experience, data: { loader: null }, mount, mountPanel: () => ({}) });
  const send = (...types) => types.forEach((type) => experience.send(typeof type === 'string' ? { type } : type));
  send('ENTER_YEAR', 'SKIP', 'LOADED');
  assert.equal(experience.state.name, 'YEAR_BOARD');
  assert.equal(mounted.length, 1);
  return { experience, send, mounted, live: year.board };
}

test('Leave the Room from the board unmounts the board, so nothing covers the S01 title card', () => {
  const { experience, send, mounted, live } = setup();
  send('EXIT');
  assert.equal(mounted[0].disposed, 0, 'the board stays behind the exit prompt');
  send('LEAVE');
  assert.equal(experience.state.name, 'ENTRY');
  assert.equal(mounted[0].disposed, 1);
  assert.equal(live(), null);
});

test('Stay, a pin, the invitation and Dial Another Year keep the board; only the dust unmounts it', () => {
  const { send, mounted, live } = setup();
  send('EXIT', 'STAY', 'SHARE', 'CLOSE', { type: 'OPEN', artifact: 'film', exists: true }, 'CLOSE');
  assert.equal(mounted[0].disposed, 0);
  send('EXIT', 'REDIAL');
  assert.equal(mounted[0].disposed, 0, 'the papers turn to dust first');
  assert.equal(live(), mounted[0]);
});

test('Back from a load error to the phone unmounts the board', () => {
  const experience = createExperience({ yearParam: '1985' });
  let board = null;
  const mount = () => (board = { root: { isConnected: true }, dispose: () => (board.root.isConnected = false) });
  const year = setupYearBoard({ experience, data: { loader: null }, mount, mountPanel: () => ({}) });
  ['ENTER_YEAR', 'SKIP', 'FAILED', 'BACK'].forEach((type) => experience.send({ type }));
  assert.equal(experience.state.name, 'PHONE_READY');
  assert.equal(board.root.isConnected, false);
  assert.equal(year.board(), null);
});
