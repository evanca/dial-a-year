// The one audio system every scene plays through.
// - The AudioContext is created only by unlock(), which a user gesture calls;
//   before that, play() is a silent no-op, so nothing is queued to burst out.
//   onUnlock() tells scenes when they can start their loops.
// - Six gain buses feed a master gain (volume, mute), then a limiter, so a
//   loud stinger never jumps above the player's level.
// - Levels come from mixLevels() and glide (setTargetAtTime), never jump.
// - It follows the settings store: mute, Muted and Gentle apply live.
// - duck(name) dips buses for a beat through a duck gain after each
//   bus (ducks.js): linear ramps, the deepest duck wins, mute stays mute.
// Captions do not depend on any of this; see captions.js.
import { createDuckSet, rampGain } from './ducks.js';
import { BUSES, mixLevels } from './mix.js';

// Time constant of each glide: about 95% there after three of these.
const GLIDE = 0.08;
// A sound cut short by `duration` fades out over this long.
const TAIL_MS = 400;

const SILENT = Object.freeze({ playing: false, stop() {}, fade() {} });

export function createAudioDirector({ settings, createContext = () => new globalThis.AudioContext(), volume: startVolume = 1 }) {
  let context = null;
  let master = null;
  let volume = startVolume;
  const buses = {};
  const unlockListeners = new Set();
  const stateListeners = new Set();
  const sounding = new Map(BUSES.map((bus) => [bus, new Set()]));
  const ducks = createDuckSet();
  const duckNodes = {};
  const duckTargets = {};

  // Ramps each duck gain to the deepest duck on its bus: down over the
  // attack of the duck that started, up over the release of the one that
  // ended. A bus whose depth did not change is left alone.
  function rampDucks(ms) {
    if (!context) return;
    for (const bus of BUSES) {
      const to = ducks.level(bus);
      if (duckTargets[bus] === to) continue;
      duckTargets[bus] = to;
      rampGain(duckNodes[bus].gain, to, ms, context.currentTime);
    }
  }

  function build() {
    context = createContext();
    context.onstatechange = () => {
      for (const listener of [...stateListeners]) listener(context.state);
    };
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    master = context.createGain();
    master.connect(limiter);
    limiter.connect(context.destination);
    for (const bus of BUSES) {
      buses[bus] = context.createGain();
      duckNodes[bus] = context.createGain();
      // A duck already on before unlock holds from the first sound.
      duckTargets[bus] = ducks.level(bus);
      duckNodes[bus].gain.setValueAtTime(duckTargets[bus], context.currentTime);
      buses[bus].connect(duckNodes[bus]).connect(master);
    }
    apply();
  }

  function glide(node, level) {
    const now = context.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(level, now, GLIDE);
  }

  function apply() {
    if (!context) return;
    const active = new Set(BUSES.filter((bus) => sounding.get(bus).size > 0));
    const levels = mixLevels({ active, volume, soundOn: settings.soundOn, intensity: settings.values.intensity });
    glide(master, levels.master);
    for (const bus of BUSES) glide(buses[bus], levels.buses[bus]);
  }

  const unsubscribe = settings.subscribe(apply);

  return {
    buses,
    get master() {
      return master;
    },
    get unlocked() {
      return context !== null;
    },

    // The context's state: 'none' before unlock(), then the browser's
    // ('suspended' while it still blocks sound, 'running' once it plays).
    get state() {
      return context?.state ?? 'none';
    },

    // Call from a pointer or key handler. Safe to call on every gesture.
    // Resolves true once the context runs, false if the browser refused.
    unlock() {
      if (!context) {
        build();
        for (const listener of [...unlockListeners]) listener();
      }
      if (context.state === 'running') return Promise.resolve(true);
      return context.resume().then(() => context.state === 'running', () => false);
    },

    // Runs on every context state change (the browser suspends or resumes it).
    onStateChange(listener) {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },

    // Runs once audio exists, e.g. to start the room's ambience loop.
    // Sounds asked for before that are dropped, never queued.
    onUnlock(listener) {
      if (context) {
        listener();
        return () => {};
      }
      unlockListeners.add(listener);
      return () => unlockListeners.delete(listener);
    },

    // Decodes fetched bytes into a buffer. Needs the context, so before
    // unlock() it resolves null rather than creating one.
    async decode(bytes) {
      if (!context) return null;
      return context.decodeAudioData(bytes);
    },

    // Plays a decoded buffer on a bus. Returns { playing, stop(), fade() }.
    // `gain` (0–1) sets this sound's own level on its bus and `fadeIn` (ms)
    // rises to it from silence; either gives the sound a gain node, which
    // fade(level, ms) glides later. Plain sounds feed the bus directly.
    // `duration` (ms) plays only the start of a long file: it fades out over
    // its last TAIL_MS and stops there, so the cut never clicks.
    // `rate` is the playback rate: 0.5 plays an octave down at half speed.
    play({ bus, buffer, loop = false, gain = 1, fadeIn = 0, duration = 0, rate = 1 }) {
      if (!sounding.has(bus)) throw new Error(`audio: unknown bus "${bus}"`);
      // With sound off it still plays, at master 0, so Unmute brings a
      // running loop in mid-way instead of needing every scene to replay it.
      if (!context || !buffer) return SILENT;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      if (rate !== 1) source.playbackRate.value = rate;
      const level = gain !== 1 || fadeIn > 0 || duration > 0 ? context.createGain() : null;
      // About 95% of the way there after `ms`; never a jump in loudness.
      const fadeTo = (value, ms) => {
        const now = context.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(value, now, Math.max(ms, 30) / 3000);
      };
      if (level) {
        level.gain.setValueAtTime(fadeIn > 0 ? 0 : gain, context.currentTime);
        if (fadeIn > 0) fadeTo(gain, fadeIn);
        source.connect(level).connect(buses[bus]);
      } else {
        source.connect(buses[bus]);
      }
      const handle = {
        playing: true,
        fade(value, ms) {
          if (handle.playing && level) fadeTo(value, ms);
        },
        stop() {
          if (!handle.playing) return;
          ended();
          try {
            source.stop();
          } catch {
            // already stopped by the browser
          }
        },
      };
      function ended() {
        if (!handle.playing) return;
        handle.playing = false;
        sounding.get(bus).delete(handle);
        source.disconnect();
        level?.disconnect();
        apply();
      }
      source.onended = ended;
      sounding.get(bus).add(handle);
      const start = context.currentTime;
      source.start();
      if (duration > 0) {
        const tail = Math.min(TAIL_MS, duration);
        level.gain.setTargetAtTime(0, start + (duration - tail) / 1000, tail / 3000);
        source.stop(start + duration / 1000);
      }
      apply();
      return handle;
    },

    // Starts (or replaces) a named duck: { buses: { ambience: -4 }, attack,
    // release }, depths in dB, times in ms. Works before unlock too.
    duck(name, spec) {
      rampDucks(ducks.set(name, spec));
    },
    // Ends a duck over its release, or over `ms` when given.
    unduck(name, ms) {
      const release = ducks.clear(name);
      if (release !== null) rampDucks(ms ?? release);
    },
    // The duck multiplier on a bus now (1 when nothing ducks it).
    ducked: (bus) => ducks.level(bus),

    setVolume(value) {
      volume = value;
      apply();
    },

    dispose() {
      unsubscribe();
      for (const set of sounding.values()) for (const handle of [...set]) handle.stop();
      context?.close().catch(() => {});
    },
  };
}
