import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYearBuffer, judgeYear } from '../../src/dial/index.js';

test('each S03 outcome gets its own Operator line', () => {
  assert.deepEqual(
    ['198', '1200', '0000', '1939', '1940', '1985', '2025', '2026', '2027', '2050'].map((t) => [t, judgeYear(t).cue]),
    [
      ['198', 'OP_DIGITS_01'],
      ['1200', 'OP_OLD_01'],
      ['0000', 'OP_OLD_01'],
      ['1939', 'OP_OLD_01'],
      ['1940', 'OP_VALID_01'],
      ['1985', 'OP_VALID_01'],
      ['2025', 'OP_VALID_01'],
      ['2026', 'OP_CURRENT_01'],
      ['2027', 'OP_FUTURE_01'],
      ['2050', 'OP_FUTURE_01'],
    ],
  );
});

test('rejected years clear after the reaction; a short entry is kept', () => {
  assert.equal(judgeYear('1200').clear, true);
  assert.equal(judgeYear('2026').clear, true);
  assert.equal(judgeYear('3000').clear, true);
  assert.equal(judgeYear('19').clear, false);
});

test('every rejection shows the real accepted range as plain text', () => {
  for (const text of ['19', '1200', '2026', '2050']) assert.equal(judgeYear(text).status, 'TXT_RANGE_01', text);
});

test('typed letters or extra digits are refused with "Enter four digits."', () => {
  for (const text of ['19a5', '19855', ' 1985', '-985']) {
    const result = judgeYear(text);
    assert.deepEqual([result.kind, result.cue, result.status], ['malformed', null, 'TXT_INPUT_01'], text);
  }
});

test('the buffer takes 0 and repeated digits, and refuses a fifth digit', () => {
  const buffer = createYearBuffer();
  for (const d of '2000') assert.equal(buffer.push(d), true);

  assert.equal(buffer.push('1'), false);
  assert.equal(buffer.digits, '2000');
  assert.equal(buffer.full, true);
});

test('delete removes the last digit; Hang up / Clear empties the buffer', () => {
  const buffer = createYearBuffer();
  const seen = [];
  buffer.subscribe((digits) => seen.push(digits));
  for (const d of '198') buffer.push(d);

  buffer.backspace();
  buffer.clear();
  buffer.clear();

  assert.deepEqual(seen, ['1', '19', '198', '19', '']);
});

test('a typed year lands in the same buffer the dial uses, then is judged the same way', () => {
  const buffer = createYearBuffer();
  buffer.push('2');

  const result = buffer.submit('1985');

  assert.equal(result.kind, 'valid');
  assert.equal(buffer.digits, '1985');
});

test('a malformed typed entry leaves the dialled digits untouched', () => {
  const buffer = createYearBuffer();
  buffer.push('1');
  buffer.submit('19x5');

  assert.equal(buffer.digits, '1');
});
