// The loading line is plain HTML and CSS: it is in the
// page before any script, needs no module to show, and leaves on the boot
// gate's data-boot signal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY } from '../../src/fallback/copy.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = read('app/main/index.html');
const css = read('app/main/boot.css');
const body = html.slice(html.indexOf('<body>'));

test('the loading line is in the page body, before any script, as a status', () => {
  const at = body.indexOf('class="room-loading"');
  assert.ok(at > 0, 'the loading markup');
  assert.ok(at < body.indexOf('<script'), 'before the first script');
  const line = body.match(/<p class="room-loading-line" role="status">([^<]*)<\/p>/);
  assert.ok(line, 'the line is a role="status" paragraph');
  assert.equal(line[1], COPY.TXT_LOAD_ROOM_01);
});

test('the last-resort dead line is the fallback sentence', () => {
  assert.ok(html.includes(COPY.TXT_WEBGL_01));
});

test('its CSS is a stylesheet in the head, not a module', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<link rel="stylesheet" href="boot\.css">/);
});

test('the line shows after 600 ms and leaves when the room is ready or the fallback is up', () => {
  assert.match(css, /\.room-loading-line\s*{[^}]*animation:\s*room-loading-in\s+\d+ms\s+[\w-]+\s+600ms\s+both/);
  assert.match(css,
    /html\[data-boot="room"\] \.room-loading,\s*html\[data-fallback\] \.room-loading\s*{[^}]*opacity:\s*0;[^}]*visibility:\s*hidden;/);
  assert.ok(!/html\[data-boot="fallback"\] \.room-loading/.test(css), 'no black gap while the fallback module loads');
});

test('the boot gate loads ahead of main.js, and nothing inline was added', () => {
  const gate = body.indexOf('src="../../src/scene/boot-gate.js"');
  assert.ok(gate > 0 && gate < body.indexOf('id="main-module"'));
  assert.equal([...html.matchAll(/<script\b(?![^>]*\bsrc=)/g)].length, 1, 'only the import map is inline');
});
