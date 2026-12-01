// Number keys dial only from the dial panel or the page itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keysDial } from '../../src/dial/keys.js';

const node = (name, parent = null) => ({
  name,
  parent,
  contains(other) {
    for (let n = other; n; n = n.parent) if (n === this) return true;
    return false;
  },
});
const doc = { body: node('body'), documentElement: node('html') };
const panel = node('dial-panel', doc.body);
const typeToggle = node('type-toggle', panel);
const settings = node('settings-open', doc.body);
const viewToggle = node('view-toggle', doc.body);

test('keys dial from the dial panel and from anything inside it', () => {
  assert.equal(keysDial(panel, panel, doc), true);
  assert.equal(keysDial(typeToggle, panel, doc), true);
});

test('keys dial with nothing focused: the page, the root, or no target', () => {
  assert.equal(keysDial(doc.body, panel, doc), true);
  assert.equal(keysDial(doc.documentElement, panel, doc), true);
  assert.equal(keysDial(null, panel, doc), true);
});

test('keys on another control are its own: no dialling from Settings or Back to the room', () => {
  assert.equal(keysDial(settings, panel, doc), false);
  assert.equal(keysDial(viewToggle, panel, doc), false);
});
