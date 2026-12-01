import * as THREE from 'three';
import { FOV } from '../motion/index.js';

// Framings live in src/motion/shots.js (S01_desk for the room, S03_dial for
// the dial); each fits the screen's aspect ratio.
export function createCamera() {
  return new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
}
