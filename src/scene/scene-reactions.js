import * as THREE from 'three';
import { createReactionPlayer } from '../motion/index.js';
import { CHANNELS, REACTIONS, reactionForYear, createFlashGate } from '../reactions/phone.js';
import { notePose } from '../reactions/note-fall.js';
import { CORD_END, CORD_THICKNESS } from './phone/handset.js';
import { ROOM_CUES } from './ratchet-sound.js';

// Binds the shared reaction data (src/reactions/phone.js) to this scene:
// each channel becomes a light strength, a rotation or a pose. The player
// does the timing; this file only says what each number moves.

const CRIMSON_AMBIENT = new THREE.Color(0x8a120e);
const CRIMSON_MOON = new THREE.Color(0x9a3a34);
// Cold storm blue, no brighter than the violet it replaces (relative
// luminance 0.114 ≤ 0.120 and 0.170 ≤ 0.175): a colour shift, not more
// light (src/reactions/brightness.js counts it as none).
const CHILL_AMBIENT = new THREE.Color(0x3a5f9a);
const CHILL_MOON = new THREE.Color(0x4772bb);
const LIFT_HEIGHT = 0.95;
const SETTLING = Object.keys(CHANNELS).filter((name) => name !== 'noteFall');

// `flashLight` (flash-light.js) is the window flash, shared with the
// ambient lightning, and the visible window's level.
export function setupSceneReactions({ lights, phone, room, rig, loop, renderer, timeline, preference, intensity, sound, flashLight }) {
  const { handset, dial } = phone.userData;
  const { note } = room.userData;
  const base = Object.fromEntries(Object.entries(lights).map(([name, light]) => [name, light.intensity]));
  const ambientColor = lights.ambient.color.clone();
  const moonColor = lights.moon.color.clone();
  const handsetRest = handset.position.clone();
  const effects = { stretch: 0, shakeX: 0, shakeY: 0 };

  // When the receiver lifts, the coiled cord stretches up after it: a taut
  // lead from where the coil ends to the receiver's end. Hidden at rest.
  const lead = new THREE.Mesh(new THREE.CylinderGeometry(CORD_THICKNESS, CORD_THICKNESS, 1, 8, 1, true), phone.userData.cord.material);
  lead.visible = false;
  lead.castShadow = true;
  phone.add(lead);
  const leadEnd = new THREE.Vector3();
  const leadDir = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  function updateLead(lift) {
    lead.visible = lift > 0.01;
    if (!lead.visible) return;
    handset.updateMatrix();
    leadEnd.copy(CORD_END).applyMatrix4(handset.matrix);
    const length = leadEnd.distanceTo(CORD_END);
    lead.position.copy(CORD_END).add(leadEnd).multiplyScalar(0.5);
    lead.scale.set(1, length, 1);
    lead.quaternion.setFromUnitVectors(UP, leadDir.subVectors(leadEnd, CORD_END).normalize());
  }

  const strength = (name) => (v) => (lights[name].intensity = base[name] * v);
  const effect = (name) => (v) => (effects[name] = v);

  // The ambient and window fill colours, tinted crimson (too old) and cold
  // blue (future); only crimson adds light.
  const tints = { crimson: 0, chill: 0 };
  const tint = (name) => (v) => {
    tints[name] = v;
    lights.ambient.color.copy(ambientColor).lerp(CRIMSON_AMBIENT, tints.crimson).lerp(CHILL_AMBIENT, tints.chill);
    lights.moon.color.copy(moonColor).lerp(CRIMSON_MOON, tints.crimson * 0.8).lerp(CHILL_MOON, tints.chill);
    lights.ambient.intensity = base.ambient * (1 + tints.crimson);
  };

  // Shadows are redrawn only on frames where something that casts one moved;
  // a light-only reaction (crimson, lights out) costs no shadow passes.
  let moved = false;
  const last = {};
  const moves = (name, apply) => (v) => {
    if (last[name] === v) return;
    last[name] = v;
    moved = true;
    apply(v);
  };

  const setters = {
    rim: strength('rim'),
    dialGlow: strength('dialGlow'),
    lamp: strength('lamp'),
    noteLight: strength('noteLight'),
    // The window light and the visible sky and glass (flash-light.js).
    window: (v) => {
      strength('moon')(v);
      flashLight.window(v);
    },
    // The practicals' own levels; the glow sync (lights.js) applies them.
    lava: (v) => (lights.levels.lava = v),
    crt: (v) => (lights.levels.crt = v),
    pumpkins: (v) => (lights.levels.pumpkins = v),
    crimson: tint('crimson'),
    chill: tint('chill'),
    lightning: (v) => flashLight.set('reaction', v),
    phoneTilt: moves('phoneTilt', (v) => (phone.rotation.z = v)),
    dialTwitch: moves('dialTwitch', (v) => (dial.rotation.z = v)),
    receiverLift: moves('receiverLift', (v) => {
      handset.position.set(handsetRest.x, handsetRest.y + LIFT_HEIGHT * v, handsetRest.z + 0.35 * v);
      handset.rotation.x = -0.25 * v;
      updateLead(v);
    }),
    receiverShake: moves('receiverShake', (v) => {
      handset.rotation.z = v;
      updateLead((handset.position.y - handsetRest.y) / LIFT_HEIGHT);
    }),
    noteFall: moves('noteFall', (v) => {
      const pose = notePose(v);
      note.position.set(pose.x, pose.y, pose.z);
      note.rotation.set(pose.rx, pose.ry, pose.rz);
    }),
    stretch: effect('stretch'),
    shakeX: effect('shakeX'),
    shakeY: effect('shakeY'),
  };

  const channels = Object.fromEntries(
    Object.entries(CHANNELS).map(([name, rest]) => [name, { rest, set: setters[name] }]),
  );

  // Reaction cues go on the scene's shared timeline, where captions and the
  // audio director subscribe. The room's sound plays the ones it knows.
  for (const id of Object.keys(ROOM_CUES)) timeline.on(id, () => sound.cue(id));

  const player = createReactionPlayer({ channels, timeline, preference, intensity });
  const flashGate = createFlashGate();
  let frozen = false;
  let running = false;

  function draw() {
    rig.setEffects(effects);
    if (moved) renderer.shadowMap.needsUpdate = true;
    moved = false;
  }

  function animate(now) {
    if (frozen) return false;
    const moving = player.update(now);
    draw();
    running = moving;
    return moving;
  }

  function play(reaction) {
    if (!reaction || !flashGate(reaction, loop.now())) return;
    frozen = false;
    running = true;
    player.play(reaction, { now: loop.now() });
    loop.add(animate);
  }

  return {
    play,
    // True while a reaction plays or a preview holds the room: the ambient
    // lightning stays out of its way.
    get busy() {
      return running || frozen;
    },
    playForYear: (kind) => play(reactionForYear(kind)),
    // Ease everything back to rest (redial, skip). A fallen note stays on
    // the desk: that is a lasting change, not a reaction in progress.
    settle() {
      frozen = false;
      player.rest(SETTLING, { now: loop.now() });
      loop.add(animate);
    },
    // Review only: show one reaction frozen `ms` into it, silently, so a
    // slow (software-rendered) screenshot still catches a 160 ms flash.
    preview(reaction, ms) {
      const now = loop.now();
      player.reset();
      player.play(reaction, { now: now - ms, cues: false });
      player.update(now);
      frozen = true;
      draw();
      loop.request();
    },
    // Put the room back exactly as it was (note on the wall, lights on).
    reset() {
      frozen = false;
      player.reset();
      draw();
      loop.request();
    },
    REACTIONS,
  };
}
