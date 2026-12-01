import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY } from '../../src/exit/copy.js';
import { EXIT_LINES, EXIT_SOUND_FILES, exitSoundUrl } from '../../src/exit/voice-cues.js';
import { VOICE_POOLS } from '../../src/audio/voice-cues.js';

test('the Stay button names the year', () => {
  assert.equal(COPY.BTN_EXIT_01(1985), 'Stay in 1985');
  assert.equal(`${COPY.BTN_EXIT_01_LEAD} 1985`, COPY.BTN_EXIT_01(1985));
});

test('every S09 cue has its file on disk: the takes of each line, the hang-up, disconnect and final ring', () => {
  const takes = EXIT_LINES.flatMap((id) => VOICE_POOLS[id]);
  assert.equal(takes.length, 6);
  for (const id of EXIT_LINES) assert.equal(EXIT_SOUND_FILES[id], null, `${id}: its own recording was removed; a take plays`);
  for (const id of [...takes, 'SFX_HANGUP_01', 'SFX_DISCONNECT_01', 'SFX_RING_FINAL_01']) {
    const file = new URL(`../../public/assets/audio/${EXIT_SOUND_FILES[id]}`, import.meta.url);
    assert.ok(readFileSync(file).length > 1000, id);
  }
  assert.equal(EXIT_SOUND_FILES.SFX_RING_FINAL_01, 'sfx/elevenlabs_phone-final-ring.ogg');
});

test('file URLs escape each path segment and unknown cues throw', () => {
  assert.equal(exitSoundUrl('OP_REDIAL_02', '/audio/'), '/audio/voice/operator/gemini_Another%20one%20You%20are%20hungry.mp3');
  assert.equal(exitSoundUrl('OP_REDIAL_01', '/audio/'), null);
  assert.throws(() => exitSoundUrl('OP_NOPE', '/audio/'), /unknown sound cue/);
});
