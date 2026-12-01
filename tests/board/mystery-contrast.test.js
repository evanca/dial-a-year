// Contrast on the spooky board: every text colour objects-mystery.css
// sets (the mystery objects and the horror stamp) is at least 4.5:1 on the
// fill it sits on, and the darker cork keeps the focus ring at 3:1. All read
// from the stylesheets themselves, so a colour change is checked here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../src/board/objects-mystery.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// The declarations of the rule written exactly as `selector` (nested `& ` dropped).
function rule(selector) {
  const norm = (s) => s.replace(/&\s*/g, '').replace(/\s+/g, ' ').trim();
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (norm(sel) === selector) return body;
  }
  throw new Error(`no rule ${selector}`);
}
const hex = (selector, prop) => {
  const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*(#[0-9a-f]{6})\\b`).exec(rule(selector));
  if (!m) throw new Error(`no ${prop} in ${selector}`);
  return m[1];
};

const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// The papers' fills; the manila file's darkest stop is the one checked.
const CREAM = hex('.sighting', 'background');
const MANILA = '#d6bc84';
const own = (selector) => [hex(selector, 'color'), hex(selector, 'background')];

const PAIRS = {
  'ink on the sighting': [hex(':is(.sighting, .casefile)', 'color'), CREAM],
  'ink on the faded press photo': [hex(':is(.sighting, .casefile)', 'color'), hex('.sighting--faded', 'background')],
  'ink on the manila file': [hex(':is(.sighting, .casefile)', 'color'), MANILA],
  'labels on cream': [hex(':is(.sighting__label, .casefile__label)', 'color'), CREAM],
  'labels on manila': [hex(':is(.sighting__label, .casefile__label)', 'color'), MANILA],
  'the stamp on cream': [hex('.mystery-stamp', 'color'), CREAM],
  'the stamp on manila': [hex('.mystery-stamp', 'color'), MANILA],
  'the sighting stamp': own('.mystery-stamp--ufo'),
  'the case file date': [hex('.casefile .date', 'color'), MANILA],
  'kodachrome slide label': [hex('.sighting--kodachrome .sighting__label', 'color'), CREAM],
  'kodachrome magazine banner': own('.casefile--kodachrome .casefile__label'),
  'kodachrome magazine date': [hex('.casefile--kodachrome .date', 'color'), hex('.casefile--kodachrome', 'background')],
  'instant Dymo tape': own('.sighting--instant .sighting__label, .casefile--instant .casefile__label'),
  'instant index card date': [hex('.casefile--instant .date', 'color'), hex('.casefile--instant', 'background')],
  'mixtape REC on the night sky': [hex('.sighting--mixtape .sighting__label', 'color'), hex('.sighting--mixtape .ufo-art__sky', 'fill')],
  'mixtape caption': own('.sighting--mixtape :is(.sighting__title, .date)'),
  'mixtape caption date': [hex('.sighting--mixtape .date', 'color'), hex('.sighting--mixtape :is(.sighting__title, .date)', 'background')],
  'mixtape sticky note': own('.casefile--mixtape .casefile__label'),
  'printout labels': [hex(':is(.sighting--printout, .casefile--printout) :is(.sighting__label, .casefile__label)', 'color'), hex(':is(.sighting--printout, .casefile--printout)', 'background')],
  'printout titles': [hex(':is(.sighting--printout, .casefile--printout) :is(.sighting__title, .casefile__title)', 'color'), hex(':is(.sighting--printout, .casefile--printout)', 'background')],
  'printout dates': [hex(':is(.sighting--printout, .casefile--printout) .date', 'color'), hex(':is(.sighting--printout, .casefile--printout)', 'background')],
  'the horror stamp': own('.horror-stamp'),
};

test('every mystery and horror text colour is at least 4.5:1 on its fill', () => {
  for (const [name, [fg, bg]] of Object.entries(PAIRS)) {
    const r = ratio(fg, bg);
    assert.ok(r >= 4.5, `${name}: ${fg} on ${bg} is ${r.toFixed(2)}:1`);
  }
});

// The darker board: each skin's lamp pool and edge shadow, read from
// board.css and the skin files. The cork carries no text; the focus ring
// (a non-text mark, 3:1) is checked on its lightest and darkest cork.
const board = readFileSync(new URL('../../src/board/board.css', import.meta.url), 'utf8');
const skinCss = (skin) => readFileSync(new URL(`../../src/board/skins/${skin}.css`, import.meta.url), 'utf8');
const varOf = (text, name) => new RegExp(`--${name}:\\s*([^;]+);`).exec(text)?.[1].trim();
const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
  .toString(16).padStart(2, '0')).join('')}`;
const rgba = (v) => {
  const [r, g, b, a] = /rgba\(([^)]+)\)/.exec(v)[1].split(',').map(Number);
  return [`#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`, a];
};

test('the darker board: dimmer lamp and deeper edges in every skin, the focus ring still 3:1 on any cork', () => {
  const cork = /background-color:\s*(#[0-9a-f]{6})/.exec(board.slice(board.indexOf('& .cork {')))[1];
  assert.ok(lum(cork) < lum('#8a3d12'), `the cork ${cork} is darker than before (#8a3d12)`);
  const focus = '#b99cff';
  for (const skin of ['instant', 'faded', 'kodachrome', 'mixtape', 'printout']) {
    const own = skin === 'instant' ? '' : skinCss(skin);
    const lamp = Number(varOf(own, 'cork-lamp') ?? varOf(board, 'cork-lamp'));
    const [shade, depth] = rgba(varOf(own, 'cork-vignette') ?? varOf(board, 'cork-vignette'));
    assert.ok(lamp <= 0.2, `${skin}: lamp ${lamp}`);
    assert.ok(depth >= 0.6, `${skin}: edge shadow ${depth}`);
    assert.ok(ratio(focus, mix(cork, '#ffb066', lamp)) >= 3, `${skin}: focus under the lamp`);
    assert.ok(ratio(focus, mix(cork, shade, depth)) >= 3, `${skin}: focus at the edge`);
  }
});

test('the contrast check itself: black on white is 21:1, a colour on itself 1:1', () => {
  assert.equal(Math.round(ratio('#000000', '#ffffff')), 21);
  assert.equal(ratio('#7a1410', '#7a1410'), 1);
});
