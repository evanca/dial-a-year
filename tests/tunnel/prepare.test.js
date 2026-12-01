import { VOICE_TEXT, WHISPER_TAKES } from '../../src/audio/voice-cues.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { prepareTunnel } from '../../src/tunnel/prepare.js';
import { readManifest } from '../../src/artifacts/media.js';
import { flyable } from '../../src/tunnel/fragment-data.js';
import { cueFile } from '../../src/audio/cues.js';
import { MUSIC_CUE, SOUND_FILES, STAND_INS } from '../../src/tunnel/sound.js';
import { COPY } from '../../src/tunnel/ui.js';
import { tunnelCues } from '../../src/tunnel/sequence.js';

// A year-data layer with the shape prepare.js reads: state, select,
// subscribe and the panel's topic loader.
function fakeData({ year = 1985, images = true, topics = {}, hang = false } = {}) {
  const asked = [];
  return {
    asked,
    year,
    state: { year, indexed: true, images },
    select: () => {},
    subscribe: () => () => {},
    loader: (y, topic) => {
      asked.push(topic);
      return hang ? new Promise(() => {}) : Promise.resolve({ artifacts: topics[topic] ?? [] });
    },
  };
}

const people = [{ id: 'p-pd', date: '1985' }, { id: 'p-by', date: '1985' }, { id: 'p-cc0', date: '1985' }, { id: 'p-none', date: '1985' }];
const manifest = {
  year: 1985,
  items: {
    'p-pd': { file: 'p-pd.jpg', credit: 'Archive', license: 'Public domain' },
    'p-by': { file: 'p-by.jpg', credit: 'Someone, CC BY-SA 4.0', license: 'CC BY-SA 4.0' },
    'p-cc0': { file: 'p-cc0.jpg', credit: 'Someone', license: 'CC0' },
    'p-none': { file: 'p-none.jpg', credit: 'Someone' },
  },
};

test('the media index keeps each licence, and only public-domain and CC0 images fly', async () => {
  const items = readManifest(manifest, 1985);
  assert.equal(items['p-by'].license, 'CC BY-SA 4.0');
  const loaded = [];
  const out = await prepareTunnel({
    year: 1985, data: fakeData({ topics: { people } }), media: async () => items,
    loadImage: async (src) => (loaded.push(src), { src }), base: '/media/', deadline: 50,
  });
  const photos = out.specs.filter((s) => s.kind === 'photo').map((s) => s.src);
  assert.deepEqual(photos, ['p-pd.jpg', 'p-cc0.jpg']);
  assert.deepEqual(loaded.sort(), ['/media/1985/p-cc0.jpg', '/media/1985/p-pd.jpg']);
  for (const l of ['CC BY 4.0', 'CC BY-SA 3.0 de', 'PDF', 'pdm', '', null]) assert.equal(flyable(l), false, String(l));
});

test('every licence in the mirrored manifests is judged: none credit-bound may fly', () => {
  for (const year of [1950, 1985, 2001]) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(new URL(`../../media/${year}/manifest.json`, import.meta.url), 'utf8'));
    } catch {
      continue;
    }
    for (const entry of Object.values(doc.items)) {
      if (/^CC BY/i.test(entry.license ?? '')) assert.equal(flyable(entry.license), false, entry.license);
    }
  }
});

test('a year whose index says it has no images never asks for a manifest', async () => {
  let asked = 0;
  await prepareTunnel({ year: 1985, data: fakeData({ images: false }), media: async () => (asked++, {}), loadImage: async () => null, deadline: 50 });
  assert.equal(asked, 0);
});

test('a year that never answers still flies, abstract, by its deadline', async () => {
  const start = Date.now();
  const out = await prepareTunnel({
    year: 1985, data: fakeData({ hang: true }), media: () => new Promise(() => {}), loadImage: () => new Promise(() => {}), deadline: 40,
  });
  assert.ok(Date.now() - start < 1000);
  assert.ok(out.specs.length > 5);
  assert.ok(out.specs.every((s) => !s.src));
});

test('the tunnel music is the registry\'s, played at the tunnel cue', () => {
  assert.equal(SOUND_FILES.TUNNEL_MUSIC, cueFile(MUSIC_CUE));
  assert.equal(SOUND_FILES.TUNNEL_MUSIC, 'music/suno_retro-cosmic-tunnel.ogg');
  assert.ok(tunnelCues().some((c) => c.id === 'TUNNEL_MUSIC'));
  assert.ok(!tunnelCues({ reduced: true }).some((c) => c.id === 'TUNNEL_MUSIC'));
});

test('every tunnel sound cue plays an existing file; stand-ins are flagged', () => {
  for (const { id } of tunnelCues()) {
    if (!(id in SOUND_FILES)) continue;
    assert.ok(existsSync(new URL(`../../public/assets/audio/${SOUND_FILES[id]}`, import.meta.url)), `${id}: ${SOUND_FILES[id]}`);
  }
  for (const id of STAND_INS) {
    assert.ok(SOUND_FILES[id], id);
  }
});

test('the tunnel copy: no whisper tag, the year in the announcement, whisper captions', () => {
  // No "Whisper:" tag: the whispers are text only, with no speaker.
  assert.equal('CAP_TAG_WHISPER' in COPY, false);
  assert.equal(COPY.TXT_TUNNEL_SR_01(1985), 'Travelling to 1985.');
  // The whisper places show lines of the whisper pool:
  // src/audio/voice-cues.js, not the first lines.
  for (const cue of tunnelCues().filter((c) => c.data?.caption)) {
    assert.ok(WHISPER_TAKES.includes(cue.data.line), cue.id);
    assert.equal(cue.data.caption, VOICE_TEXT[cue.data.line], cue.id);
  }
});
