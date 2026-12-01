// Dialling with a pointer, as a mouse player does: press in a finger hole,
// drag the wheel clockwise past the finger stop, let go.
//
// The page has no hook for the 3D projection, so the hole is found through
// #dial-hit, the oval the page fits over the dial on screen: its box spans
// PLATE_RADIUS + 0.03 dial units each way from the dial's centre, and the
// camera faces the dial, so dial-plane points map onto the box linearly.
// The cursor confirms the aim: over a hole the page shows `grab`.
import { DIGITS, HOLE_RING_RADIUS, STOP_ANGLE, holeAngle } from '../../src/dial/geometry.js';
import { PLATE_RADIUS } from '../../src/scene/phone/dial-layout.js';

const HIT_RADIUS = PLATE_RADIUS + 0.03;
const DEG = Math.PI / 180;
// Small steps: the dial ignores a pointer that leaps more than 100°.
const STEP = 6 * DEG;
// Past the stop, so the hole surely reaches it.
const OVERSHOOT = 30 * DEG;

const hitBox = (page) => page.evaluate(`(() => {
  const hit = document.getElementById('dial-hit');
  if (hit.hidden) return null;
  const r = hit.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, rx: r.width / 2, ry: r.height / 2 };
})()`);

function toScreen({ cx, cy, rx, ry }, angle) {
  const x = Math.cos(angle) * HOLE_RING_RADIUS;
  const y = Math.sin(angle) * HOLE_RING_RADIUS;
  return { x: cx + (x / HIT_RADIUS) * rx, y: cy - (y / HIT_RADIUS) * ry };
}

const mouse = (page, type, { x, y }, down) => page.send('Input.dispatchMouseEvent', {
  type, x, y, button: down || type !== 'mouseMoved' ? 'left' : 'none', buttons: down ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1,
});

// Drags `digit` from its hole to the stop and lets go.
export async function dragDigit(page, digit) {
  const box = await hitBox(page);
  if (!box) throw new Error('the dial target #dial-hit is hidden');
  const start = holeAngle(DIGITS.indexOf(digit));
  const at = toScreen(box, start);
  const top = await page.evaluate(`document.elementFromPoint(${at.x}, ${at.y})?.id ?? null`);
  if (top !== 'dial-hit') throw new Error(`hole ${digit} at (${at.x}, ${at.y}) is covered by #${top}`);
  await mouse(page, 'mouseMoved', at, false);
  await page.waitFor(`document.getElementById('dial-hit').style.cursor === 'grab'`, { what: `the grab cursor over hole ${digit}` });
  await mouse(page, 'mousePressed', at, true);
  for (let angle = start - STEP; angle > STOP_ANGLE - OVERSHOOT; angle -= STEP) {
    await mouse(page, 'mouseMoved', toScreen(box, angle), true);
  }
  await mouse(page, 'mouseReleased', toScreen(box, STOP_ANGLE - OVERSHOOT), true);
}
