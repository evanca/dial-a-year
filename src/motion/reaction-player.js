import { EASE } from './easing.js';

// Plays reactions: sets of tracks that drive named channels (light
// strengths, rotations, progress values) plus cues fired on a timeline.
//
// A reaction is { id, tracks: { channel: track }, cues?: [{ at, id }],
// lasting?: [channel], reduced?: variant, gentle?: variant }, where a variant
// replaces `tracks` and `cues` (omit a channel to leave it still). With
// reduced motion the `reduced` variant plays; with gentle intensity the
// `gentle` variant (no flashes, no shake) plays; with both, `reduced` wins.
//
// Interrupting never jumps and never overshoots: when a new track takes a
// channel, the channel cross-fades over BLEND_MS from the value it had to
// the new track, so it always stays between the two. A track whose first key
// is 'current' starts from the channel's value instead and needs no blend.
// A finished track holds its last value, so lasting changes stay; a channel
// listed in `lasting` that has left its rest value is left alone when the
// reaction plays again, even mid-way (the note never climbs back up the wall).
//
// A cue with `channel` belongs to that channel's movement, not to the
// sequence: it fires `at` ms into the channel's track, so it keeps time with
// the object even when the rest of the reaction is interrupted. If the channel
// eases to rest first, an essential cue fires when it arrives (the receiver
// slammed onto the cradle by a settle still clunks) and the others are
// dropped; if another reaction takes the channel, its own cues replace them.

export const BLEND_MS = 300;

export function createReactionPlayer({ channels, timeline, preference, intensity = () => 'normal' }) {
  const names = Object.keys(channels);
  const state = {};
  for (const name of names) {
    state[name] = { track: null, start: 0, hold: channels[name].rest, from: null, blendStart: 0, cues: [] };
  }
  let playing = null;

  function base(s, now) {
    return s.track ? s.track.sample(now - s.start) : s.hold;
  }

  function value(name, now) {
    const s = state[name];
    if (s.from === null) return base(s, now);
    const k = Math.min(1, (now - s.blendStart) / BLEND_MS);
    const target = base(s, now);
    if (k >= 1) {
      s.from = null;
      return target;
    }
    return s.from + (target - s.from) * EASE.out(k);
  }

  // Gives a channel a new track (or a rest value), cross-fading from where it is.
  function retake(name, now, track, hold) {
    const s = state[name];
    const current = value(name, now);
    const bound = track?.from ? track.from(current) : track;
    s.track = bound;
    s.start = now;
    s.hold = hold ?? bound.sample(bound.duration);
    s.from = track?.from || Math.abs(base(s, now) - current) < 1e-9 ? null : current;
    s.blendStart = now;
    // A new reaction brings its own cues; easing to rest keeps the essential ones.
    const arrival = s.from === null ? 0 : BLEND_MS;
    s.cues = track ? [] : s.cues.filter(({ cue }) => cue.essential).map(({ cue }) => ({ at: arrival, cue }));
  }

  function fireDue(name, now) {
    const s = state[name];
    while (s.cues.length && s.cues[0].at <= now - s.start) timeline?.fire(s.cues.shift().cue);
  }

  function variant(reaction) {
    const reduced = preference?.reduced ?? false;
    const gentle = intensity() === 'gentle';
    if (reduced && reaction.reduced) return reaction.reduced;
    if (gentle && reaction.gentle) return reaction.gentle;
    return reaction;
  }

  return {
    get playing() {
      return playing;
    },

    value(name, now) {
      return value(name, now);
    },

    // Plays a reaction from `now`. `cues: false` plays it silently (previews).
    play(reaction, { now, cues = true }) {
      const chosen = variant(reaction);
      const tracks = Object.entries(chosen.tracks ?? {});
      for (const [name] of tracks) {
        if (!state[name]) throw new Error(`Reaction ${reaction.id} drives unknown channel "${name}"`);
      }
      const lasting = new Set(reaction.lasting ?? []);
      const taken = new Set();
      let end = now;
      for (const [name, track] of tracks) {
        if (lasting.has(name) && Math.abs(value(name, now) - channels[name].rest) > 1e-9) continue;
        retake(name, now, track);
        taken.add(name);
        end = Math.max(end, now + state[name].track.duration);
      }
      const sequence = [];
      for (const cue of chosen.cues ?? []) {
        if (!cue.channel) sequence.push(cue);
        else if (!state[cue.channel]) throw new Error(`Cue ${cue.id} is tied to unknown channel "${cue.channel}"`);
        else if (cues && taken.has(cue.channel)) state[cue.channel].cues.push({ at: cue.at, cue });
      }
      for (const name of taken) state[name].cues.sort((a, b) => a.at - b.at);
      playing = { id: reaction.id, end };
      if (timeline && cues && sequence.length) timeline.play(sequence, { now });
      return chosen;
    },

    // Eases channels back to rest from wherever they are (redial, skip).
    // Cues still due that are marked essential fire now; the rest are dropped.
    rest(channelNames = names, { now }) {
      for (const name of channelNames) retake(name, now, null, channels[name].rest);
      playing = null;
      timeline?.finish();
    },

    // Jumps everything to rest with no blend (scene reset).
    reset() {
      for (const name of names) {
        Object.assign(state[name], { track: null, hold: channels[name].rest, from: null, cues: [] });
        channels[name].set(channels[name].rest);
      }
      playing = null;
      timeline?.cancel();
    },

    // Writes every channel for this frame. Returns true while anything moves.
    update(now) {
      let moving = false;
      for (const name of names) {
        const s = state[name];
        channels[name].set(value(name, now));
        fireDue(name, now);
        if (s.cues.length) moving = true;
        if (s.from !== null) moving = true;
        if (s.track && now - s.start < s.track.duration) moving = true;
      }
      if (timeline?.update(now)) moving = true;
      if (playing && now >= playing.end && !moving) playing = null;
      return moving;
    },
  };
}
