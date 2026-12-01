import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_COPY } from '../../src/board/copy.js';
import { mountSharePrompt } from '../../src/share/dialogs.js';
import { parseFails } from '../../src/scene/board-review-net.js';
import { setupBoard } from './setup.js';

function* walkAll(root) {
  for (const c of root.children ?? []) {
    if (c.tagName) {
      yield c;
      yield* walkAll(c);
    }
  }
}

test('the share pin is one button named TXT_SHARE_PIN that opens the invitation; focus returns to it', async () => {
  let s;
  const onShare = (envelope) => {
    if (!s.experience.send({ type: 'SHARE' })) return;
    mountSharePrompt({
      year: 1985,
      link: 'https://dial.test/?year=1985',
      parent: s.doc.body,
      navigator: {},
      preference: { reduced: true },
      onClose: () => {
        s.experience.send({ type: 'CLOSE' });
        envelope.focus();
      },
    });
  };
  s = await setupBoard({ onShare });
  await s.drain();
  const envelope = s.board.share;
  assert.equal(envelope.tagName, 'BUTTON');
  assert.equal(envelope.textContent, BOARD_COPY.share);
  assert.equal(envelope.getAttribute('aria-haspopup'), 'dialog');

  envelope.click();
  assert.equal(s.experience.state.name, 'SHARE_PROMPT');
  const dialog = s.doc.body.querySelector('dialog');
  assert.ok(dialog?.open, 'the invitation dialog is open');
  assert.match(dialog.textContent, /Invite someone to/);

  const close = [...walkAll(dialog)].find((n) => n.tagName === 'BUTTON' && n.textContent === 'Close');
  close.click();
  s.doc.running.filter((a) => a.node === dialog).forEach((a) => a.finish());
  assert.equal(s.experience.state.name, 'YEAR_BOARD');
  assert.equal(s.doc.activeElement, envelope);
  assert.equal(s.doc.body.querySelector('dialog'), null);
});

test('review knobs: ?boardFail lists topics and kinds', () => {
  assert.deepEqual([...parseFails('events,prices:offline')], [['events', 'failed'], ['prices', 'offline']]);
  assert.deepEqual([...parseFails(null)], []);
});
