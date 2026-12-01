// The room-fold in: the last S05 frame as a paper plate
// that fills the view. It stretches inward, its four corners fold over
// along uneven creases (top left first), and the folded packet is pulled
// away into the dark at the centre, where the vortex then tears open.
import * as THREE from 'three';
import { FOLD_FRAG, FOLD_VERT } from './fold-shader.js';

const PLATE_Z = -3;
// Crease points as fractions of the width (along the top or bottom edge)
// and of the height (along the side), from each corner. Uneven on purpose.
const CORNERS = [
  { sx: -1, sy: 1, fx: 0.43, fy: 0.52 },
  { sx: 1, sy: 1, fx: 0.38, fy: 0.47 },
  { sx: 1, sy: -1, fx: 0.45, fy: 0.55 },
  { sx: -1, sy: -1, fx: 0.37, fy: 0.46 },
];

function piece(points, hinge, w, h) {
  // Counter-clockwise, so the front (the room) faces the camera.
  let area = 0;
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    area += x * ny - nx * y;
  });
  if (area < 0) {
    points = [...points].reverse();
    hinge = [...hinge].reverse();
  }
  const g = new THREE.BufferGeometry();
  const pos = [];
  const uv = [];
  for (const [x, y] of points) {
    pos.push(x, y, 0);
    uv.push(x / w + 0.5, y / h + 0.5);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aHinge', new THREE.Float32BufferAttribute(hinge, 1));
  const index = [];
  for (let i = 1; i < points.length - 1; i++) index.push(0, i, i + 1);
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A flap as a fine triangle grid (a, b on the crease, c the corner), so the
// vertex shader can curl it: paper bends before it lies flat. `aHinge` is
// the corner's barycentric weight: 0 on the crease, 1 at the corner.
function flapGeometry(a, b, c, w, h, n = 14) {
  if ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0) [a, b] = [b, a];
  const pos = [];
  const uv = [];
  const hinge = [];
  const row = [];
  for (let j = 0; j <= n; j++) {
    row[j] = pos.length / 3;
    for (let i = 0; i <= n - j; i++) {
      const u = i / n;
      const v = j / n;
      const x = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v;
      const y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
      pos.push(x, y, 0);
      uv.push(x / w + 0.5, y / h + 0.5);
      hinge.push(v);
    }
  }
  const index = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n - j; i++) {
      const p = row[j] + i;
      const q = row[j + 1] + i;
      index.push(p, p + 1, q);
      if (i < n - j - 1) index.push(p + 1, q + 1, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aHinge', new THREE.Float32BufferAttribute(hinge, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Distance from the corner to the crease line.
const reach = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1]);

export function createFold({ texture, imageAspect }) {
  const uniforms = {
    uMap: { value: texture },
    uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
    uPinch: { value: 0 },
    uFade: { value: 0 },
  };
  // One material per piece, all sharing the uniforms above; each flap adds
  // its own curl and reach.
  const make = (own = {}) => new THREE.ShaderMaterial({
    vertexShader: FOLD_VERT, fragmentShader: FOLD_FRAG, uniforms: { ...uniforms, uCurl: { value: 0 }, uReach: { value: 1 }, ...own },
    defines: { OCTAVES: 4 }, side: THREE.DoubleSide,
  });
  const material = make();
  const materials = [material];
  const group = new THREE.Group();
  let flaps = [];

  function build(aspect, fov) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse((o) => o.geometry?.dispose());
    }
    const h = 2 * Math.abs(PLATE_Z) * Math.tan((fov / 2) * (Math.PI / 180)) * 1.02;
    const w = h * aspect;
    // Cover fit of the plate image.
    const s = aspect / imageAspect;
    uniforms.uCrop.value.set(...(s > 1 ? [0, (1 - 1 / s) / 2, 1, 1 / s] : [(1 - s) / 2, 0, s, 1]));
    const pts = CORNERS.map((c) => ({
      corner: [(c.sx * w) / 2, (c.sy * h) / 2],
      a: [(c.sx * w) / 2 - c.sx * c.fx * w, (c.sy * h) / 2], // on the top/bottom edge
      b: [(c.sx * w) / 2, (c.sy * h) / 2 - c.sy * c.fy * h], // on the side
    }));
    // The middle: every crease point, in order round the plate.
    const order = [0, 1, 2, 3].flatMap((i) => (i % 2 === 0 ? [pts[i].b, pts[i].a] : [pts[i].a, pts[i].b]));
    const mid = new THREE.Mesh(piece(order, order.map(() => 1), w, h), material);
    group.add(mid);
    flaps = pts.map((p, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(p.a[0], p.a[1], 0);
      const local = [p.a, p.b, p.corner].map(([x, y]) => [x - p.a[0], y - p.a[1]]);
      const geo = flapGeometry(p.a, p.b, p.corner, w, h);
      geo.translate(-p.a[0], -p.a[1], 0);
      const own = materials[i + 1] ?? (materials[i + 1] = make());
      own.uniforms.uReach.value = reach(p.a, p.b, p.corner);
      const mesh = new THREE.Mesh(geo, own);
      mesh.renderOrder = i + 1;
      pivot.add(mesh);
      // The axis along the crease, signed so the corner lifts toward the camera.
      const axis = new THREE.Vector3(p.b[0] - p.a[0], p.b[1] - p.a[1], 0).normalize();
      const test = new THREE.Vector3(local[2][0], local[2][1], 0).applyAxisAngle(axis, 0.2);
      if (test.z < 0) axis.negate();
      group.add(pivot);
      return { pivot, axis, max: Math.PI * (0.965 - 0.012 * i), material: own };
    });
    group.position.set(0, 0, PLATE_Z);
  }

  return {
    group,
    resize: build,
    update(f) {
      group.visible = f.plate;
      if (!f.plate) return;
      uniforms.uPinch.value = f.stretch;
      flaps.forEach((flap, i) => {
        flap.pivot.quaternion.setFromAxisAngle(flap.axis, flap.max * f.fold[i]);
        // The tip lags the crease mid-fold, then lies flat: a page turning.
        flap.material.uniforms.uCurl.value = 0.42 * Math.sin(Math.PI * f.fold[i]);
      });
      // Stretch: a slight push in; recede: pulled far into the centre.
      const push = 1 + 0.06 * f.stretch;
      group.scale.set(push, push * (1 + 0.04 * f.stretch), 1);
      group.position.z = PLATE_Z - 34 * f.recede ** 2.2;
      uniforms.uFade.value = Math.min(1, f.recede * 1.15);
    },
    dispose() {
      group.traverse((o) => o.geometry?.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
