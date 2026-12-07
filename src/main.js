import * as THREE from 'three';
import { createPlanet, getBiomeInfo, PLANET_RADIUS } from './planet.js?v=3';
import { populateWorldProps } from './props.js?v=3';
import { createNPCSystem } from './npcs.js?v=3';
import { createExplorerCharacter } from './character.js?v=8';
import { createInsectSystem, INSECT_SPECIES } from './insects.js?v=3';
import { createAudioSystem } from './audio.js?v=10';
import { createUI } from './ui.js?v=8';
import { clamp, sphericalAngle } from './utils.js?v=3';

const STORAGE_KEY = 'serangga_kumbara_save_v1';
const CONFIG_STORAGE_KEY = 'serangga_config_v1';

const DEFAULT_CONFIG = {
  audio: { music: 0.72, ambience: 0.78, sfx: 0.82 },
  autoFollow: true,
  appearance: {
    outfit: 'rimba',
    hat: 'bucket',
    net: 'classic',
    glasses: false,
    scarf: true,
    backpack: true,
  },
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return structuredClone ? structuredClone(DEFAULT_CONFIG) : JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    const parsed = JSON.parse(raw);
    return {
      audio: { ...DEFAULT_CONFIG.audio, ...(parsed.audio || {}) },
      autoFollow: typeof parsed.autoFollow === 'boolean' ? parsed.autoFollow : DEFAULT_CONFIG.autoFollow,
      appearance: { ...DEFAULT_CONFIG.appearance, ...(parsed.appearance || {}) },
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  }
}

function saveConfig(cfg) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

const userConfig = loadConfig();

// Detect mobile / coarse touch devices for optimal performance & responsive framing
function detectMobile() {
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches || window.innerWidth <= 760;
}
let isMobile = detectMobile();

// --- RENDERER & SCENE (Three.js r187 patterns, mobile-optimized DPR & shadows) ---
const canvas = document.querySelector('#game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd6eb);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.25, 360);

// --- STORYBOOK LIGHTING RIG ---
const hemiLight = new THREE.HemisphereLight(0xe0f5ff, 0x627c5c, 1.35);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d0, 2.45);
sunLight.castShadow = true;
const shadowRes = isMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.045;
const sCam = sunLight.shadow.camera;
sCam.near = 2;
sCam.far = 90;
sCam.left = -22;
sCam.right = 22;
sCam.top = 22;
sCam.bottom = -22;
scene.add(sunLight);
scene.add(sunLight.target);

// Cool airy rim fill so shaded side of the pocket planet stays cozy & pastel
const rimFill = new THREE.DirectionalLight(0xb3deff, 0.65);
rimFill.position.set(-28, -18, -24);
scene.add(rimFill);

// --- BUILD WORLD, PROPS, NPCS, EXPLORER CHARACTER & INSECTS ---
const planet = createPlanet(scene);
const props = populateWorldProps(planet);
const npcSystem = createNPCSystem(planet, props);
const character = createExplorerCharacter(scene);
const insectSystem = createInsectSystem(scene, props);
const audio = createAudioSystem();

// Subtle floating 3D guide chevron near Raka pointing toward nearest undiscovered (or pinned) insect!
const guideArrowGroup = new THREE.Group();
const arrowMesh = new THREE.Mesh(
  new THREE.ConeGeometry(0.16, 0.42, 4),
  new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.88 })
);
arrowMesh.rotation.x = Math.PI / 2;
arrowMesh.position.set(0, 0.16, 1.25);
guideArrowGroup.add(arrowMesh);
scene.add(guideArrowGroup);

// --- GAME STATE & PERSISTENCE ---
function loadCollection() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCollection(col) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(col));
  } catch {
    // ignore private browsing quota errors
  }
}

const gameState = {
  phase: 'loading', // 'loading' | 'title' | 'zooming' | 'playing'
  started: false,
  collection: loadCollection(),
  victoryShown: false,
  hitStopTimer: 0,
  shakeTimer: 0,
  elapsed: 0,
  zoomProgress: 0,
  zoomDuration: 2.45,
};

if (Object.keys(gameState.collection).length >= INSECT_SPECIES.length) {
  gameState.victoryShown = true;
}

// Messenger-style staged loading screen sequence -> reveals floating full planet!
const loadingEl = document.getElementById('loading-screen');
const loadingBarFill = document.getElementById('loading-bar-fill');
const loadingStatus = document.getElementById('loading-status');
const loadingPct = document.getElementById('loading-pct');
const titleOverlayEl = document.getElementById('title-overlay');

function setLoadingProgress(pct, text) {
  if (loadingBarFill) loadingBarFill.style.width = `${pct}%`;
  if (loadingStatus) loadingStatus.textContent = text;
  if (loadingPct) loadingPct.textContent = `${pct}%`;
}

function runLoadingSequence() {
  const stages = [
    [22, 'Menyiapkan planet mini...', 180],
    [52, 'Membangun perumahan, taman & sungai...', 480],
    [82, 'Menanam hutan & mengundang serangga...', 820],
    [100, 'Dunia Serangga siap dijelajahi!', 1120],
  ];
  for (const [pct, msg, delay] of stages) {
    setTimeout(() => setLoadingProgress(pct, msg), delay);
  }
  setTimeout(() => {
    gameState.phase = 'title';
    document.body.className = 'phase-title';
    if (loadingEl) loadingEl.classList.add('fade-out');
    if (titleOverlayEl) titleOverlayEl.classList.remove('hidden');
  }, 1420);
}
runLoadingSequence();

function beginIntroZoom() {
  if (gameState.phase !== 'title') return;
  gameState.phase = 'zooming';
  gameState.zoomProgress = 0;
  document.body.className = 'phase-zooming';
  camState.zoomStartPos.copy(camera.position);
  camState.zoomStartLook.set(0, 0, 0);
  camState.zoomStartUp.copy(camera.up).normalize();
  audio.unlock();
  audio.playIntroZoom();
}

// --- UI ---
let wardrobePreview = false;
let wardrobeOrbitAngle = 0.42; // Front-3/4 angle; player can also drag the open preview area to spin 360°!
let wardrobeDragging = false;
let wardrobeLastX = 0;

const ui = createUI({
  onStart() {
    beginIntroZoom();
  },
  canUseTouchMove() {
    return gameState.started && !ui.isModalOpen();
  },
  onUnlockAudio() {
    audio.unlock();
  },
  onSwing() {
    performNetSwing();
  },
  onToggleMute() {
    return audio.toggleMute();
  },
  onUiSound() {
    audio.unlock();
    audio.playUiClick();
  },
  onConfigToggle(isOpen, tab) {
    const enteringWardrobe = Boolean(isOpen && tab === 'outfit');
    if (enteringWardrobe && !wardrobePreview) {
      wardrobeOrbitAngle = 0.42;
    }
    wardrobePreview = enteringWardrobe;
    if (isOpen) ui.syncConfigUI(userConfig);
  },
  onConfigChange(patch, { silent = false } = {}) {
    audio.unlock();
    if (patch.audio) {
      Object.assign(userConfig.audio, patch.audio);
      audio.setVolumes(userConfig.audio);
    }
    if (typeof patch.autoFollow === 'boolean') {
      userConfig.autoFollow = patch.autoFollow;
      camState.autoFollow = patch.autoFollow;
      camState.manualCooldown = 0;
    }
    if (patch.appearance) {
      Object.assign(userConfig.appearance, patch.appearance);
      character.applyAppearance(userConfig.appearance);
      character.triggerCelebrate();
    }
    saveConfig(userConfig);
    ui.syncConfigUI(userConfig);
    if (!silent) audio.playUiClick();
  },
  onResetSave() {
    localStorage.removeItem(STORAGE_KEY);
    gameState.collection = {};
    gameState.victoryShown = false;
    ui.updateProgress(gameState.collection);
    character.setCaughtCount(0);
  },
});

// Apply persisted audio volumes & Shaheen appearance on startup
audio.setVolumes(userConfig.audio);
character.applyAppearance(userConfig.appearance);
ui.syncConfigUI(userConfig);
ui.updateProgress(gameState.collection);
character.setCaughtCount(Object.keys(gameState.collection).length);

// --- INPUT HANDLING (Keyboard + Mouse Orbit/Click + Touch) ---
const keys = new Set();
let sneakToggle = false;
let mouseDragging = false;
let mouseMoved = false;
let lastMouseX = 0;
let pendingYawDelta = 0;

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    if (gameState.started && !ui.isModalOpen()) e.preventDefault();
  }
  keys.add(code);

  if (!gameState.started) {
    // Allow starting with Enter or Space on the floating title screen!
    if (gameState.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      if (titleOverlayEl) {
        titleOverlayEl.classList.add('zooming-out');
        setTimeout(() => titleOverlayEl.classList.add('hidden'), 560);
      }
      beginIntroZoom();
    }
    return;
  }

  if (code === 'Tab' || code === 'KeyB') {
    e.preventDefault();
    ui.toggleGuide();
    return;
  }

  if (code === 'KeyM' || code === 'KeyO') {
    e.preventDefault();
    ui.toggleConfig();
    return;
  }

  if (code === 'Escape') {
    if (ui.isModalOpen()) ui.closeAllModals();
    return;
  }

  if (ui.isModalOpen()) return;

  if (code === 'Space') {
    performNetSwing();
  } else if (code === 'KeyC') {
    sneakToggle = !sneakToggle;
  } else if (code === 'KeyF') {
    toggleAutoFollow();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Desktop mouse drag rotates camera gently; quick left-click swings the net!
// Also supports dragging on the open 3D area while Config Wardrobe is open (both mouse & touch!) to inspect Shaheen 360°!
canvas.addEventListener('pointerdown', (e) => {
  if (wardrobePreview) {
    wardrobeDragging = true;
    wardrobeLastX = e.clientX;
    return;
  }
  if (e.pointerType === 'touch') return;
  if (!gameState.started || ui.isModalOpen()) return;
  audio.unlock();
  mouseDragging = true;
  mouseMoved = false;
  lastMouseX = e.clientX;
});

window.addEventListener('pointermove', (e) => {
  if (wardrobeDragging) {
    const dx = e.clientX - wardrobeLastX;
    wardrobeLastX = e.clientX;
    wardrobeOrbitAngle -= dx * 0.011;
    return;
  }
  if (e.pointerType === 'touch' || !mouseDragging) return;
  const dx = e.clientX - lastMouseX;
  lastMouseX = e.clientX;
  if (Math.abs(dx) > 2) mouseMoved = true;
  pendingYawDelta -= dx * 0.0042;
});

window.addEventListener('pointerup', (e) => {
  if (wardrobeDragging) {
    wardrobeDragging = false;
    return;
  }
  if (e.pointerType === 'touch' || !mouseDragging) return;
  mouseDragging = false;
  if (!mouseMoved && gameState.started && !ui.isModalOpen() && e.button === 0) {
    performNetSwing();
  }
});

window.addEventListener('pointercancel', () => {
  wardrobeDragging = false;
  mouseDragging = false;
});

function performNetSwing() {
  if (!gameState.started || ui.isModalOpen()) return;
  audio.unlock();
  if (character.triggerSwing()) {
    audio.playNetSwing();
  }
}

// Active automatic proximity villager dialogue state
let activeNpcId = null;

// --- SPHERICAL TRAILING & AUTO-FOLLOW CAMERA (parallel-transported for zero gimbal lock!) ---
const camState = {
  // Tangent forward vector on the sphere surface
  forward: character.state.facing.clone().normalize(),
  currentPos: new THREE.Vector3(),
  currentLook: new THREE.Vector3(),
  currentUp: character.state.dir.clone(),
  zoomStartPos: new THREE.Vector3(),
  zoomStartLook: new THREE.Vector3(),
  zoomStartUp: new THREE.Vector3(0, 1, 0),
  yawVelocity: 0,
  autoFollow: userConfig.autoFollow,
  manualCooldown: 0,
  initialized: false,
};

const _camRight = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _sunOffset = new THREE.Vector3(0.58, 0.72, 0.44).normalize();
const _arrowTargetDir = new THREE.Vector3();
const _arrowMat = new THREE.Matrix4();
const _arrowRight = new THREE.Vector3();
const _camCross = new THREE.Vector3();
const _zoomPos = new THREE.Vector3();
const _zoomLook = new THREE.Vector3();
const _zoomUp = new THREE.Vector3();

function easeInOutQuart(t) {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function updateCamera(dt) {
  const pDir = character.state.dir;
  const pPos = character.state.worldPos;

  // Responsive framing: wider FOV & slightly further camera on portrait mobile phones!
  const isPortrait = camera.aspect < 0.85;
  const playFov = isPortrait ? 56 : 48;

  // PHASE 1 & 2: Distant full-planet showcase (Messenger-style floating pocket planet!)
  if (gameState.phase === 'loading' || gameState.phase === 'title') {
    const orbitAngle = -0.35 + gameState.elapsed * 0.16;
    // Pull back slightly on portrait phones so the full sphere fits cleanly edge-to-edge!
    const distScale = isPortrait ? 1.24 : 1.0;
    const distHoriz = 74 * distScale;
    const elevY = 44 * distScale;
    _targetCamPos.set(
      Math.sin(orbitAngle) * distHoriz,
      elevY,
      Math.cos(orbitAngle) * distHoriz
    );
    const titleFov = isPortrait ? 48 : 42;
    if (Math.abs(camera.fov - titleFov) > 0.05) {
      camera.fov = titleFov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(_targetCamPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    return;
  }

  // Parallel transport camState.forward to stay strictly tangent to current planet normal
  camState.forward.addScaledVector(pDir, -camState.forward.dot(pDir));
  if (camState.forward.lengthSq() < 1e-6) {
    camState.forward.copy(character.state.facing);
  }
  camState.forward.normalize();

  // Compute ideal trailing camera target behind Shaheen
  const sneakZoom = character.state.sneaking ? 0.86 : 1.0;
  const portraitScale = isPortrait ? 1.14 : 1.0;
  const backDist = 11.2 * sneakZoom * portraitScale;
  const upDist = 7.3 * sneakZoom * portraitScale;

  _targetCamPos.copy(pPos)
    .addScaledVector(camState.forward, -backDist)
    .addScaledVector(pDir, upDist);

  _targetLook.copy(pPos)
    .addScaledVector(camState.forward, 1.8)
    .addScaledVector(character.state.facing, 0.75)
    .addScaledVector(pDir, 1.05);

  // PHASE 3: Dramatic silky zoom-in from full distant planet right down to Shaheen!
  if (gameState.phase === 'zooming') {
    gameState.zoomProgress = Math.min(1, gameState.zoomProgress + dt / gameState.zoomDuration);
    const t = gameState.zoomProgress;
    const e = easeInOutQuart(t);

    const arcLift = Math.sin(t * Math.PI) * 7.5;
    _zoomPos.copy(camState.zoomStartPos).lerp(_targetCamPos, e);
    _zoomPos.y += arcLift * (1 - e * 0.6);

    _zoomLook.copy(camState.zoomStartLook).lerp(_targetLook, easeInOutQuart(clamp(t * 1.12, 0, 1)));
    _zoomUp.copy(camState.zoomStartUp).lerp(pDir, e).normalize();

    const startFov = isPortrait ? 48 : 42;
    camera.fov = THREE.MathUtils.lerp(startFov, playFov, e);
    camera.updateProjectionMatrix();
    camera.position.copy(_zoomPos);
    camera.up.copy(_zoomUp);
    camera.lookAt(_zoomLook);

    camState.currentPos.copy(_zoomPos);
    camState.currentLook.copy(_zoomLook);
    camState.currentUp.copy(_zoomUp);
    camState.initialized = true;

    // Fade in HUD smoothly right before landing!
    if (t >= 0.86 && document.body.className !== 'phase-playing') {
      document.body.className = 'phase-playing';
    }
    if (t >= 1) {
      gameState.phase = 'playing';
      gameState.started = true;
      document.body.className = 'phase-playing';
      character.triggerCelebrate();
    }
    return;
  }

  // LIVE WARDROBE PREVIEW: frame Shaheen's FULL BODY (hat to boots!) cleanly in the open area above/beside the panel!
  if (wardrobePreview) {
    const facing = character.state.facing;
    const right = _camRight.crossVectors(facing, pDir).normalize();
    const orbitFwd = facing.clone().multiplyScalar(Math.cos(wardrobeOrbitAngle))
      .addScaledVector(right, Math.sin(wardrobeOrbitAngle))
      .normalize();
    const orbitRight = new THREE.Vector3().crossVectors(orbitFwd, pDir).normalize();

    const previewDist = isPortrait ? 6.6 : 5.2;
    const previewUp = isPortrait ? 2.15 : 1.75;
    _targetCamPos.copy(pPos)
      .addScaledVector(orbitFwd, previewDist)
      .addScaledVector(pDir, previewUp);

    // On portrait phones, aim slightly below Shaheen's feet so his ENTIRE body sits in the upper 56% above the bottom sheet!
    // On desktop, shift slightly left so his full body stands centered beside the right-side drawer!
    _targetLook.copy(pPos)
      .addScaledVector(pDir, isPortrait ? -0.58 : 0.88)
      .addScaledVector(orbitRight, isPortrait ? 0 : -1.05);

    const alpha = 1 - Math.exp(-7.5 * dt);
    camState.currentPos.lerp(_targetCamPos, alpha);
    camState.currentLook.lerp(_targetLook, alpha);
    camState.currentUp.lerp(pDir, alpha).normalize();
    camera.position.copy(camState.currentPos);
    camera.up.copy(camState.currentUp);
    camera.lookAt(camState.currentLook);
    return;
  }

  // PHASE 4: Normal gameplay trailing + gentle Messenger-style Auto-Follow Camera
  let manualYawInput = pendingYawDelta;
  pendingYawDelta = 0;
  if (keys.has('KeyQ')) manualYawInput += dt * 1.45;
  if (keys.has('KeyR')) manualYawInput -= dt * 1.45;

  if (Math.abs(manualYawInput) > 1e-5) {
    // Damped orbital drag momentum (silky, zero jitter!)
    camState.yawVelocity = THREE.MathUtils.lerp(camState.yawVelocity, manualYawInput / Math.max(dt, 0.008), 0.45);
    camState.manualCooldown = 1.6;
  } else {
    camState.yawVelocity *= Math.exp(-9.5 * dt);
    if (Math.abs(camState.yawVelocity) < 0.002) camState.yawVelocity = 0;
    if (mouseDragging) {
      camState.manualCooldown = 1.6;
    } else if (camState.manualCooldown > 0) {
      camState.manualCooldown = Math.max(0, camState.manualCooldown - dt);
    }
  }

  if (Math.abs(camState.yawVelocity) > 0.002) {
    camState.forward.applyAxisAngle(pDir, camState.yawVelocity * dt).normalize();
  }

  // Gentle Messenger-style auto-follow orbit:
  // - Pressing W glides straight and steady
  // - Pressing A/D pans smoothly ~65-75 deg/sec to gradually frame behind Shaheen (never dizzy!)
  // - Pressing S lets Shaheen walk toward the camera while camera stays calm & steady (no 180 flip!)
  if (camState.autoFollow && camState.manualCooldown <= 0 && character.state.speed > 0.45) {
    const facing = character.state.facing;
    const dot = clamp(camState.forward.dot(facing), -1, 1);
    if (dot > -0.45) {
      _camCross.crossVectors(camState.forward, facing);
      const signedAngle = Math.atan2(pDir.dot(_camCross), dot);
      const speedFactor = clamp(character.state.speed / character.state.maxRunSpeed, 0.25, 1);
      // Softly capped angular pan rate (~1.25 rad/s max, matching Messenger's relaxed ~70 deg/sec feel)
      const maxPan = 1.25 * dt * speedFactor;
      const turnStep = clamp(signedAngle * (1 - Math.exp(-1.35 * dt * speedFactor)), -maxPan, maxPan);
      camState.forward.applyAxisAngle(pDir, turnStep).normalize();
    }
  }

  _camRight.crossVectors(camState.forward, pDir).normalize();

  _targetCamPos.copy(pPos)
    .addScaledVector(camState.forward, -backDist)
    .addScaledVector(pDir, upDist);

  _targetLook.copy(pPos)
    .addScaledVector(camState.forward, 1.55)
    .addScaledVector(character.state.facing, 0.55)
    .addScaledVector(pDir, 1.02);

  if (gameState.shakeTimer > 0) {
    gameState.shakeTimer = Math.max(0, gameState.shakeTimer - dt);
    const mag = (gameState.shakeTimer / 0.22) * 0.16;
    _targetCamPos.x += (Math.random() - 0.5) * mag;
    _targetCamPos.y += (Math.random() - 0.5) * mag;
    _targetCamPos.z += (Math.random() - 0.5) * mag;
  }

  // Frame-rate independent exponential camera damping (silky & calm like Messenger!)
  const posAlpha = 1 - Math.exp(-6.2 * dt);
  const lookAlpha = 1 - Math.exp(-7.8 * dt);
  const upAlpha = 1 - Math.exp(-6.5 * dt);
  if (!camState.initialized) {
    camState.currentPos.copy(_targetCamPos);
    camState.currentLook.copy(_targetLook);
    camState.currentUp.copy(pDir);
    camState.initialized = true;
  } else {
    camState.currentPos.lerp(_targetCamPos, posAlpha);
    camState.currentLook.lerp(_targetLook, lookAlpha);
    camState.currentUp.lerp(pDir, upAlpha).normalize();
  }

  // Smoothly adapt FOV on viewport orientation changes during gameplay
  if (Math.abs(camera.fov - playFov) > 0.08) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, playFov, clamp(dt * 6, 0, 1));
    camera.updateProjectionMatrix();
  }

  camera.position.copy(camState.currentPos);
  camera.up.copy(camState.currentUp);
  camera.lookAt(camState.currentLook);
}

function toggleAutoFollow() {
  camState.autoFollow = !camState.autoFollow;
  userConfig.autoFollow = camState.autoFollow;
  camState.manualCooldown = 0;
  saveConfig(userConfig);
  ui.syncConfigUI(userConfig);
  audio.unlock();
  audio.playUiClick();
}

// --- RESIZE (responsive DPR + orientation safe) ---
window.addEventListener('resize', () => {
  isMobile = detectMobile();
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- MAIN LOOP (THREE.Timer, r187) ---
const timer = new THREE.Timer();
timer.connect(document);

let compassTick = 0;

renderer.setAnimationLoop(() => {
  timer.update();
  const rawDt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
  gameState.elapsed += rawDt;

  // Brief celebratory hit-stop freeze on insect catch for crisp game feel!
  if (gameState.hitStopTimer > 0) {
    gameState.hitStopTimer -= rawDt;
    renderer.render(scene, camera);
    return;
  }
  const dt = rawDt;

  // Gather movement input (WASD + Arrows + Messenger-style Touch-Anywhere Dynamic Joystick)
  let inputX = ui.touchInput.x;
  let inputY = ui.touchInput.y;
  if (gameState.started && !ui.isModalOpen()) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) inputY += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) inputY -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
  }
  const mag = Math.hypot(inputX, inputY);
  if (mag > 1) {
    inputX /= mag;
    inputY /= mag;
  }

  const sneaking = gameState.started && (
    keys.has('ShiftLeft') ||
    keys.has('ShiftRight') ||
    sneakToggle ||
    ui.touchInput.sneakToggle ||
    ui.touchInput.autoSneak
  );

  // Update camera basis for movement
  _camRight.crossVectors(camState.forward, character.state.dir).normalize();

  // Update Explorer Character
  const { isActiveHitFrame } = character.update(dt, gameState.elapsed, {
    inputX: gameState.started ? inputX : 0,
    inputY: gameState.started ? inputY : 0,
    sneak: sneaking,
    camForward: camState.forward,
    camRight: _camRight,
    obstacles: planet.obstacles,
    onStep: (isSneak) => audio.playStep(isSneak),
  });

  // Check bug catch during the active net-swing hit frame!
  if (isActiveHitFrame) {
    const caughtSpecies = insectSystem.tryCatch(
      character.state.worldPos,
      character.state.facing,
      character.state.netTipWorldPos,
      character.state.dir
    );
    if (caughtSpecies) {
      const prev = gameState.collection[caughtSpecies.id] || 0;
      const isNew = prev === 0;
      gameState.collection[caughtSpecies.id] = prev + 1;
      saveCollection(gameState.collection);

      gameState.hitStopTimer = 0.055;
      gameState.shakeTimer = 0.22;
      character.triggerCelebrate();
      character.setCaughtCount(Object.keys(gameState.collection).length);
      audio.playCatch(isNew);
      ui.updateProgress(gameState.collection);
      ui.showCatchToast(caughtSpecies, isNew);

      // Check full 8/8 mission completion!
      if (!gameState.victoryShown && Object.keys(gameState.collection).length >= INSECT_SPECIES.length) {
        gameState.victoryShown = true;
        setTimeout(() => {
          audio.playVictory();
          ui.showVictory();
        }, 1200);
      }
    }
  }

  // Update Planet, Props, Villager NPCs & Insects
  planet.update(dt, gameState.elapsed);
  props.update(dt, gameState.elapsed);
  npcSystem.update(dt, gameState.elapsed, character.state.dir);
  insectSystem.update(dt, gameState.elapsed, {
    playerDir: character.state.dir,
    playerSpeed: character.state.speed,
    playerSneaking: character.state.sneaking,
    onStartled: (sp) => {
      audio.playStartled();
      ui.showStartledHint(sp);
    },
  });

  // Follow player with Shadow-Casting Sun so crisp shadows work everywhere on the sphere!
  sunLight.position.copy(character.state.worldPos).addScaledVector(_sunOffset, 32);
  sunLight.target.position.copy(character.state.worldPos);
  sunLight.target.updateMatrixWorld();

  // Update Camera (handles distant planet showcase -> smooth zoom-in -> auto-follow!)
  updateCamera(dt);

  // Update HUD Zone, Sneak badge & Adaptive Calm Soundscape (wind, water stream, birds, music)
  const biome = getBiomeInfo(character.state.dir);
  ui.updateZone(biome.name);
  ui.updateSneakIndicator(character.state.sneaking);
  audio.updateAmbience(dt, biome);

  // Automatic Proximity Villager Greetings (no button needed — speech bubble pops up cleanly!)
  if (gameState.started && !ui.isModalOpen()) {
    const enterRange = 4.0;
    const leaveRange = 5.2;
    const nearNpc = npcSystem.getNearestInteractable(character.state.dir, activeNpcId ? leaveRange : enterRange);
    if (nearNpc) {
      const distMeters = sphericalAngle(character.state.dir, nearNpc.dir) * PLANET_RADIUS;
      if (nearNpc.id !== activeNpcId && distMeters <= enterRange) {
        activeNpcId = nearNpc.id;
        ui.showAutoDialogue(
          nearNpc.speaker,
          nearNpc.role,
          nearNpc.accent,
          nearNpc.getDialogue(gameState.collection)
        );
      }
    } else if (activeNpcId) {
      activeNpcId = null;
      ui.hideAutoDialogue();
    }
  } else if (activeNpcId) {
    activeNpcId = null;
    ui.hideAutoDialogue();
  }

  compassTick += dt;
  if (compassTick > 0.12) {
    compassTick = 0;
    const pinnedId = ui.getPinnedSpeciesId();
    let targetSpeciesId = pinnedId;
    if (!targetSpeciesId) {
      // Automatically guide softly toward nearest undiscovered species!
      let best = null;
      for (const sp of INSECT_SPECIES) {
        if (gameState.collection[sp.id]) continue;
        const cand = insectSystem.findNearestOfSpecies(sp.id, character.state.dir);
        if (cand && (!best || cand.distanceMeters < best.distanceMeters)) {
          best = cand;
        }
      }
      if (best) {
        ui.updateCompassHint(best, null);
        _arrowTargetDir.copy(best.insect.dir);
        guideArrowGroup.visible = gameState.started && best.distanceMeters > 3.2;
      } else {
        ui.updateCompassHint(null, null);
        guideArrowGroup.visible = false;
      }
    } else {
      const tracked = insectSystem.findNearestOfSpecies(pinnedId, character.state.dir);
      ui.updateCompassHint(tracked, pinnedId);
      if (tracked) {
        _arrowTargetDir.copy(tracked.insect.dir);
        guideArrowGroup.visible = gameState.started && tracked.distanceMeters > 2.8;
      } else {
        guideArrowGroup.visible = false;
      }
    }
  }

  // Orient subtle golden guide chevron tangent to sphere around Raka's feet
  if (guideArrowGroup.visible) {
    const up = character.state.dir;
    const fwd = _arrowTargetDir.clone().sub(up);
    fwd.addScaledVector(up, -fwd.dot(up));
    if (fwd.lengthSq() > 1e-6) {
      fwd.normalize();
      _arrowRight.crossVectors(up, fwd).normalize();
      _arrowMat.makeBasis(_arrowRight, up, fwd);
      guideArrowGroup.position.copy(character.state.worldPos);
      guideArrowGroup.quaternion.setFromRotationMatrix(_arrowMat);
      arrowMesh.position.z = 1.25 + Math.sin(gameState.elapsed * 5) * 0.12;
    }
  }

  renderer.render(scene, camera);
});

// Expose hooks for debugging & Playwright verification
Object.assign(window, {
  renderer,
  scene,
  camera,
  game: {
    planet,
    props,
    npcSystem,
    character,
    insectSystem,
    gameState,
    startNow() {
      if (loadingEl) loadingEl.classList.add('fade-out');
      if (titleOverlayEl) titleOverlayEl.classList.add('hidden');
      gameState.phase = 'playing';
      gameState.started = true;
      document.body.className = 'phase-playing';
    },
    resetSave() {
      localStorage.removeItem(STORAGE_KEY);
      gameState.collection = {};
      gameState.victoryShown = false;
      ui.updateProgress(gameState.collection);
      character.setCaughtCount(0);
    },
  },
});
