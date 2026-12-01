import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMaterials } from './materials.js';
import { buildPhone } from './phone/phone.js';
import { buildRoom } from './room/room.js';
import { addLights, createGlowSync } from './lights.js';
import { createComposer } from './post.js';
import { tierFromBrowser, createAdaptiveResolution, probeFrameGap } from './quality.js';
import { configureTextures } from './textures/canvas.js';
import { createGpuStats } from './gpu-stats.js';
import { fitPixelRatio } from './render-budget.js';
import { createCamera } from './camera.js';
import { createCameraRig } from './camera-rig.js';
import { createTvText } from './room/tv-text.js';
import { setupViewInput } from './input.js';
import { setupDialInput } from './dial-input.js';
import { createDialView, setupDialPanel } from './dial-ui.js';
import { createDialWait } from './dial-wait.js';
import { createRatchetSound } from './ratchet-sound.js';
import { setupSceneReactions } from './scene-reactions.js';
import { createFlashLight } from './flash-light.js';
import { setupLightning } from './lightning-entry.js';
import { setupAmbient } from './ambient-entry.js';
import { setupReactionPanel } from './reaction-panel.js';
import { setupArtifactReview } from './artifact-review.js';
import { bootBoardReview } from './board-review.js';
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { createAudioDirector } from '../audio/director.js';
import { createTakes } from '../audio/takes.js';
import { createSettingsStore } from '../settings/store.js';
import { mountSettings } from '../settings/panel.js';
import { mountSoundPrompt } from '../settings/sound-prompt.js';
import { createBlockedContext } from '../audio/blocked-context.js';
import { createAnnouncer } from './voice-ui.js';
import { setupShareEntry } from './share-entry.js';
import { setupExit } from './exit-entry.js';
import { setupDare } from './dare-entry.js';
import { setupCall } from './call-entry.js';
import { setupYear } from './year-entry.js';
import { reviewTunnel } from './tunnel-entry.js';
import { setupHaunts } from './haunts/setup.js';
import { setupRoomItems } from './room/react/setup.js';
import { isRoomIdle } from '../reactions/items/control.js';
import { bootRoom } from '../boot/gate.js';
import { hasWebGL } from '../boot/webgl.js';
import { gate } from './boot-gate.js';
import { watchRoomContext } from './context-loss-entry.js';
import { warmUp } from './warmup.js';

// The room with two camera views (room and dial). The idle room (rain,
// dust, lava lamp, CRT static, a slight lamp and pumpkin flicker;
// ambient-entry.js) draws at the tier's capped rate and holds one still
// frame under reduced motion; the camera moves, the reactions and the rare
// ambient lightning (lightning-entry.js) draw every frame while they run.
// Timing comes from the shared motion core in src/motion/. GPU costs are
// capped by the quality tier (quality.js).

const FONTS = ['120px "Rock Salt"', '40px "Special Elite"', '20px "IM Fell English SC"'];

// Result of the frame probe so far; null when not run or not finished.
let frameProbe = () => null;

async function loadFonts() {
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(f))), timeout]);
}

// The page opens on the loading line (index.html, boot.css). The room
// starts behind the boot gate (boot-gate.js): without WebGL, after a failed
// start or once the 10 s deadline has passed, the 2D fallback runs instead.
// WebGL is checked before the fonts are waited for, so a browser without it
// reaches the fallback at once; a deadline passing during the font wait
// leaves the room unbuilt.
async function main() {
  const fonts = loadFonts();
  // Safari and Firefox have no deviceMemory: time the loading frames instead.
  if (navigator.deviceMemory === undefined) frameProbe = probeFrameGap();
  const params = new URLSearchParams(location.search);
  // ?board=YYYY reviews the corkboard on its own: its wall covers the room.
  if (params.has('board')) {
    await fonts;
    gate.ready();
    return bootBoardReview();
  }
  await bootRoom({
    gate,
    webgl: () => hasWebGL({ params }),
    build: async () => {
      await fonts;
      if (gate.mode === 'building') startRoom();
    },
  });
}

// Builds the room and every scene on it in one synchronous run, so the
// deadline can never fire half-way; the gate's ready() hands over after it.
function startRoom() {
  const tier = tierFromBrowser({ frameMs: frameProbe() });
  configureTextures({ scale: tier.textureScale, anisotropy: tier.anisotropy });
  const canvas = document.getElementById('scene');
  // No MSAA on the canvas: the composer draws the scene into its own
  // targets, so a multisampled screen buffer would cost memory for nothing.
  // Edges are smoothed by the pixel ratio instead.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0814);
  scene.fog = new THREE.FogExp2(0x120c1c, 0.025);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envMap = pmrem.fromScene(envScene, 0.04).texture;
  envScene.dispose();
  const materials = createMaterials(envMap);

  const phone = buildPhone(materials);
  const room = buildRoom(materials, tier);
  scene.add(room, phone);
  const lights = addLights(scene, room, tier);
  // The lights' rest strengths, taken once, before setupDare blacks the room
  // and while nothing dims them. The lamp reaction and the polaroid haunt
  // both scale from these, so neither can save a value the other has dipped.
  const restLevels = { lamp: lights.lamp.intensity, fill: lights.ambient.intensity };
  // Test hook for the lamp-dark browser regression: the lights, so
  // the test can read the lamp's and the fill's strength. Only with ?test,
  // so ordinary page loads do not expose it.
  if (new URLSearchParams(location.search).has('test')) window.__lights = lights;
  const syncGlow = createGlowSync(lights, room);
  pmrem.dispose();

  // Shadows are redrawn only while something moves (dial wheel, reactions).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const camera = createCamera();
  const params = new URLSearchParams(location.search);
  // The review panel (?reactions) never saves, so its switches and ?gentle
  // cannot change the player's real settings.
  const settings = createSettingsStore({ storage: params.has('reactions') ? null : localStorage });
  if (params.has('gentle')) settings.set({ intensity: 'gentle' });
  const preference = settings.motion;
  const initialView = params.get('view') === 'dial' ? 'dial' : 'room';
  const rig = createCameraRig(camera, { preference, initialView });
  const post = createComposer(renderer, scene, camera, tier);
  // The stats walk the whole scene every frame, so only ?perf builds them.
  const gpu = params.has('perf')
    ? createGpuStats({ renderer, scene, composer: post.composer, lights, tier })
    : null;
  if (gpu) {
    Object.defineProperty(window, '__gpu', { get: () => gpu.last });
    Object.defineProperty(window, '__gpuShadowFrame', { get: () => gpu.lastShadowFrame });
  }
  // Slow frames during a camera move lower the resolution a step.
  const adaptive = createAdaptiveResolution({
    max: Math.min(window.devicePixelRatio, tier.maxPixelRatio),
    onChange: () => resize(),
  });

  // Renders on demand: one frame per change, every frame only while the
  // camera travels; nothing while the tab is hidden.
  // ?trace records the camera position of every drawn frame, so a browser
  // run can prove that moves never jump and that an idle scene draws nothing.
  const trace = params.has('trace') ? (window.__cameraTrace = []) : null;
  // While the tunnel or the board covers the room, the room is not drawn.
  let covered = false;
  const loop = createFrameLoop({
    render: (now) => {
      if (covered) return;
      // An idle-room frame alone (no move running) is not a camera step, so
      // it stays out of the trace. It is sampled for resolution, with its own budget.
      const idleOnly = ambient.driver.takeRequest() && loop.idle;
      syncGlow(ambient.update(now));
      gpu?.begin();
      post.composer.render();
      gpu?.end();
      if (idleOnly) {
        // Idle frames come every 1000/ambientFps ms when the GPU keeps up.
        // A mean gap past 1.5x that means it cannot: lower the ratio.
        adaptive.frame(now, (1000 / tier.ambientFps) * 1.5, 1000);
        return;
      }
      adaptive.frame(now);
      trace?.push([now, camera.position.x, camera.position.y, camera.position.z]);
    },
  });
  const ambient = setupAmbient({ room, tier, preference, loop, post, active: () => !covered });
  // ?perf also lets a review script frame the camera freely, to line a
  // render up with a reference photo. Review only.
  if (params.has('perf')) {
    window.__frameCamera = ([px, py, pz], [tx, ty, tz], fov) => {
      camera.position.set(px, py, pz);
      camera.lookAt(tx, ty, tz);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      loop.request();
    };
    // The phone alone in flat part colours, for the silhouette score.
    window.__phoneMask = async () => {
      const { renderPhoneMask } = await import('./review-mask.js');
      renderPhoneMask({ renderer, scene, camera, phone });
      return true;
    };
  }
  const requestRender = loop.request;
  // The window's picture arrives after the first frames: draw it once.
  room.userData.skyReady.then((drawn) => drawn && loop.request());

  // The page's one audio director: the dial, the reactions, S01 and S02,
  // and the ducks the call (media elements) puts on the room.
  // Its master follows mute and intensity itself.
  // `?audio-blocked` stands in for a browser that keeps audio blocked.
  const director = createAudioDirector({ settings, ...(params.has('audio-blocked') && { createContext: createBlockedContext }) });
  const sound = createRatchetSound({ director, root: '../../public/assets/audio/' });
  // A saved "unmuted" cannot start audio before the player's first touch or
  // key, so the first one starts it; while S01's title card is up, only
  // Enter the Room may (`audioReady`). Unmute is a click, so it may too.
  let audioReady = () => true;
  const syncSound = () => audioReady() && settings.soundOn && director.unlock();
  settings.subscribe(syncSound);
  const GESTURES = ['pointerdown', 'keydown'];
  const firstGesture = () => {
    if (!audioReady()) return;
    syncSound();
    for (const type of GESTURES) window.removeEventListener(type, firstGesture, { capture: true });
  };
  for (const type of GESTURES) window.addEventListener(type, firstGesture, { capture: true });
  const utility = mountSettings({ store: settings });
  // The scene's cue timeline: reactions post their sound and voice cues here.
  const timeline = createTimeline();
  // Reactions know `normal` and `gentle` (no flashes, no shake); Muted
  // intensity only silences sound, so its visuals are the standard ones.
  const intensity = {
    get value() {
      return settings.values.intensity === 'gentle' ? 'gentle' : 'normal';
    },
    set value(v) {
      settings.set({ intensity: v === 'gentle' ? 'gentle' : 'standard' });
    },
  };
  const flashLight = createFlashLight({ lights, sky: room.userData.sky, glass: room.userData.glass });
  const reactions = setupSceneReactions({
    lights, phone, room, rig, loop, renderer, timeline, preference, sound, flashLight, intensity: () => intensity.value,
  });
  const dialView = createDialView(document.querySelector('.whisper'), { preference });
  let call = null; // S04–S05, set up once the experience exists (below)
  const dialTakes = createTakes();
  const dialInput = setupDialInput({
    dialObject: phone.userData.dial,
    camera,
    canvas,
    preference,
    loop,
    // Every judged year gets its physical reaction (spec S03 table).
    // New input that ends a reaction early settles the room from where it is.
    view: {
      ...dialView,
      result: (result) => {
        reactions.playForYear(result.kind);
        call?.judged(result);
      },
      // Each Operator line plays its slot's next take, shown and
      // spoken alike; S04 repeats the OP_VALID_01 take (src/call/scene.js).
      line(cue) {
        const take = cue ? dialTakes.next(cue) : null;
        dialView.line(cue, take?.text ?? undefined);
        sound.line(take?.id ?? null);
        if (!cue) reactions.settle();
      },
    },
    sound,
    onMove: () => (renderer.shadowMap.needsUpdate = true),
  });
  const dialPanel = setupDialPanel({ session: dialInput.session });
  // Call, dare and exit focus the dial once the camera shows it, never after
  // a move elsewhere (dial-wait.js).
  const dialWait = createDialWait({ ...dialPanel, headed: () => rig.view === 'dial' });
  if (params.has('reactions')) setupReactionPanel({ reactions, intensity });
  if (params.has('artifact')) setupArtifactReview({ params, settings, preference });

  // The dial takes input only once the camera has arrived at it; the room
  // items show their keyboard list only in the room view.
  let dialActive = null;
  let roomItems = null; // set up once the experience exists (below)
  function syncDial() {
    roomItems?.sync();
    const active = rig.view === 'dial' && !rig.moving;
    if (active === dialActive) return;
    dialActive = active;
    dialInput.setActive(active);
    dialPanel.setActive(active);
    if (active) dialView.arrive();
    else dialView.leave();
  }

  const animateCamera = (now) => {
    const moving = rig.update(now);
    if (!moving) syncDial();
    return moving;
  };

  // A lost GPU context (driver reset, mobile tab in the background) is
  // redrawn if it comes back in time, shadows included; if not, the 2D
  // fallback takes over where the player was (context-loss-entry.js).
  watchRoomContext({
    canvas, loop, renderer,
    state: () => experience.state,
    onRestored: () => {
      renderer.shadowMap.needsUpdate = true;
      requestRender();
    },
  });

  // Sized from the canvas box, so mobile toolbars never stretch the frame.
  // A window too big for the tier's render-target budget draws at a lower
  // pixel ratio.
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const max = Math.min(window.devicePixelRatio, adaptive.ratio);
    const pixelRatio = fitPixelRatio({ width, height, max, tier });
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    rig.setAspect(width / height, loop.now());
    flashLight.fit(width / height);
    // A portrait screen can swap the shot (room, dare, call): drive that glide.
    if (rig.moving) loop.add(animateCamera);
    post.setSize(width, height, pixelRatio);
    if (dialActive) dialInput.place();
    requestRender();
  }

  const view = setupViewInput({
    canvas,
    camera,
    phone,
    rig,
    button: document.getElementById('view-toggle'),
    now: loop.now,
    onChange: () => {
      dialWait.moved();
      syncDial();
      loop.add(animateCamera);
    },
  });
  new ResizeObserver(resize).observe(canvas);
  // A move to a screen with a different pixel density does not resize the box.
  function watchPixelRatio() {
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        resize();
        watchPixelRatio();
      },
      { once: true },
    );
  }
  watchPixelRatio();
  resize();
  syncDial();
  // The tunnel's plate: the room's frame as it is now.
  function capturePlate() {
    try {
      syncGlow(ambient.update(loop.now()));
      post.composer.render();
      const plate = document.createElement('canvas');
      plate.width = canvas.width;
      plate.height = canvas.height;
      plate.getContext('2d').drawImage(canvas, 0, 0);
      return plate;
    } catch {
      return null;
    }
  }
  let year = null; // S06–S07, set up once the experience exists (below)
  const { experience } = setupShareEntry({
    params, preference,
    onEnterYear: (rect) => year?.tunnel.card(rect),
    onEntered: () => year?.tunnel.focus(),
  });
  let exit = null;
  year = setupYear({
    experience, settings, preference, params, capturePlate,
    onExit: () => exit?.open(),
    onCover(on) {
      covered = on;
      document.body.classList.toggle('in-year', on);
      if (!on) requestRender();
    },
  });
  // S01 and the dare run first: where they run, the page opens on the title
  // card, S01 drives the machine to S02, and the exit scene returns to the
  // title card after Leave the Room.
  const dare = setupDare({
    experience, params, settings, preference, loop, goTo: view.go, lights, room, cluster: utility.cluster, onSoundOn: syncSound, director,
    whenDialShown: dialWait.when,
  });
  if (dare) audioReady = () => experience.state.name !== 'ENTRY';
  // "Tap to enable sound." under Mute while the browser keeps audio blocked.
  mountSoundPrompt({ director, settings, cluster: utility.cluster, announce: dare?.announce ?? createAnnouncer() });
  // The idle room at the phone (S03 PHONE_READY); review links without the
  // dare show that room from ENTRY. Ambient lightning and the room items
  // live only there.
  const roomIdle = () => isRoomIdle(experience.state.name, { dare: Boolean(dare) });
  setupLightning({
    settings, preference, loop, flashLight, reactions, director, root: '../../public/assets/audio/', roomIdle,
  });
  exit = setupExit({
    experience, params, settings, preference, reactions, goTo: view.go, session: dialInput.session, cluster: utility.cluster,
    enterRoom: dare?.enterRoom, board: year.board, director, music: year.music, whenDialShown: dialWait.when,
  });
  // The S05 whisper's line on the TV's glass (room/tv-text.js). The screen
  // is merged into one static mesh per material (room.js), so it is found by
  // its material's name. Letters at least 18px (16px on a phone) or the call
  // shows its own line instead.
  let tvScreen = null;
  room.traverse((o) => {
    if (!tvScreen && o.isMesh && o.material?.name === 'crt-screen') tvScreen = o;
  });
  const tvText = createTvText({
    screen: tvScreen, camera, canvas, loop,
    reduced: () => preference.reduced || settings.values.intensity === 'gentle',
    minPx: () => (innerWidth < 700 ? 16 : 18),
  });
  call = setupCall({
    experience, settings, preference, reactions, goTo: view.go, session: dialInput.session, cluster: utility.cluster, director,
    whenDialShown: dialWait.when, tvText,
  });
  // Rare haunting details in the idle room (src/haunts/).
  const haunts = setupHaunts({
    room, phone, lights, camera, canvas, loop, experience, settings, preference, tier, director, rig, params, restLevels,
    onShadow: () => (renderer.shadowMap.needsUpdate = true),
  });
  // Room items that react to a click, a tap or the keyboard list.
  roomItems = setupRoomItems({
    room, lights, camera, canvas, renderer, loop, preference, intensity: () => intensity.value, director, experience, rig, reactions, haunts, restLevels,
    roomIdle, params, after: document.getElementById('view-toggle'),
  });
  view.setItems(roomItems);
  view.setEmptyTap(haunts.tap);
  // Every program (haunts and the dial view's objects included) starts
  // compiling now, before the first frame draws, and not mid-animation.
  warmUp({ renderer, scene, camera, target: post.composer.readBuffer });
  if (params.has('tunnel')) reviewTunnel({ experience, param: params.get('tunnel') });
}

main().catch((error) => {
  console.error('Scene failed to start', error);
  gate.fallback('error');
});
