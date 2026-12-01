import { createTween } from './tween.js';
import { planMotion } from './reduced-motion.js';
import { SHOTS, poseFor } from './shots.js';

// Moves the camera between named shots. Every move starts from where the
// camera is right now, at its current speed, so rapid shot changes never jump.
// With reduced motion a move cuts (or shortens, or asks for a fade) as its
// spec declares.

export const DEFAULT_MOVE = Object.freeze({ duration: 1400, ease: 'dolly', reduced: 'cut' });

// `onFade({ duration, cut })`: for a 'fade' fallback the overlay fades out,
// calls `cut()` once the screen is covered, then fades back in. Without
// `onFade` the move simply cuts.
export function createCameraDirector({ preference, initialShot, aspect = 1, shots = SHOTS, onFade } = {}) {
  if (!shots[initialShot]) throw new Error(`Unknown shot "${initialShot}"`);
  let shot = initialShot;
  let currentAspect = aspect;
  let pendingCut = null;
  const tween = createTween(poseFor(shots[shot], currentAspect));

  function target() {
    return poseFor(shots[shot], currentAspect);
  }

  // Reduced motion switched on mid-glide: finish the move at once.
  const unsubscribe = preference?.subscribe?.((reduced) => {
    if (reduced && tween.moving) tween.set(target());
  });

  return {
    // [px, py, pz, tx, ty, tz]; read it after update().
    pose: tween.value,

    get shot() {
      return shot;
    },

    get moving() {
      return tween.moving;
    },

    goTo(name, { now, ...move } = {}) {
      if (!shots[name]) throw new Error(`Unknown shot "${name}"`);
      if (name === shot && !tween.moving) return;
      shot = name;
      pendingCut = null;
      const plan = planMotion({ ...DEFAULT_MOVE, ...move }, preference?.reduced ?? false);
      if (plan.kind === 'animate') {
        tween.to(target(), { now, duration: plan.duration, ease: plan.ease });
      } else if (plan.kind === 'fade' && onFade) {
        tween.stop();
        // Only the latest fade may cut; an older one finishing late is ignored.
        const cut = () => {
          if (pendingCut === cut) tween.set(target());
          pendingCut = null;
        };
        pendingCut = cut;
        onFade({ duration: plan.duration, cut });
      } else {
        tween.set(target());
      }
    },

    setAspect(nextAspect, { now }) {
      const next = poseFor(shots[shot], nextAspect); // throws on a bad aspect, before anything changes
      currentAspect = nextAspect;
      if (pendingCut) return; // the coming cut reads the new aspect
      tween.retarget(next, { now });
    },

    dispose() {
      unsubscribe?.();
    },

    update(now) {
      return tween.update(now);
    },
  };
}
