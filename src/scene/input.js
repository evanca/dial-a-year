import * as THREE from 'three';

const CLICK_SLOP_PX = 6;

// Room ↔ dial navigation: click or tap the phone to go to the dial;
// click away, press Escape or use the button to step back.
//
// In the room view a click or tap on a room item makes it react
// instead: setItems() hands over the items' picker (room/react/setup.js),
// whose pick(ray, before) names the item the pointer's ray enters before it
// reaches the phone. The phone wins wherever it is nearer, so an item never
// takes a tap meant for it, and items take nothing in the dial view, where
// a tap away still goes back to the room. A drag (more than CLICK_SLOP_PX)
// is never a click.
export function setupViewInput({ canvas, camera, phone, rig, button, now, onChange }) {
  let onEmptyTap = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let items = null;
  let downAt = null;

  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
  }

  // What the pointer is on: 'phone', an item id, or null.
  function targetAt(event) {
    aim(event);
    const phoneAt = raycaster.intersectObject(phone, true)[0]?.distance ?? Infinity;
    const item = rig.view === 'room' ? items?.pick(raycaster.ray, phoneAt) ?? null : null;
    return item ?? (phoneAt < Infinity ? 'phone' : null);
  }

  function go(view, move) {
    rig.goTo(view, now(), move);
    syncButton();
    onChange();
  }

  function syncButton() {
    const atDial = rig.view === 'dial';
    button.textContent = atDial ? 'Back to the room' : 'Go to the dial';
    canvas.dataset.view = rig.view;
    if (atDial) canvas.style.cursor = 'default';
  }

  // Primary button and first finger only; a second finger or a cancelled
  // gesture never counts as a click.
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    downAt = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointercancel', () => {
    downAt = null;
  });
  canvas.addEventListener('pointerleave', () => {
    downAt = null;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || e.pointerId !== downAt.id) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    downAt = null;
    if (moved > CLICK_SLOP_PX) return;
    const target = targetAt(e);
    if (rig.view === 'room' && target === 'phone') go('dial');
    else if (rig.view === 'room' && target) items.activate(target);
    else if (rig.view === 'dial' && target !== 'phone') go('room');
    // A touch tap that hit neither the phone nor an item: its haunt area.
    else if (rig.view === 'room' && e.pointerType !== 'mouse') onEmptyTap?.(e);
  });

  // Pointer cue only; hover never triggers a render. Mouse only, at most one
  // pick per frame: the phone and every item that may react now.
  let hoverEvent = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!hoverEvent) requestAnimationFrame(updateCursor);
    hoverEvent = e;
  });
  function updateCursor() {
    canvas.style.cursor = rig.view === 'room' && targetAt(hoverEvent) ? 'pointer' : 'default';
    hoverEvent = null;
  }

  button.addEventListener('click', () => go(rig.view === 'room' ? 'dial' : 'room'));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rig.view === 'dial') go('room');
  });

  syncButton();
  button.disabled = false;
  return {
    go,
    // { pick(ray, before), activate(id) } from room/react/setup.js.
    setEmptyTap(fn) {
      onEmptyTap = fn;
    },
    setItems(next) {
      items = next;
    },
  };
}
