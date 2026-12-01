// Named camera shots for scenes S01–S09.
//
// A shot frames a box of `width` × `height` world units around `target`,
// seen from along `axis`. The camera backs off until the whole box fits the
// screen, so framing adapts to any aspect ratio: tall phones crop nothing
// that matters, wide screens show more room. `minDistance` stops close-ups
// from pushing through the object.
//
// Coordinates follow the room layout of app/main (phone at the
// origin, wall at z = -3.5). Move them with the room.

export const FOV = 38;

const dialTilt = 0.52;

export const SHOTS = Object.freeze({
  // S01: establishing frame, then a slow advance to the desk.
  S01_establish: { target: [0, 2.4, -1.2], axis: [0, 0.08, 1], width: 6.2, height: 10.6 },
  S01_desk: { target: [0, 2.6, -1.2], axis: [0, 0.05, 1], width: 4.4, height: 8.4 },
  // S01 room on tall screens: seen from the right and panned left, so the
  // window (x -6.2..-2.8 on the back wall) sits above the phone, which keeps
  // about 80% of its S01_desk size; the corkboard, already cut on a phone,
  // leaves the frame.
  S01_desk_portrait: { target: [-1.7, 3.0, -1.2], axis: [0.6, 0.08, 1], width: 5.0, height: 8.4 },
  // S02: minimal forward drift; the challenge words sit in this sightline.
  S02_words: { target: [0, 2.7, -1.2], axis: [0, 0.05, 1], width: 4.1, height: 7.8 },
  // S02 on tall screens: shifted right so the corkboard note (x 3.3) stays in
  // frame above the dare, which covers the lower half of a phone.
  S02_words_portrait: { target: [1.5, 3.2, -1.2], axis: [0, 0.05, 1], width: 4.6, height: 7.8 },
  // S03: on the dial's own axis, holes large and legible.
  S03_dial: {
    target: [0, 0.7, 0.77],
    axis: [0, Math.sin(dialTilt), Math.cos(dialTilt)],
    width: 1.15,
    height: 1.4,
    minDistance: 1.9,
  },
  // S04–S05: phone and receiver.
  // S04 frames the whole phone and, beside it, the fallen note (x 1.9,
  // z -1.85 on the desk) in the left two thirds; the call card takes the rest.
  // Seen from above and a little left, so the candy bowl never hides it.
  S04_phone: { target: [1.5, 0.5, -0.6], axis: [-0.1, 0.7, 1], width: 8.8, height: 3.6 },
  // S05 rises and turns a little for the floating receiver.
  S05_receiver: { target: [1.4, 0.7, -0.5], axis: [-0.06, 0.6, 1], width: 8.2, height: 3.4 },
  // S04–S05 on tall screens: phone and note side by side above the card,
  // which covers the lower half.
  S04_phone_portrait: { target: [0.75, -0.55, -0.6], axis: [-0.1, 0.85, 1], width: 4.9, height: 6 },
  S05_receiver_portrait: { target: [0.8, -0.45, -0.5], axis: [-0.08, 0.8, 1], width: 4.7, height: 6 },
  // S06: push into the receiver; the tunnel scene takes over from here.
  S06_tunnel_entry: { target: [0, 1.3, 0.2], axis: [0, 0.2, 1], width: 0.9, height: 0.7, minDistance: 0.6 },
  // S07: corkboard nearly front-facing; pins open in the HTML overlay.
  S07_board: { target: [2.2, 4.4, -3.36], axis: [-0.08, -0.05, 1], width: 5.2, height: 3.8 },
  // S09: back to a wider room view before the lights fade.
  S09_wide: { target: [0, 2.4, -1.2], axis: [0, 0.06, 1], width: 5.6, height: 9.8 },
});

// Camera pose as six numbers [px, py, pz, tx, ty, tz], ready for a tween.
export function poseFor(shot, aspect, fov = FOV) {
  if (!(aspect > 0 && Number.isFinite(aspect))) throw new Error(`Bad aspect ratio ${aspect}`);
  const [ax, ay, az] = shot.axis;
  const length = Math.hypot(ax, ay, az);
  const tanHalf = Math.tan((fov * Math.PI) / 360);
  const distance = Math.max(
    shot.minDistance ?? 0,
    shot.height / 2 / tanHalf,
    shot.width / 2 / (tanHalf * aspect),
  );
  const [tx, ty, tz] = shot.target;
  const k = distance / length;
  return [tx + ax * k, ty + ay * k, tz + az * k, tx, ty, tz];
}
