// The maths of the pin hand-off morph. Pure, so the path,
// the tilt and the cross-fade are unit-tested; flight.js puts them on the
// page. A box is { left, top, width, height } in viewport px, untilted; a
// pose is { box, tilt } with the tilt in degrees.

// One path, two layers: at path progress p both layers sit on one centre
// and one tilt, blended straight from the pin's to the hero's, and keep one
// size relation: the paper always fits inside the hero, matching its width,
// or its height when the paper is the taller shape (a long receipt list on a
// phone would otherwise outgrow the hero and the screen). The paper's scale
// grows straight from 1 to `fitOf`; the hero's is the paper's over `fitOf`,
// so it starts the size of the pin and ends at 1. Heights or widths differ
// by shape; the cross-fade hides that.
export const centre = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

const lerp = (a, b, p) => a + (b - a) * p;

// The paper's scale when it fits inside the hero. A box with no size: 1.
export function fitOf(paper, hero) {
  const s = Math.min(hero.width / paper.width, hero.height / paper.height);
  return Number.isFinite(s) && s > 0 ? s : 1;
}

// The shared pose at p: centre, tilt and the paper's scale.
export function poseAt(from, to, p) {
  const a = centre(from.box);
  const b = centre(to.box);
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), tilt: lerp(from.tilt, to.tilt, p), s: lerp(1, fitOf(from.box, to.box), p) };
}

// The transform that puts a layer whose own layout box is `own` on a pose
// (transform-origin at its centre); `per` is its scale per paper scale.
export function placeOn(own, pose, per = 1) {
  const c = centre(own);
  return {
    translate: `${round(pose.x - c.x)}px ${round(pose.y - c.y)}px`,
    rotate: `${round(pose.tilt)}deg`,
    scale: String(round(pose.s * per)),
  };
}
const round = (n) => Math.round(n * 1e5) / 1e5;

// Two keyframes per layer are exact: translate, rotate and scale are each
// straight in p, so the browser's own blend between the ends IS the path.
export function pathFrames(layer, from, to) {
  const [own, per] = layer === 'hero' ? [to.box, 1 / fitOf(from.box, to.box)] : [from.box, 1];
  return [placeOn(own, poseAt(from, to, 0), per), placeOn(own, poseAt(from, to, 1), per)];
}

// The cross-fade, in fractions of the flight's time (linear in time, so it
// sits over the middle of the travel, not its slow ends). The hero comes in
// under the copy before the copy goes: their opacities never sum below 1,
// so the object is never see-through. The copy is on top.
export const FADE = { hero: [0.3, 0.6], copy: [0.45, 0.75] };

const ramp = ([a, b], t) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const crossfade = (t) => ({ hero: ramp(FADE.hero, t), copy: 1 - ramp(FADE.copy, t) });

export function fadeFrames(layer) {
  const [a, b] = FADE[layer];
  const [start, end] = layer === 'hero' ? [0, 1] : [1, 0];
  return [{ opacity: start, offset: 0 }, { opacity: start, offset: a }, { opacity: end, offset: b }, { opacity: end, offset: 1 }];
}

// A computed `rotate` ('-2.4deg', '0.1rad', '0.01turn', 'none', or with an
// axis: 'z 3deg') in degrees.
const UNITS = { deg: 1, rad: 180 / Math.PI, turn: 360, grad: 0.9 };
export function degrees(rotate) {
  const m = /(-?[\d.]+(?:e-?\d+)?)(deg|rad|turn|grad)\s*$/.exec(String(rotate ?? '').trim());
  return m ? Number(m[1]) * UNITS[m[2]] : 0;
}
