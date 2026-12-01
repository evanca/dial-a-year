// The board's 3D spider: a small procedural Three.js spider that
// hangs under the thread critters.js lowers. No model files: an ellipsoid
// abdomen with a pattern drawn on a canvas, a smaller cephalothorax, and
// eight legs of three jointed, tapered segments. It spins slowly on the
// thread, crawls in place while it hangs and curls its legs in as it climbs.
//
// Cost caps (no MSAA: in a software GL it cost seconds a frame): one small transparent canvas (SIZE px) inside the spider's own
// element, one renderer for the whole board visit, pixel ratio at most
// MAX_PIXEL_RATIO, at most FPS frames a second, and a frame loop that runs
// only while a spider is on screen. Everything a spider owns (geometries,
// materials, textures) is disposed when it leaves; the renderer when the
// board goes. `THREE` is passed in, so this file imports nothing and the
// geometry is testable in Node; spider3d-load.js binds the real library.
// The room's renderer is not alive on the board (it lives in main.js and
// the board review and 2D fallback have none), so this is its own.
export const SPIDER_3D = {
  size: 144, // canvas side, CSS px
  maxPixelRatio: 1.5,
  fps: 24,
  // A slow machine (a software GL, a weak phone) draws less often, never more:
  // when a frame takes longer than `slowMs` on average it drops to `slowFps`, and past `crawlMs` to `crawlFps`.
  slowMs: 12, slowFps: 12, crawlMs: 40, crawlFps: 6,
  legs: 8,
  segments: 3,
};

// Leg segment lengths and radii (base, then each joint), in body units.
const LENGTHS = [1.1, 1.5, 1.35];
const RADII = [0.15, 0.105, 0.07, 0.035];
// Joint angles in the leg's own plane, from the leg's outward axis, up positive.
const HANG = [0.45, -0.75, -1.0]; // out and up, over the knee, down to the foot
const CURL = [1.0, -1.9, -1.1]; // drawn up under the body while it climbs
// Where each leg points around the body's long axis (radians); the left
// side mirrors the right.
const AZIMUTH = [-0.96, -0.35, 0.35, 0.96];
const HIP = [0, -0.9, 0.1];

const lerp = (a, b, k) => a + (b - a) * k;

// The abdomen's pattern: a dark gloss with a faint pale mark and fine
// banding, on a 128 px canvas. No 2D context (a test double): no texture.
function patternTexture(THREE, doc) {
  const canvas = doc?.createElement?.('canvas');
  if (!canvas) return null;
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  const ground = ctx.createLinearGradient(0, 0, 0, 128);
  ground.addColorStop(0, '#1a1226');
  ground.addColorStop(1, '#0d0816');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(190, 150, 120, 0.22)';
  ctx.fillStyle = 'rgba(190, 150, 120, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath(); // the mark: a pale diamond with two bars
  ctx.moveTo(64, 28); ctx.lineTo(80, 60); ctx.lineTo(64, 92); ctx.lineTo(48, 60); ctx.closePath();
  ctx.fill();
  for (const y of [40, 68, 100]) {
    ctx.beginPath();
    ctx.moveTo(34, y); ctx.quadraticCurveTo(64, y + 10, 94, y);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A soft round smudge for the contact shade on the wall behind the spider.
function shadeTexture(THREE, doc) {
  const canvas = doc?.createElement?.('canvas');
  const ctx = canvas && ((canvas.width = 64), (canvas.height = 64), canvas.getContext?.('2d'));
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// The spider: { group, shade, legs, update(seconds, curl), dispose() }.
// Every geometry, material and texture it makes is released by dispose().
export function buildSpider(THREE, { doc = globalThis.document } = {}) {
  const owned = [];
  const own = (thing) => (owned.push(thing), thing);

  const map = patternTexture(THREE, doc);
  if (map) own(map);
  const gloss = own(new THREE.MeshStandardMaterial({ color: map ? 0xffffff : 0x1a1226, map, roughness: 0.28, metalness: 0.15 }));
  const chitin = own(new THREE.MeshStandardMaterial({ color: 0x4a3c64, roughness: 0.42, metalness: 0.1 }));
  const sphere = own(new THREE.SphereGeometry(1, 20, 14));

  const group = new THREE.Group(); // the whole spider; it spins on the thread
  const abdomen = new THREE.Mesh(sphere, gloss);
  abdomen.scale.set(1.1, 1.35, 1.15);
  abdomen.position.set(0, 0, -0.1);
  const head = new THREE.Mesh(sphere, chitin);
  head.scale.set(0.72, 0.65, 0.7);
  head.position.set(0, -1.05, 0.6);
  group.add(abdomen, head);

  // One tapered cylinder per segment length, pointing along +x from its joint.
  const pieces = LENGTHS.map((length, i) => {
    const geometry = own(new THREE.CylinderGeometry(RADII[i + 1], RADII[i], length, 6, 1));
    geometry.rotateZ(-Math.PI / 2);
    geometry.translate(length / 2, 0, 0);
    return geometry;
  });

  const legs = [];
  for (const side of [1, -1]) {
    for (const [pair, azimuth] of AZIMUTH.entries()) {
      const hip = new THREE.Group();
      hip.position.set(...HIP);
      hip.rotation.y = side === 1 ? azimuth : Math.PI - azimuth;
      const joints = [];
      let parent = hip;
      pieces.forEach((geometry, i) => {
        const joint = new THREE.Group();
        if (i) joint.position.x = LENGTHS[i - 1];
        joint.add(new THREE.Mesh(geometry, chitin));
        parent.add(joint);
        joints.push(joint);
        parent = joint;
      });
      legs.push({ hip, joints, phase: pair * 0.9 + (side === 1 ? 0 : 2.1) });
      group.add(hip);
    }
  }

  // The contact shade: a smudge on the wall behind, pushed away from the lamp.
  const shadeMap = shadeTexture(THREE, doc);
  if (shadeMap) own(shadeMap);
  const shade = new THREE.Mesh(
    own(new THREE.PlaneGeometry(7, 7)),
    own(new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, opacity: 0.55, depthWrite: false, color: shadeMap ? 0xffffff : 0x000000 })),
  );
  shade.position.set(0.5, -0.6, -2.2);

  // t: seconds since it appeared. curl: 0 hanging .. 1 climbing.
  function update(t, curl = 0) {
    group.rotation.y = 1.2 * Math.sin(t * 0.45) + 0.3 * Math.sin(t * 1.1); // a slow, uneven turn on the thread, back and forth
    group.rotation.x = 0.3;
    group.rotation.z = 0.05 * Math.sin(t * 0.9);
    for (const leg of legs) {
      leg.joints.forEach((joint, i) => {
        const crawl = Math.sin(t * (1.1 + i * 0.5) + leg.phase) * (0.07 + i * 0.05);
        joint.rotation.z = lerp(HANG[i] + crawl, CURL[i] + crawl * 0.3, Math.min(1, Math.max(0, curl)));
      });
    }
  }

  return {
    group, shade, legs, update,
    dispose() {
      owned.forEach((thing) => thing.dispose?.());
      owned.length = 0;
    },
  };
}

// The renderer host: one renderer for the board visit, one spider at a time.
// show() returns { stop() } or null when WebGL is unavailable (the caller
// keeps the flat SVG spider).
export function createSpiderHost({
  THREE, win = globalThis, doc = win.document,
  raf = (fn) => win.requestAnimationFrame(fn), cancel = (id) => win.cancelAnimationFrame(id),
  makeRenderer = (options) => new THREE.WebGLRenderer(options),
  now = () => win.performance?.now?.() ?? Date.now(),
}) {
  let renderer = null;
  let failed = false;

  function ensure() {
    if (renderer || failed) return renderer;
    try {
      renderer = makeRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
      // Always drawn at 1.5x (without MSAA), so thin legs stay smooth on a 1x screen too.
      renderer.setPixelRatio(SPIDER_3D.maxPixelRatio);
      renderer.setSize(SPIDER_3D.size, SPIDER_3D.size, false);
      renderer.setClearColor(0x000000, 0);
    } catch {
      failed = true;
      renderer = null;
    }
    return renderer;
  }

  return {
    get available() {
      return !failed;
    },
    // parent: the spider's element. lamp(): the lamp's centre in viewport px.
    // curl(): 0..1, how far its legs are drawn in.
    show({ parent, lamp = () => null, curl = () => 0 }) {
      const gl = ensure();
      if (!gl) return null;
      const canvas = gl.domElement;
      canvas.setAttribute('class', 'critter__gl');
      canvas.setAttribute('aria-hidden', 'true');
      parent.append(canvas);

      const spider = buildSpider(THREE, { doc });
      const scene = new THREE.Scene();
      scene.add(spider.group, spider.shade);
      // Looks down a 7.2 unit window: the thread's end (the abdomen top) sits 26 px below the canvas top.
      const camera = new THREE.PerspectiveCamera(30, 1, 1, 40);
      camera.position.set(0, -1.25, 13.4);
      camera.lookAt(0, -1.25, 0);
      scene.add(new THREE.HemisphereLight(0x6a5a90, 0x3a2010, 0.9));
      const key = new THREE.DirectionalLight(0xffb066, 2.2);
      const rim = new THREE.DirectionalLight(0xffd2a0, 3.2); // behind: it edges the side facing the lamp
      scene.add(key, rim);

      // The lamp is where the board's lamp layer shines from (top centre of the board).
      let onScreen = true;
      function aim() {
        const from = parent.getBoundingClientRect?.();
        // Above the top of the screen (the first and last part of its trip): nothing to draw.
        onScreen = !from || from.bottom > 0;
        const at = lamp();
        let x = 1;
        let y = 0.4;
        if (from && at) {
          x = at.x - (from.left + from.width / 2);
          y = -(at.y - (from.top + from.height / 2));
        }
        const n = Math.hypot(x, y) || 1;
        key.position.set((x / n) * 8, (y / n) * 8 + 2, 6);
        rim.position.set((x / n) * 7, (y / n) * 7 + 1, -5);
        spider.shade.position.set(-(x / n) * 0.8, -0.6 - (y / n) * 0.8, -2.2);
      }

      let id = null;
      let last = -Infinity;
      let frame = 0;
      let start = null;
      let cost = 0; // average ms a frame takes to draw
      const gapMs = () => 1000 / (cost > SPIDER_3D.crawlMs ? SPIDER_3D.crawlFps : cost > SPIDER_3D.slowMs ? SPIDER_3D.slowFps : SPIDER_3D.fps);
      const tick = (stamp) => {
        id = raf(tick);
        if (stamp - last < gapMs()) return;
        last = stamp;
        start ??= stamp;
        if (frame++ % 10 === 0) aim();
        if (!onScreen) return;
        spider.update((stamp - start) / 1000, curl());
        const began = now();
        gl.render(scene, camera);
        cost = cost ? cost * 0.7 + (now() - began) * 0.3 : now() - began;
      };
      // Compile the shaders off the main thread first (a software GL takes seconds),
      // so the canvas never sits empty or stalls the board; the spider is still above the screen then.
      let stopped = false;
      const begin = () => {
        if (stopped) return;
        aim();
        id = raf(tick);
      };
      const ready = gl.compileAsync?.(scene, camera);
      if (ready) ready.then(begin, begin);
      else begin();

      return {
        stop() {
          stopped = true;
          if (id !== null) cancel(id);
          id = null;
          canvas.remove();
          spider.dispose();
          scene.clear();
          key.dispose?.();
          rim.dispose?.();
        },
      };
    },
    dispose() {
      renderer?.dispose();
      renderer?.forceContextLoss?.();
      renderer = null;
    },
  };
}
