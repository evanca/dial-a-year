import * as THREE from 'three';
import { createDialMechanism, createDialSession } from '../dial/index.js';
import { PLATE_RADIUS } from './phone/dial-layout.js';

// Pointer layer for the 3D dial. An oval DOM target sits over the dial on
// screen: only there are touches captured and page gestures blocked. Pointer
// positions are projected onto the dial's plane and handed to the mechanism;
// the wheel mesh just mirrors the mechanism's rotation. Digits go to the
// dial session, which owns the buffer and every rule about it.
export function setupDialInput({ dialObject, camera, canvas, preference, loop, view, sound, onMove }) {
  const hit = document.getElementById('dial-hit');
  const wheel = dialObject.userData.wheel;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const edge = new THREE.Vector3();
  let pointerId = null;
  let session = null;

  const mechanism = createDialMechanism({
    preference,
    onDigit: (digit) => session.digit(digit),
    onPulse: () => sound.pulse(),
    onStop: () => sound.stop(),
    onLock: (locked) => hit.classList.toggle('is-locked', locked),
  });

  function animateWheel(now) {
    const moving = mechanism.update(now);
    wheel.rotation.z = -mechanism.rotation;
    onMove();
    return moving;
  }

  // The session may start or stop the wheel (keys, Hang up); keep it drawn.
  const animated = {
    get pending() {
      return mechanism.pending;
    },
    dialDigit(digit, now) {
      const accepted = mechanism.dialDigit(digit, now);
      loop.add(animateWheel);
      return accepted;
    },
    abort(now) {
      mechanism.abort(now);
      loop.add(animateWheel);
    },
    dropLast() {
      return mechanism.dropLast();
    },
  };
  session = createDialSession({ mechanism: animated, view, now: loop.now });

  // Screen point → dial-plane point (x right, y up), or null if parallel.
  function toDial(event) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    dialObject.updateWorldMatrix(true, false);
    plane.setFromNormalAndCoplanarPoint(
      normal.set(0, 0, 1).transformDirection(dialObject.matrixWorld),
      dialObject.getWorldPosition(centre),
    );
    if (!raycaster.ray.intersectPlane(plane, point)) return null;
    return dialObject.worldToLocal(point);
  }

  hit.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || pointerId !== null) return;
    const p = toDial(e);
    if (!p || mechanism.holeAt(p.x, p.y) < 0 || !session.canDial()) return;
    mechanism.press(p.x, p.y);
    sound.grab();
    e.preventDefault();
    pointerId = e.pointerId;
    hit.setPointerCapture(pointerId);
    hit.classList.add('is-dragging');
  });

  hit.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointerId) {
      const p = toDial(e);
      if (p) {
        mechanism.move(p.x, p.y);
        wheel.rotation.z = -mechanism.rotation;
        onMove();
        loop.request();
      }
      return;
    }
    if (e.pointerType === 'mouse' && pointerId === null) {
      const p = toDial(e);
      hit.style.cursor = mechanism.locked ? '' : p && mechanism.holeAt(p.x, p.y) >= 0 ? 'grab' : 'default';
    }
  });

  function end(e, commit) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    hit.classList.remove('is-dragging');
    const now = loop.now();
    if (commit) {
      mechanism.release(now);
      sound.release();
    } else mechanism.cancel(now);
    loop.add(animateWheel);
  }

  hit.addEventListener('pointerup', (e) => end(e, true));
  hit.addEventListener('pointercancel', (e) => end(e, false));
  hit.addEventListener('lostpointercapture', (e) => end(e, false));

  // Projects a dial-local point to CSS pixels.
  function toScreen(vector, rect) {
    vector.applyMatrix4(dialObject.matrixWorld).project(camera);
    return [rect.left + ((vector.x + 1) * rect.width) / 2, rect.top + ((1 - vector.y) * rect.height) / 2];
  }

  // Keeps the oval target over the dial as seen on screen; call after the
  // camera settles or the canvas resizes.
  function place() {
    const rect = canvas.getBoundingClientRect();
    dialObject.updateWorldMatrix(true, false);
    const r = PLATE_RADIUS + 0.03;
    const [cx, cy] = toScreen(centre.set(0, 0, 0), rect);
    const [ex, ey] = toScreen(edge.set(r, 0, 0), rect);
    const [ux, uy] = toScreen(edge.set(0, r, 0), rect);
    const rx = Math.hypot(ex - cx, ey - cy);
    const ry = Math.hypot(ux - cx, uy - cy);
    Object.assign(hit.style, { left: `${cx - rx}px`, top: `${cy - ry}px`, width: `${2 * rx}px`, height: `${2 * ry}px` });
  }

  return {
    session,
    place,

    setActive(active) {
      hit.hidden = !active;
      if (active) place();
    },
  };
}
