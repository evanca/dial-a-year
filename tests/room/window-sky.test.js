import { test } from 'node:test';
import assert from 'node:assert/strict';

// The window's sky (src/scene/textures/window.js): the owner's mansion
// picture drawn onto the gradient once it loads, and the gradient alone
// when it fails. A recording 2D context stands in for the canvas.
const calls = [];
const record = () => new Proxy({}, {
  get: (_, key) => (key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...args) => calls.push([key, ...args])),
  set: () => true,
});
const ctx = record();
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) };
// Registers the `three` import hook the scene modules need.
await import('./room-in-node.js');
const { skyTexture, MANSION_URL, PICTURE_RECT, SKY_SIZE } = await import('../../src/scene/textures/window.js');
const { SKY } = await import('../../src/scene/room/window.js');

const drawn = () => calls.filter(([key]) => key === 'drawImage');

test('the picture is drawn into its rect once it loads', async () => {
  calls.length = 0;
  const img = { width: 768, height: 1152 };
  let asked = null;
  const { texture, ready } = skyTexture({ load: async (url) => ((asked = url), img) });
  const version = texture.version;
  assert.equal(drawn().length, 0, 'nothing drawn before the load');
  assert.equal(await ready, true);
  assert.equal(asked, MANSION_URL);
  assert.match(MANSION_URL, /app\/main\/room\/mansion\.webp$/);
  const { x, y, width, height } = PICTURE_RECT;
  assert.deepEqual(drawn(), [['drawImage', img, x, y, width, height]]);
  assert.ok(texture.version > version, 'the texture is uploaded again');
});

test('a failed or broken load keeps the plain night sky', async () => {
  for (const load of [async () => null, async () => { throw new Error('offline'); }, () => { throw new Error('no Image'); }]) {
    calls.length = 0;
    const { ready } = skyTexture({ load });
    assert.equal(await ready, false);
    assert.equal(drawn().length, 0);
  }
});

test('the canvas and the sky plane have one shape, and the picture keeps its own', () => {
  assert.ok(Math.abs(SKY_SIZE.width / SKY_SIZE.height - SKY.width / SKY.height) < 1e-3);
  assert.ok(Math.abs(PICTURE_RECT.width / PICTURE_RECT.height - 768 / 1152) < 1e-3);
  assert.ok(PICTURE_RECT.x >= 0 && PICTURE_RECT.x + PICTURE_RECT.width <= SKY_SIZE.width);
  assert.ok(PICTURE_RECT.y >= 0 && PICTURE_RECT.y + PICTURE_RECT.height <= SKY_SIZE.height);
});

// What each room shot sees through the glass, on the sky plane: the window's
// corners pushed from the camera back to the plane. The picture must cover
// it on a laptop and on a phone, so neither sees the gradient band.
test('both room shots see only the picture through the glass', async () => {
  const { SHOTS, poseFor } = await import('../../src/motion/shots.js');
  const { shotFor } = await import('../../src/scene/camera-rig.js');
  const { WINDOW } = await import('../../src/scene/room/window.js');
  const WALL_Z = -3.5;
  const unit = SKY.width / SKY_SIZE.width;
  const left = SKY.x - SKY.width / 2 + PICTURE_RECT.x * unit;
  const top = SKY.y + SKY.height / 2 - PICTURE_RECT.y * unit;
  const picture = { left, right: left + PICTURE_RECT.width * unit, top, bottom: top - PICTURE_RECT.height * unit };
  for (const aspect of [1280 / 800, 1440 / 900, 390 / 844, 360 / 740]) {
    const [px, py, pz] = poseFor(SHOTS[shotFor('room', aspect)], aspect);
    const t = (WALL_Z - SKY.depth - pz) / (WALL_Z - pz);
    const at = (x, y) => [px + (x - px) * t, py + (y - py) * t];
    const [x0, y0] = at(WINDOW.left, WINDOW.bottom);
    const [x1, y1] = at(WINDOW.right, WINDOW.top);
    const where = `aspect ${aspect.toFixed(2)}`;
    assert.ok(x0 >= picture.left && x1 <= picture.right, `${where}: x ${x0.toFixed(2)}..${x1.toFixed(2)}`);
    assert.ok(y0 >= picture.bottom && y1 <= picture.top, `${where}: y ${y0.toFixed(2)}..${y1.toFixed(2)}`);
  }
});
