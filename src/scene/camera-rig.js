import { createCameraDirector, FOV } from '../motion/index.js';

// The app's views, mapped onto the shared shots. The dare (S02) has a
// portrait shot of its own, which keeps the corkboard note in frame; so do
// the call's (S04 phone, S05 receiver), which keep the fallen note in view,
// and the room's, which keeps the window in view.
// S01 starts at the establishing shot and glides to the desk (`room`).
const SHOT_FOR_VIEW = {
  establish: 'S01_establish', room: 'S01_desk', dare: 'S02_words', dial: 'S03_dial', phone: 'S04_phone', receiver: 'S05_receiver',
};
const PORTRAIT_SHOT = {
  room: 'S01_desk_portrait', dare: 'S02_words_portrait', phone: 'S04_phone_portrait', receiver: 'S05_receiver_portrait',
};
export const shotFor = (view, aspect) => (aspect < 1 && PORTRAIT_SHOT[view]) || SHOT_FOR_VIEW[view];
// How far the room stretches inward at full effect (degrees of extra FOV).
const STRETCH_FOV = 26;

// Moves the camera between views with the shared motion core: every move
// starts from the camera's current position and speed, so rapid clicks never
// jump. Reduced motion cuts instead.
//
// Reactions layer two effects on top of the framed shot:
//   stretch  a dolly zoom: the view widens while the camera moves in, so the
//            target keeps its size and the room seems to pull away (0–1);
//   shake    a small offset of camera and target together (scene units).
export function createCameraRig(camera, { preference, initialView = 'room' }) {
  let view = initialView;
  const director = createCameraDirector({ preference, initialShot: SHOT_FOR_VIEW[view] });
  const effects = { stretch: 0, shakeX: 0, shakeY: 0 };

  function apply() {
    const [px, py, pz, tx, ty, tz] = director.pose;
    const fov = FOV + STRETCH_FOV * effects.stretch;
    // Same target size: distance scales with tan(FOV/2).
    const k = Math.tan((FOV * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
    const { shakeX: sx, shakeY: sy } = effects;
    camera.position.set(tx + (px - tx) * k + sx, ty + (py - ty) * k + sy, tz + (pz - tz) * k);
    camera.lookAt(tx + sx, ty + sy, tz);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
  apply();

  return {
    get view() {
      return view;
    },

    get moving() {
      return director.moving;
    },

    setAspect(aspect, now) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      director.setAspect(aspect, { now });
      // Turning the screen can swap the shot (the dare's portrait framing).
      // The same shot keeps its move (the S01 pass), already retargeted.
      const shot = shotFor(view, aspect);
      if (shot !== director.shot) director.goTo(shot, { now });
      apply();
    },

    // `move` overrides the default glide ({ duration, ease, reduced }; duration in ms).
    goTo(nextView, now, move = {}) {
      view = nextView;
      director.goTo(shotFor(view, camera.aspect), { now, ...move });
      apply();
    },

    setEffects(next) {
      Object.assign(effects, next);
      apply();
    },

    // Advances the move. Returns true while the camera is still travelling.
    update(now) {
      const moving = director.update(now);
      apply();
      return moving;
    },
  };
}
