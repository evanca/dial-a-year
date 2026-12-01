import * as THREE from 'three';
import { plasticWearTexture } from './textures/phone.js';
import { silverDiscTexture, brushedWheelTexture } from './textures/dial.js';

// Shared materials. The env map
// gives metal and satin plastic something soft to reflect.
export function createMaterials(envMap) {
  const wear = plasticWearTexture();
  return {
    // Cream/ivory phone plastic: soft satin, scuffed, not new.
    plastic: new THREE.MeshPhysicalMaterial({
      color: 0xefe3c6,
      roughness: 1,
      roughnessMap: wear,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
      envMap,
      // Low: the studio env map is white and would flatten the warm shading.
      envMapIntensity: 0.1,
    }),
    // Finger wheel: brushed nickel over the number card. Neutral, slightly
    // cool, so the amber lamp tints it rather than turning it cream; the env
    // map gives it the soft reflections that make it read as metal.
    fingerWheel: new THREE.MeshStandardMaterial({
      color: 0xa9aeb3,
      map: brushedWheelTexture(),
      metalness: 1,
      roughness: 0.34,
      envMap,
      envMapIntensity: 0.26,
    }),
    // Worn silver centre disc with its printed label: a small highlight,
    // not a mirror. Neutral, so the lamp does not turn it cream.
    silver: new THREE.MeshStandardMaterial({
      color: 0xc6c8ca,
      map: silverDiscTexture(),
      metalness: 1,
      roughness: 0.4,
      envMap,
      envMapIntensity: 0.2,
    }),
    // Plain metal: finger stop, hook switch, pin shafts.
    metal: new THREE.MeshStandardMaterial({
      color: 0xb4ada3,
      metalness: 1,
      roughness: 0.4,
      envMap,
      envMapIntensity: 0.7,
    }),
    // Brass: lamp charms and fittings.
    brass: new THREE.MeshStandardMaterial({
      color: 0xc99a52,
      metalness: 1,
      roughness: 0.32,
      envMap,
      envMapIntensity: 0.9,
    }),
    cord: new THREE.MeshPhysicalMaterial({
      color: 0xe2d3b2,
      // Soft sheen: a hard highlight on every turn reads as stacked rings.
      roughness: 0.5,
      clearcoat: 0.2,
      clearcoatRoughness: 0.45,
      envMap,
      envMapIntensity: 0.3,
    }),
    // Honey wood for frames and shelves (the desk has its own grain map).
    honeyWood: new THREE.MeshStandardMaterial({ color: 0x9a5a2a, roughness: 0.6 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x3a2114, roughness: 0.7 }),
    blackPlastic: new THREE.MeshStandardMaterial({ color: 0x151313, roughness: 0.55 }),
  };
}
