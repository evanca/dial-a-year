import * as THREE from 'three';

// Scene binding for the hanging lamp's reaction. The lamp's light
// sinks back toward the wall and lower, so every shadow on the desk
// stretches toward the player ("the shadows lean in"); its bulb and shade
// dim with it through the glow sync. The room's fill darkens around them.
// Only the light moves: the lamp itself is merged and stays put.

// Where the light goes at full lean, from where it hangs.
const LEAN = new THREE.Vector3(0, -0.8, -0.8);

// `rest` is { lamp, fill }: the lights' strengths at rest, taken once in
// main.js before the room was blacked and while nothing dipped them.
export function bindLamp(lights, rest) {
  const { lamp, ambient } = lights;
  const hang = lamp.position.clone();
  return {
    lampLevel: (v) => (lamp.intensity = rest.lamp * v),
    lampLean: (v) => lamp.position.copy(hang).addScaledVector(LEAN, v),
    roomShade: (v) => (ambient.intensity = rest.fill * v),
  };
}
