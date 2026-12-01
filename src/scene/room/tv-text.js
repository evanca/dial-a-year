import * as THREE from 'three';
import { letterPx, wrapLines } from './tv-layout.js';

// The S05 whisper's line drawn ON the room TV's glass (call-entry.js): a
// canvas texture on a second mesh that shares the merged screen's own
// curved geometry and UVs, so the words bulge with the glass and sit under
// the same static. The canvas holds a dark band and glowing words over
// scanlines; the static stays round it. It tunes in with stepped flicker
// and a small sideways roll, like a weak signal; reduced motion and Gentle
// get a plain fade.
//
// `show(text)` returns false when the words would not be readable there
// (the TV is off camera, or its letters would be under `minPx` CSS px on
// the page): the caller then shows its DOM line instead.

const W = 512;
const H = 384;
// Letter size on the canvas, as a share of its height, and the text box.
const FONT_SHARE = 0.15;
const MAX_LINES = 3;
const TEXT_WIDTH = 0.86 * W;
const FADE_MS = 300;
const FRAME_MS = 90;
// The reading face (--font-read; one weight, 400, ships).
const READ_FONT = '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, sans-serif';

// Words in lines and letter size: tv-layout.js.

export function createTvText({ screen, camera, canvas: page, loop, font = READ_FONT, reduced = () => false, minPx = () => 16, timers = globalThis }) {
  if (!screen) return { show: () => false, hide() {} };
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  const glass = new THREE.Mesh(screen.geometry, material);
  glass.name = 'tv-text';
  glass.visible = false;
  glass.renderOrder = 2;
  screen.add(glass);
  screen.geometry.computeBoundingBox();
  // Canvas text needs the face loaded first, or it draws in the fallback.
  document.fonts?.load(`40px ${font}`).catch(() => {});

  let timer = 0;
  let shownAt = 0;
  let calm = false;

  // The glass's height on the page, in CSS px, or 0 when off camera.
  function screenHeight() {
    const box = screen.geometry.boundingBox;
    screen.updateWorldMatrix(true, false);
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(screen.matrixWorld).project(camera);
      if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return 0;
      corners.push(p);
    }
    const ys = corners.map((p) => p.y);
    return ((Math.max(...ys) - Math.min(...ys)) / 2) * page.getBoundingClientRect().height;
  }

  function draw(text) {
    ctx.clearRect(0, 0, W, H);
    let size = Math.round(FONT_SHARE * H);
    let lines;
    for (;;) {
      ctx.font = `${size}px ${font}`;
      lines = wrapLines(text, TEXT_WIDTH, (t) => ctx.measureText(t).width);
      if (lines.length <= MAX_LINES || size < 40) break;
      size -= 4;
    }
    const lead = size * 1.15;
    // Centred above the middle of the glass: the pencil cup on the desk
    // stands in front of the TV's lower right.
    const mid = H * 0.38;
    const top = mid - ((lines.length - 1) * lead) / 2;
    // The dark band the words sit on: the static fades out under them and
    // shows round them.
    const band = ctx.createRadialGradient(W / 2, mid, H * 0.08, W / 2, mid, W * 0.5);
    band.addColorStop(0, 'rgba(3, 7, 12, 0.94)');
    band.addColorStop(0.55, 'rgba(3, 7, 12, 0.82)');
    band.addColorStop(1, 'rgba(3, 7, 12, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, W, H);
    // A little snow on the band, so it reads as the same weak picture.
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(190, 210, 235, ${0.05 + Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // A faint cyan ghost a few px right, like a CRT's echo; then a soft
    // blue-white glow and the words themselves: ivory, over 12:1 on the band.
    ctx.fillStyle = 'rgba(120, 220, 255, 0.22)';
    lines.forEach((line, i) => ctx.fillText(line, W / 2 + size * 0.08, top + i * lead));
    ctx.shadowColor = 'rgba(150, 200, 235, 0.9)';
    ctx.shadowBlur = size * 0.45;
    ctx.fillStyle = '#eef6fb';
    lines.forEach((line, i) => ctx.fillText(line, W / 2, top + i * lead));
    ctx.shadowBlur = 0;
    // Scanlines over everything, like the static's own.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
    map.needsUpdate = true;
    return size;
  }

  // One frame of the signal: the tune-in, then small flickers and a roll.
  function frame() {
    const t = performance.now() - shownAt;
    if (calm) {
      material.opacity = Math.min(1, t / FADE_MS);
      if (material.opacity === 1) timers.clearInterval(timer);
    } else {
      const tune = [0.25, 0.6, 0.35, 0.8, 0.55, 1];
      material.opacity = t < 420 ? tune[Math.min(5, Math.floor(t / 70))] : (Math.random() < 0.12 ? 0.82 : 1);
      map.offset.x = t > 420 && Math.random() < 0.1 ? (Math.random() - 0.5) * 0.012 : 0;
    }
    loop.request();
  }

  return {
    show(text) {
      const size = draw(text);
      if (letterPx(screenHeight(), size / H) < minPx()) {
        this.hide();
        return false;
      }
      calm = reduced();
      shownAt = performance.now();
      glass.visible = true;
      timers.clearInterval(timer);
      frame();
      timer = timers.setInterval(frame, FRAME_MS);
      return true;
    },
    hide() {
      timers.clearInterval(timer);
      timer = 0;
      if (!glass.visible) return;
      glass.visible = false;
      material.opacity = 0;
      map.offset.x = 0;
      loop.request();
    },
  };
}
