import { easingFor } from './easing.js';

// Tracks: values over time for one channel of a reaction (a light's
// strength, a rotation, a progress). Pure functions of time, so a reaction
// can be sampled at any moment, skipped to its end, or interrupted.
//
//   keys([[0, 1], [250, 2.3, 'out'], [850, 2.3], [1750, 1, 'inOut']])
//     — keyframes: [time ms, value, easing into this key]; a first value of
//       'current' starts from the channel's value at play time
//   shake({ amplitude, frequency, cycles, decay })
//     — a decaying oscillation around 0 that ends exactly at 0
//   delay(ms, track) — the same track, starting later (holds its first value)
//   sum(...tracks) — tracks added together
// 'current' keys are bound by the player, so they only work as a reaction's
// own track: delay() and sum() refuse them.

export function keys(frames) {
  // A first value of 'current' means "from wherever the channel is": the
  // player calls from(value) to bind it when the reaction starts.
  if (frames[0]?.[1] === 'current') {
    const later = frames.slice(1);
    return {
      duration: frames[frames.length - 1][0],
      from: (value) => keys([[frames[0][0], value, frames[0][2]], ...later]),
    };
  }
  const points = frames.map(([at, value, ease = 'linear']) => ({ at, value, ease: easingFor(ease) }));
  for (let i = 1; i < points.length; i++) {
    if (!(points[i].at >= points[i - 1].at)) throw new Error('Keyframes must be in time order');
  }
  const last = points[points.length - 1];
  return {
    duration: last.at,
    sample(t) {
      if (t <= points[0].at) return points[0].value;
      if (t >= last.at) return last.value;
      let i = 1;
      while (points[i].at < t) i++;
      const a = points[i - 1];
      const b = points[i];
      const span = b.at - a.at;
      const k = span > 0 ? b.ease((t - a.at) / span) : 1;
      return a.value + (b.value - a.value) * k;
    },
  };
}

export function shake({ amplitude, frequency, cycles, decay = 3 }) {
  const duration = (cycles / frequency) * 1000;
  return {
    duration,
    sample(t) {
      if (t <= 0 || t >= duration) return 0;
      const s = t / 1000;
      return amplitude * Math.exp(-decay * (t / duration)) * Math.sin(2 * Math.PI * frequency * s);
    },
  };
}

function plain(track) {
  if (track.from) throw new Error("A 'current' keys track must be a reaction's own track, not wrapped");
  return track;
}

export function delay(ms, track) {
  plain(track);
  return {
    duration: ms + track.duration,
    sample: (t) => track.sample(t - ms),
  };
}

export function sum(...tracks) {
  tracks.forEach(plain);
  return {
    duration: Math.max(...tracks.map((t) => t.duration)),
    sample: (t) => tracks.reduce((total, track) => total + track.sample(t), 0),
  };
}
