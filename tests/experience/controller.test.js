import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExperience } from '../../src/experience/controller.js';

test('exit runs on the old scene before enter on the new one', () => {
  const log = [];
  const xp = createExperience();
  xp.on('ENTRY', { enter: () => log.push('enter ENTRY'), exit: () => log.push('exit ENTRY') });
  xp.on('ROOM_ENTERING', { enter: (s, e) => log.push(`enter ROOM_ENTERING via ${e.type}`) });
  xp.start();
  assert.equal(xp.send({ type: 'ENTER' }), true);
  assert.deepEqual(log, ['enter ENTRY', 'exit ENTRY', 'enter ROOM_ENTERING via ENTER']);
});

test('a refused event changes nothing and tells no one', () => {
  const xp = createExperience();
  let heard = 0;
  xp.subscribe(() => heard++);
  assert.equal(xp.send({ type: 'CALL' }), false);
  assert.equal(xp.state.name, 'ENTRY');
  assert.equal(heard, 0);
});

test('events sent from inside a hook run after the current step, in order', () => {
  const xp = createExperience();
  const seen = [];
  xp.subscribe((s) => seen.push(s.name));
  // The intro scenes finish at once, as Skip-everything would.
  xp.on('ROOM_ENTERING', { enter: () => xp.send({ type: 'DONE' }) });
  xp.on('ROOM_REVEAL', { enter: () => xp.send({ type: 'DONE' }) });
  xp.send({ type: 'ENTER' });
  assert.deepEqual(seen, ['ROOM_ENTERING', 'ROOM_REVEAL', 'WORDS_APPEARING']);
});

test('a scene that throws is reported and the flow carries on', () => {
  const errors = [];
  const xp = createExperience({ onError: (err) => errors.push(err.message) });
  xp.on('ROOM_ENTERING', { enter: () => { throw new Error('mesh missing'); } });
  xp.send({ type: 'ENTER' });
  assert.deepEqual(errors, ['mesh missing']);
  assert.equal(xp.state.name, 'ROOM_ENTERING');
  assert.equal(xp.send({ type: 'SKIP' }), true);
});

test('a shared link starts the shared-entry scene', () => {
  const xp = createExperience({ yearParam: '1985' });
  let entered = null;
  xp.on('SHARED_ENTRY', { enter: (s) => (entered = s.year) });
  xp.start();
  assert.equal(entered, 1985);
});
