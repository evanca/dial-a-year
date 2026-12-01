// The whisper's line on the TV's glass (src/scene/room/tv-text.js):
// the pure parts, line wrapping and the on-page letter size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { letterPx, wrapLines } from '../../src/scene/room/tv-layout.js';

const measure = (t) => t.length * 10;

test('words wrap into lines no wider than the box', () => {
  assert.deepEqual(wrapLines('The year remembers your name.', 120, measure), ['The year', 'remembers', 'your name.']);
  assert.deepEqual(wrapLines('Closer.', 120, measure), ['Closer.']);
  assert.deepEqual(wrapLines('  ', 120, measure), []);
});

test('a word longer than the box keeps a line of its own', () => {
  assert.deepEqual(wrapLines('a verylongwordhere b', 60, measure), ['a', 'verylongwordhere', 'b']);
});

test('letter size on the page follows the glass height', () => {
  assert.equal(letterPx(130, 0.15), 19.5);
  assert.equal(letterPx(0, 0.15), 0, 'off camera: nothing to read');
});
