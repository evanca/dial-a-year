// Is an effect inside the camera frame? Pure maths on plain numbers, so the
// rule is tested without a renderer. `planes` are the six frustum planes
// ({ normal: { x, y, z }, constant }, pointing inward, as three.js builds
// them); the whole sphere must be inside, so a portrait crop that cuts the
// window or the CRT counts as out of view.
export function sphereInside(planes, center, radius) {
  return planes.every(({ normal: n, constant }) => n.x * center.x + n.y * center.y + n.z * center.z + constant >= radius);
}

// Width in CSS pixels between two points already projected to normalized
// device coordinates (x in -1…1), on a canvas `width` px wide.
export function screenWidth(a, b, width) {
  return (Math.abs(a.x - b.x) / 2) * width;
}

// The polaroid swap needs the photo at least this wide on screen.
export const MIN_PHOTO_PX = 60;
