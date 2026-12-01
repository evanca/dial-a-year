// Face texture layout for the jack-o'-lantern (props/pumpkin.js).
// Extracted so the haunt shader (scene/haunts/bind-pumpkin.js) can reference
// these values without duplicating them, and a test can pin them (no Three.js
// dependency here).

// paint() dimensions in canvas pixels.
export const FACE_TEX = Object.freeze({ w: 512, h: 256 });
// Radial glow gradient: centre (w/2, h*0.55), inner r=4, outer r=70.
export const FACE_GLOW = Object.freeze({ x: FACE_TEX.w / 2, y: FACE_TEX.h * 0.55, inner: 4, outer: 70 });
