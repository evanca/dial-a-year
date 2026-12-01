import { createTween, EASE, planMotion } from '../motion/index.js';
import { DIGITS, PULSE_ANGLE, PULSE_OFFSET, angleDelta, holeAt, travelFor } from './geometry.js';

// The rotary dial as a machine, free of rendering and DOM. Feed it pointer
// points in the dial plane; read `rotation` (radians, clockwise) every frame.
//
//   idle ──press on a hole──▶ dragging ──release──▶ returning ──▶ idle
//                                                    (digit committed here
//                                                     if the hole reached the stop)
//
// Input is locked while the wheel winds or returns, so one drag can never
// count twice. Number keys play the same wind and return, queued in order.

const DEG = Math.PI / 180;
// The hole must come this close to the finger stop to count.
const COMMIT_SLACK = 10 * DEG;
// Points this close to the centre give no stable angle; they are ignored.
const DEAD_ZONE = 0.06;
// A pointer that leaps further than this between events is a glitch.
const MAX_STEP = 100 * DEG;
// Governor speed of the return, like a real dial: about ten pulses a second.
const RETURN_SPEED = 300 * DEG / 1000;
const RETURN_SETTLE_MS = 60;
const WIND_MS = 220;
const REDUCED_MS = 160;
const MAX_QUEUE = 4;

// Governor: steady speed with a soft release and a soft landing.
const governor = (t) => 0.7 * t + 0.3 * EASE.inOut(t);

export function createDialMechanism({ preference, onDigit, onPulse, onStop, onLock } = {}) {
  const tween = createTween([0]);
  let phase = 'idle';
  let hole = -1;
  let lastAngle = 0;
  let commit = false;
  let reachedStop = false;
  const queue = [];

  const reduced = () => preference?.reduced ?? false;

  function setPhase(next) {
    const wasLocked = phase === 'winding' || phase === 'returning';
    phase = next;
    const locked = phase === 'winding' || phase === 'returning';
    if (locked !== wasLocked) onLock?.(locked);
  }

  function startReturn(now) {
    const rotation = tween.value[0];
    const spec = {
      duration: rotation / RETURN_SPEED + RETURN_SETTLE_MS,
      ease: governor,
      reduced: { duration: Math.min(REDUCED_MS, rotation / RETURN_SPEED + RETURN_SETTLE_MS) },
    };
    const plan = planMotion(spec, reduced());
    setPhase('returning');
    tween.to([0], { now, duration: plan.duration, ease: plan.ease });
  }

  function finishReturn() {
    const digit = commit ? DIGITS[hole] : null;
    hole = -1;
    commit = false;
    setPhase('idle');
    if (digit !== null) onDigit?.(digit);
  }

  function startQueued(now) {
    while (phase === 'idle' && queue.length) {
      const digit = queue.shift();
      hole = DIGITS.indexOf(digit);
      commit = true;
      if (reduced()) {
        finishReturn();
        continue;
      }
      setPhase('winding');
      tween.to([travelFor(hole)], { now, duration: WIND_MS, ease: 'out' });
    }
  }

  return {
    get phase() {
      return phase;
    },

    get locked() {
      return phase === 'winding' || phase === 'returning';
    },

    // Clockwise wheel rotation in radians.
    get rotation() {
      return tween.value[0];
    },

    // The hole being dialled, or -1.
    get hole() {
      return hole;
    },

    // Is there a hole under this dial-plane point right now? (cursor cue)
    holeAt(x, y) {
      return phase === 'idle' ? holeAt(x, y, 0) : -1;
    },

    // A finger or button goes down. Returns true if it caught a hole.
    press(x, y) {
      if (phase !== 'idle') return false;
      const index = holeAt(x, y, 0);
      if (index < 0) return false;
      hole = index;
      lastAngle = Math.atan2(y, x);
      reachedStop = false;
      tween.set([0]);
      setPhase('dragging');
      return true;
    },

    // The finger moves. Only clockwise travel up to the stop is possible.
    move(x, y) {
      if (phase !== 'dragging' || Math.hypot(x, y) < DEAD_ZONE) return;
      const angle = Math.atan2(y, x);
      const step = angleDelta(lastAngle, angle); // clockwise is positive
      lastAngle = angle;
      if (Math.abs(step) > MAX_STEP) return;
      const travel = travelFor(hole);
      const next = Math.min(travel, Math.max(0, tween.value[0] + step));
      tween.set([next]);
      if (next >= travel && !reachedStop) {
        reachedStop = true;
        onStop?.(DIGITS[hole]);
      } else if (next < travel - COMMIT_SLACK) {
        reachedStop = false;
      }
    },

    // The finger lifts: the wheel returns, and counts if it reached the stop.
    release(now) {
      if (phase !== 'dragging') return;
      commit = tween.value[0] >= travelFor(hole) - COMMIT_SLACK;
      startReturn(now);
    },

    // The gesture was cancelled (pointercancel, focus lost): return, no digit.
    cancel(now) {
      if (phase !== 'dragging') return;
      commit = false;
      startReturn(now);
    },

    // A number key: the dial winds and returns by itself. Keys pressed while
    // the dial is busy wait their turn, up to one year's worth.
    dialDigit(digit, now) {
      if (!DIGITS.includes(digit) || queue.length >= MAX_QUEUE) return false;
      queue.push(digit);
      startQueued(now);
      return true;
    },

    // Digits on their way to the buffer: waiting keys, the digit the wheel
    // is dialling, and a drag in progress (it may still count).
    get pending() {
      const inFlight = phase === 'dragging' || (commit && phase !== 'idle');
      return queue.length + (inFlight ? 1 : 0);
    },

    // Delete while digits are on their way: drops only the newest one (the
    // last waiting key, else the digit the wheel is carrying). Returns false
    // when nothing was on its way.
    dropLast() {
      if (queue.length) {
        queue.pop();
        return true;
      }
      if (commit && phase !== 'idle') {
        commit = false;
        return true;
      }
      return false;
    },

    // Hang up / Clear, typed entry or leaving the dial: drops waiting keys,
    // ends a drag, and makes the digit in flight not count. The wheel still
    // returns smoothly.
    abort(now) {
      queue.length = 0;
      commit = false;
      if (phase === 'dragging') startReturn(now);
    },

    // Advances the wheel. Returns true while it is moving.
    update(now) {
      if (phase !== 'winding' && phase !== 'returning') return false;
      const before = tween.value[0];
      const moving = tween.update(now);
      const after = tween.value[0];
      if (phase === 'returning') {
        // One ratchet click per pulse boundary passed: n clicks for digit n.
        // At most one per frame, so a short reduced-motion return still
        // sounds like a ratchet, not one knock.
        const k = Math.floor((before - PULSE_OFFSET) / PULSE_ANGLE);
        if (k >= 1 && PULSE_OFFSET + k * PULSE_ANGLE > after) onPulse?.();
      }
      if (moving) return true;
      if (phase === 'winding') {
        startReturn(now);
        return true;
      }
      finishReturn();
      startQueued(now);
      return phase !== 'idle';
    },
  };
}
