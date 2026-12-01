// attachFade: a photo box is is-loading only while its image is
// in flight, and every kind of finish clears it. On the fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { attachFade } from '../../src/artifacts/stage.js';

const { doc } = installDom();
const BOXES = ['polaroid-photo', 'postcard-photo', 'vhs-poster', 'clipping-photo', 'sighting-photo', 'spotify-art'];

function stage(box, complete = false) {
  const root = doc.createElement('div');
  const frame = doc.createElement('div');
  frame.className = box;
  const img = doc.createElement('img');
  img.complete = complete;
  frame.append(img);
  root.append(frame);
  return { root, frame, img };
}
const loading = (frame) => frame.classList.contains('is-loading');

test('every kind of photo box is marked while its image loads, not only the last', () => {
  for (const box of BOXES) {
    const { root, frame } = stage(box);
    attachFade(root, false);
    assert.equal(loading(frame), true, box);
  }
});

test('the box is marked only on the photo box, never on a stray element', () => {
  const { root, frame } = stage('postcard-photo');
  attachFade(root, false);
  assert.deepEqual(root.querySelectorAll('.is-loading'), [frame]);
});

test('a load event clears it', () => {
  const { root, frame, img } = stage('postcard-photo');
  attachFade(root, false);
  img.dispatch('load');
  assert.equal(loading(frame), false);
});

test('an error clears it (the no-photo print takes over)', () => {
  const { root, frame, img } = stage('polaroid-photo');
  attachFade(root, false);
  img.dispatch('error');
  assert.equal(loading(frame), false);
});

test('an image that is already complete (cache hit, preload) is never marked', () => {
  const { root, frame } = stage('postcard-photo', true);
  attachFade(root, false);
  assert.equal(loading(frame), false);
});

test('reopening a topic draws new boxes that are marked and cleared again', () => {
  for (let open = 0; open < 2; open++) {
    const { root, frame, img } = stage('postcard-photo');
    attachFade(root, false);
    assert.equal(loading(frame), true);
    img.dispatch('load');
    assert.equal(loading(frame), false);
  }
});

test('reduced motion leaves the boxes alone', () => {
  const { root, frame } = stage('postcard-photo');
  attachFade(root, true);
  assert.equal(loading(frame), false);
});
