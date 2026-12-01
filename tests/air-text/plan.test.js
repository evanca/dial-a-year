import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REVEAL, rearrangePlan, revealPlan } from '../../src/air-text/plan.js';
import { WORDS } from '../../src/dare/copy.js';
import { WORDS_GROUPS, WORDS_LEAD, wordsCues } from '../../src/dare/timing.js';

test('the seven words come in spec order, one at a time, with a breath between the groups', () => {
  const { steps, settled } = revealPlan(WORDS, { groups: WORDS_GROUPS });
  assert.deepEqual(steps.map((s) => s.word), ['Will', 'You', 'Dare', 'To', 'Call', 'The', 'Past?']);
  assert.deepEqual(steps.map((s) => s.at), [0, 480, 960, 1700, 2180, 2660, 3400]);
  assert.equal(steps.at(-1).form, REVEAL.last, 'Past? takes longest to settle');
  assert.equal(settled, 3400 + REVEAL.last);
});

test('reduced motion keeps every beat and only softens how a word forms', () => {
  const full = revealPlan(WORDS, { groups: WORDS_GROUPS });
  const reduced = revealPlan(WORDS, { groups: WORDS_GROUPS, reduced: true });
  assert.deepEqual(reduced.steps.map((s) => s.at), full.steps.map((s) => s.at));
  assert.ok(reduced.steps.every((s) => s.form === REVEAL.reducedForm));
});

test('a Skip shows every word at once', () => {
  const { steps, settled } = revealPlan(WORDS, { instant: true });
  assert.ok(steps.every((s) => s.at === 0 && s.form === 0));
  assert.equal(settled, 0);
});

test('an Operator line breathes after its punctuation', () => {
  const { steps } = revealPlan('YOU FOOL. THERE MIGHT BE NO WAY BACK.');
  const gaps = steps.slice(1).map((s, i) => s.at - steps[i].at);
  assert.deepEqual(gaps, [480, 480 + 260, 480, 480, 480, 480, 480]);
});

test('the S02 cues: still room, seven reveals in order, settle with the tension bed, then C02 600 ms later', () => {
  const plan = revealPlan(WORDS, { groups: WORDS_GROUPS });
  const cues = wordsCues(plan);
  const after = ['WORDS_SETTLED', 'amb/near_silent_tension', 'DARE_OPEN'];
  assert.deepEqual(cues.map((c) => c.id), ['TXT_AIR_01', 'TXT_AIR_02', 'TXT_AIR_03', 'TXT_AIR_04', 'TXT_AIR_05', 'TXT_AIR_06', 'TXT_AIR_07', ...after]);
  assert.equal(cues[0].at, WORDS_LEAD);
  assert.equal(cues.at(-2).at, cues.at(-3).at, 'the bed rises as Past? settles');
  assert.equal(cues.at(-1).at - cues.at(-2).at, 600);
  assert.deepEqual(cues.filter((c) => c.essential).map((c) => c.id), after, 'a Skip keeps the settle, the bed and the dialog');
});

test('the words regroup into YOU. COWARD!: every target letter is taken from a matching letter', () => {
  const { moves, orphans, targets } = rearrangePlan(WORDS, 'YOU. COWARD!');
  assert.deepEqual(targets.join(''), 'YOU.COWARD!');
  assert.deepEqual(orphans, []);
  const source = [...WORDS.replace(/\s/g, '')];
  assert.equal(moves.length, source.length, 'every source glyph moves');
  const becomes = moves.filter((m) => m.role === 'become');
  assert.deepEqual(becomes.map((m) => m.to).sort((a, b) => a - b), targets.map((_, j) => j), 'each target letter once');
  for (const m of becomes) {
    const want = targets[m.to];
    if (/[A-Z]/.test(want)) assert.equal(m.char.toUpperCase(), want, `${want} comes from a ${want}`);
  }
  assert.equal(becomes.find((m) => targets[m.to] === '!').char, '?', 'the question mark becomes the exclamation');
  for (const m of moves.filter((x) => x.role === 'merge')) assert.ok(m.to >= 0 && m.to < targets.length);
});

test('a target letter no source can reach is left to fade in', () => {
  const { orphans } = rearrangePlan('ab', 'abc');
  assert.deepEqual(orphans, [2]);
});
