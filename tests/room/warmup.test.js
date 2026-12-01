import { test } from 'node:test';
import assert from 'node:assert/strict';
import { warmUp } from '../../src/scene/warmup.js';

function fakeRenderer(compileAsync) {
  const log = [];
  let target = 'screen';
  return {
    log,
    getRenderTarget: () => target,
    setRenderTarget: (t) => {
      target = t;
      log.push(`target:${t}`);
    },
    compileAsync: compileAsync && ((...args) => {
      log.push(`compile@${target}`);
      return compileAsync(...args);
    }),
  };
}

test('compiles into the composer target, then puts the old target back', async () => {
  const renderer = fakeRenderer(() => Promise.resolve());
  assert.equal(await warmUp({ renderer, scene: {}, camera: {}, target: 'composer' }), true);
  assert.deepEqual(renderer.log, ['target:composer', 'compile@composer', 'target:screen']);
});

test('restores the target when compileAsync throws, and reports false', async () => {
  const renderer = fakeRenderer(() => {
    throw new Error('boom');
  });
  assert.equal(await warmUp({ renderer, scene: {}, camera: {}, target: 'composer' }), false);
  assert.equal(renderer.getRenderTarget(), 'screen');
});

test('a rejected compile is not an error for the room', async () => {
  const renderer = fakeRenderer(() => Promise.reject(new Error('lost')));
  assert.equal(await warmUp({ renderer, scene: {}, camera: {}, target: 'composer' }), false);
});

test('a renderer without compileAsync is left alone', async () => {
  const renderer = fakeRenderer(null);
  assert.equal(await warmUp({ renderer, scene: {}, camera: {}, target: 'composer' }), false);
  assert.deepEqual(renderer.log, []);
});
