// The tunnel's own cue list and player: one AudioContext
// (made after the player's gesture: the start click in the app, the
// player's earlier presses in the game), one buffer per cue. The whispers
// have no voice (text only, ui.js). Stand-ins (STAND_INS) sound the cues whose own file is missing.
// `soundOn()` is read at every cue, and `silence()` cuts everything
// when the player mutes. The
// music is the registry's (src/audio/cues.js), at its music-layer level.
import { CUES, cueFile, cueLevel } from '../audio/cues.js';

export const MUSIC_CUE = 'music/time_tunnel_retro_cosmic';
// The music enters 2.6 s into its file, so the file's swell (it peaks 11 s
// in) rises through the collapse and lands on the click.
export const MUSIC_OFFSET = 2.6;

export const SOUND_FILES = Object.freeze({
  AMB_RAIN_OUT: 'ambience/freesound_rain_loop_unfiltered.ogg',
  ROOM_STRETCH_CREAK: 'sfx/kenney_creak3.ogg', // stand-in for horror/room_stretch_creak
  VORTEX_SUCTION_RISE: 'horror/suno_supernatural_whoosh_a.mp3', // stand-in for horror/vortex_suction_rise
  TUNNEL_MUSIC: cueFile(MUSIC_CUE),
  TUNNEL_FINAL_COLLAPSE: 'horror/suno_low_horror_impact_b.mp3', // stand-in for horror/tunnel_final_collapse
  TUNNEL_CLICK: 'sfx/kenney_metallatch.ogg', // stand-in for horror/tunnel_final_mechanical_click
});

// Cues sounded by a stand-in until their target asset exists.
export const STAND_INS = Object.freeze(['ROOM_STRETCH_CREAK', 'VORTEX_SUCTION_RISE', 'TUNNEL_FINAL_COLLAPSE', 'TUNNEL_CLICK']);

export const soundUrl = (id, root) => (SOUND_FILES[id] ? root + SOUND_FILES[id].split('/').map(encodeURIComponent).join('/') : null);

export function createSound({ root, soundOn = () => true, intensity = () => 'standard', Context = globalThis.AudioContext } = {}) {
  let ctx = null;
  const buffers = new Map();
  const live = new Set();

  async function load(id) {
    const src = soundUrl(id, root);
    if (!src || !ctx) return null;
    if (!buffers.has(id)) {
      buffers.set(id, fetch(src).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => null));
    }
    return buffers.get(id);
  }

  // Each cue's chain: source → (filter) → gain → destination.
  function chain(id, now) {
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    let head = gain;
    if (id === 'AMB_RAIN_OUT') {
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.setValueAtTime(9000, now);
      low.frequency.exponentialRampToValueAtTime(260, now + 2.2);
      low.connect(head);
      head = low;
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.linearRampToValueAtTime(0, now + 2.6);
    } else if (id === 'VORTEX_SUCTION_RISE') {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.45, now + 1.5);
    } else if (id === 'TUNNEL_MUSIC') {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(cueLevel(MUSIC_CUE, { intensity: intensity() }), now + CUES[MUSIC_CUE].fadeIn / 1000);
    } else if (id === 'ROOM_STRETCH_CREAK') gain.gain.value = 0.5;
    else if (id === 'TUNNEL_FINAL_COLLAPSE') gain.gain.value = 0.35; // cut dead by the click 1.3 s in
    return { head, gain };
  }

  return {
    // Inside the user's click: the only place the context may be made.
    unlock() {
      if (!soundOn() || !Context) return;
      try {
        ctx ??= new Context();
      } catch {
        return; // no audio: cues stay silent, captions carry the lines
      }
      ctx.resume?.().catch?.(() => {});
      for (const id of Object.keys(SOUND_FILES)) load(id);
    },
    async play(id) {
      if (!soundOn()) return;
      const buffer = await load(id);
      if (!buffer || !soundOn()) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      if (id === 'ROOM_STRETCH_CREAK') src.playbackRate.value = 0.6;
      // A hold for data can outlast the file: the music loops on from
      // its entry point until the click cuts it.
      if (id === 'TUNNEL_MUSIC') {
        src.loop = true;
        src.loopStart = MUSIC_OFFSET;
      }
      const { head, gain } = chain(id, now);
      src.connect(head);
      src.start(now, id === 'TUNNEL_MUSIC' ? MUSIC_OFFSET : 0);
      const entry = { src, gain };
      live.add(entry);
      src.onended = () => live.delete(entry);
    },
    // The click: everything else stops dead first.
    cut() {
      if (!ctx) return;
      const now = ctx.currentTime;
      for (const entry of [...live]) {
        const { src, gain } = entry;
        live.delete(entry);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.012);
        src.stop(now + 0.02);
      }
    },
    // Mute: everything stops dead.
    silence() {
      this.cut();
    },
    dispose() {
      ctx?.close().catch?.(() => {});
      ctx = null;
    },
  };
}
