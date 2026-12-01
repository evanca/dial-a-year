import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewTunnel } from '../../src/scene/tunnel-entry.js';

const judgedYear = (param) => {
  const sent = [];
  reviewTunnel({ experience: { send: (e) => sent.push(e) }, param });
  return sent[0].result.year;
};

test('?tunnel= opens the tunnel only on a year the dial would accept', () => {
  assert.equal(judgedYear('1969'), 1969);
  for (const param of ['1e300', 'Infinity', '-5', '19.85', '3000', '0x7c1', 'abc', '', null]) {
    assert.equal(judgedYear(param), 1985, String(param));
  }
});
