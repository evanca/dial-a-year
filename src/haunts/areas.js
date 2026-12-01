// Hover and tap areas. The room view is divided between the haunts:
// every point of the screen belongs to exactly one haunt, so areas never
// overlap and leave no gap. Pure maths on plain screen points; the scene
// projects the anchors (scene/haunts/areas.js).
//
// A site is { id, x, y, r } in CSS pixels: the centre of the haunt's object
// and its size on screen. A point goes to the site with the least
// distance / sqrt(r): a big object owns more room than a small one, but the
// square root keeps a big one (the phone) from swallowing a small one beside it.

// Every area is at least this wide: no site is smaller on screen.
export const MIN_AREA_PX = 44;

// The id whose area holds the point, or null with no sites.
export function areaAt(sites, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const site of sites) {
    const d = Math.hypot(site.x - x, site.y - y) / Math.sqrt(Math.max(site.r, MIN_AREA_PX / 2));
    if (d < bestD) {
      bestD = d;
      best = site.id;
    }
  }
  return best;
}
