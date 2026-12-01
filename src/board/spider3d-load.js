// The one place the board binds Three.js: loaded only when a spider may
// show (critters.js), so the library never costs the board's first paint.
// Where the game's room is already running, `three` is cached by then.
import * as THREE from 'three';
import { createSpiderHost } from './spider3d.js';

export const createHost = (options) => createSpiderHost({ THREE, ...options });
