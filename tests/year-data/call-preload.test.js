import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preloadYearOnCall } from '../../src/scene/year-preload.js';
import { createExperience } from '../../src/experience/controller.js';
import { createYearFetcher } from '../../src/year-data/fetch-year.js';
import { createInlineTransport } from '../../src/year-data/transport.js';
import { createYearData } from '../../src/year-data/year-data.js';
import { BASE, dataFetch, manualFrames, settle } from './fake-net.js';

// The real machine and year layer over the fake network. `hold` keeps topic
// files in flight (true: all of them; a path: that one), so a hang-up finds
// them still loading.
function setup({ hold = false } = {}) {
  const held = (path) => (hold === true ? !path.endsWith('index.json') : path === hold);
  const net = dataFetch((path) => (held(path) ? 'hold' : undefined));
  const data = createYearData({
    transport: createInlineTransport({ fetchYear: createYearFetcher({ fetch: net.fetch, base: BASE, retry: { attempts: 1 }, random: () => 0.5 }) }),
    schedule: manualFrames().schedule,
    idle: () => () => {},
    log: () => {},
    fallbackLoader: () => Promise.reject(new Error('fallback used')),
  });
  const experience = createExperience({});
  preloadYearOnCall({ experience, data });
  const send = (...events) => events.forEach((e) => experience.send(typeof e === 'string' ? { type: e } : e));
  send('ENTER', 'SKIP', 'YES', { type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } });
  assert.equal(experience.state.name, 'FINAL_WARNING');
  return { net, data, experience, send };
}

const indexCalls = (net) => net.paths().filter((p) => p === '1985/index.json').length;

test('the year starts loading as the call connects, not after the answer', async () => {
  const { net, data, send } = setup();
  assert.equal(data.year, null, 'the warning alone loads nothing');
  send('CALL');
  assert.equal(data.year, 1985);
  await settle();
  assert.equal(indexCalls(net), 1);
});

test('one request run for the whole call: answering, choosing and the tunnel fetch nothing twice', async () => {
  const { net, data, send, experience } = setup();
  send('CALL');
  await settle();
  const before = net.paths().length;
  send('ANSWERED', 'CHOSEN', 'DONE');
  assert.equal(experience.state.name, 'TIME_TUNNEL');
  data.select(1985); // what the tunnel and the board do
  await settle();
  assert.equal(net.paths().length, before);
  assert.equal(indexCalls(net), 1);
});

test('hanging up (a wrong number) aborts the requests in flight', async () => {
  const { net, data, send } = setup({ hold: true });
  send('CALL');
  await settle();
  const topics = net.calls.filter((c) => !c.path.endsWith('index.json'));
  assert.ok(topics.length > 0 && topics.every((c) => !c.signal.aborted));
  send('ANSWERED', 'WRONG');
  assert.ok(topics.every((c) => c.signal.aborted), 'every topic request is aborted');
  assert.equal(data.year, null);
  assert.equal(data.state, null);
});

test('calling the same year again refetches only the topics the hang-up cut off', async () => {
  const { net, data, send } = setup({ hold: '1985/music.json' });
  send('CALL');
  await settle();
  send('ANSWERED', 'WRONG', 'DONE', { type: 'YEAR_JUDGED', result: { kind: 'valid', year: 1985 } });
  const count = (path) => net.paths().filter((p) => p === path).length;
  assert.equal(count('1985/music.json'), 1);
  assert.equal(count('1985/movies.json'), 1);
  send('CALL');
  await settle();
  assert.equal(data.year, 1985);
  assert.equal(count('1985/music.json'), 2, 'the cut-off topic is fetched again');
  assert.equal(count('1985/movies.json'), 1, 'a topic that came in is not');
});

test('Skip through the call keeps loading; reaching the tunnel never cancels', async () => {
  const { net, data, send } = setup({ hold: true });
  send('CALL', 'SKIP', 'CHOSEN', 'SKIP');
  await settle();
  assert.equal(data.year, 1985);
  assert.ok(net.calls.every((c) => !c.signal.aborted));
});

test('cancel leaves another year alone', async () => {
  const { net, data, send } = setup({ hold: true });
  send('CALL');
  data.cancel(1969);
  await settle();
  assert.equal(data.year, 1985);
  assert.ok(net.calls.every((c) => !c.signal.aborted));
});
