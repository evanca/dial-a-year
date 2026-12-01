import * as THREE from 'three';
import { NOTE_POSITION } from '../corkboard.js';

// Scene bindings for the window and the note.
//
// Window: the curtain's bulge is a uniform in the cloth's shader
// (curtains.js); the handprint is the haunt's, showing only its print.
// Note: it swings about its pin while it hangs there (a fallen note on the
// desk only bleeds), and its ink runs through a uniform in its shader
// (corkboard.js).

// The pin through the note's top (corkboard.js).
const PIN = new THREE.Vector3(NOTE_POSITION.x - 0.02, NOTE_POSITION.y + 0.36, NOTE_POSITION.z);
// A note further than this from its pinned place has fallen.
const PINNED = 0.01;
const Z = new THREE.Vector3(0, 0, 1);

export function bindWall(room, haunts) {
  const { twitch } = room.userData.items;
  const { note } = room.userData;
  const handprint = haunts?.get('handprint');

  // The pose the note had when it started to shiver, or null at rest.
  let rest = null;
  const offset = new THREE.Vector3();
  function shiver(angle) {
    if (angle === 0) {
      if (rest) {
        note.position.copy(rest.position);
        note.rotation.z = rest.rz;
      }
      rest = null;
      return;
    }
    rest ??= { position: note.position.clone(), rz: note.rotation.z };
    if (rest.position.distanceTo(NOTE_POSITION) > PINNED) return;
    offset.subVectors(rest.position, PIN).applyAxisAngle(Z, angle);
    note.position.copy(PIN).add(offset);
    note.rotation.z = rest.rz + angle;
  }

  return {
    curtainTwitch: (v) => (twitch.value = v),
    handprint: (v) => (v > 0 ? handprint?.apply({ print: v }) : handprint?.rest()),
    noteShiver: shiver,
    noteBleed: (v) => (note.userData.bleed.value = v),
  };
}
