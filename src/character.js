import * as THREE from 'three';
import {
  createToonMaterial,
  createCanvasTexture,
  bakeStaticMeshes,
  orientObjectOnSphere,
  sphericalAngle,
  clamp,
  latLonToDir,
} from './utils.js?v=20';
import { ball, smallBall, softBox, lathe, tube, taper, plate, put, addFace } from './shapes.js?v=20';
import {
  PLANET_RADIUS,
  getWalkableRadius,
  getBiomeInfo,
} from './planet.js?v=20';

// Curated storybook outfit palettes, hat styles & net styles for Shaheen
export const OUTFIT_THEMES = {
  rimba: {
    label: 'Rimba',
    swatch: '#5c946e',
    accent: '#ebd8b0',
    shirt: 0x4ca69a,
    vest: 0xebd8b0,
    pocket: 0xd4be8e,
    scarf: 0xdf7356,
    shorts: 0x6d5a47,
    boots: 0x874c34,
    hat: 0x6c9665,
    hatBand: 0xd96b52,
    pack: 0x8f6b4b,
    packFlap: 0xa87f5a,
  },
  senja: {
    label: 'Senja',
    swatch: '#d96b52',
    accent: '#f7e5c6',
    shirt: 0xf7ead4,
    vest: 0xd96b52,
    pocket: 0xbd5640,
    scarf: 0xf2c14e,
    shorts: 0x45536b,
    boots: 0x5c3e31,
    hat: 0xc95d46,
    hatBand: 0xf2c14e,
    pack: 0x5f4d43,
    packFlap: 0x7d6558,
  },
  samudra: {
    label: 'Samudra',
    swatch: '#4a85a8',
    accent: '#d8f3ee',
    shirt: 0xd9f2ee,
    vest: 0x4a85a8,
    pocket: 0x3a6f8f,
    scarf: 0xe6a64c,
    shorts: 0x4b5c6b,
    boots: 0x704a36,
    hat: 0x467b9c,
    hatBand: 0xe6a64c,
    pack: 0x7d6049,
    packFlap: 0x99795e,
  },
  mentari: {
    label: 'Mentari',
    swatch: '#e8b648',
    accent: '#5c946e',
    shirt: 0x5e9c76,
    vest: 0xf0c154,
    pocket: 0xd6a63e,
    scarf: 0xd96b52,
    shorts: 0x5c5346,
    boots: 0x7d4c33,
    hat: 0x508565,
    hatBand: 0xf0c154,
    pack: 0x8a6443,
    packFlap: 0xa67c56,
  },
  lavender: {
    label: 'Taman',
    swatch: '#9b77ad',
    accent: '#fff0d9',
    shirt: 0xfff0d9,
    vest: 0x9b77ad,
    pocket: 0x836194,
    scarf: 0xf28eb2,
    shorts: 0x544d63,
    boots: 0x6b473e,
    hat: 0x8c689e,
    hatBand: 0xf28eb2,
    pack: 0x755966,
    packFlap: 0x917180,
  },
};

export const HAT_STYLES = [
  { id: 'bucket', label: 'Topi Rimba' },
  { id: 'straw', label: 'Topi Jerami' },
  { id: 'cap', label: 'Topi Petualang' },
  { id: 'beanie', label: 'Kupluk' },
];

export const NET_STYLES = {
  classic: { label: 'Bambu', swoosh: 0xfffdf2 },
  forest: { label: 'Pinus', swoosh: 0xc9ffe3 },
  royal: { label: 'Bintang', swoosh: 0xffe680 },
};

export function createExplorerCharacter(scene) {
  const root = new THREE.Group();
  root.name = 'ExplorerCharacter';

  // Inner body rig for procedural lean, bounce, crouch & squash-stretch
  const rig = new THREE.Group();
  root.add(rig);

  // Subtle grounded contact shadow blob beneath feet
  const shadowBlob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({
      color: 0x1e2b24,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  shadowBlob.rotation.x = -Math.PI / 2;
  shadowBlob.position.y = 0.03;
  root.add(shadowBlob);

  // Subtle stealth ring shown while sneaking (Mengendap)
  const stealthRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.67, 64),
    new THREE.MeshBasicMaterial({
      color: 0x8ef5c8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stealthRing.rotation.x = -Math.PI / 2;
  stealthRing.position.y = 0.05;
  root.add(stealthRing);

  // --- LEGS & BOOTS ---
  const shortsMat = createToonMaterial(0x6d5a47);
  const skinMat = createToonMaterial(0xf9cda6);
  const sockMat = createToonMaterial(0xfff8e8);
  const bootMat = createToonMaterial(0x874c34);
  const soleMat = createToonMaterial(0x4a3028);
  const creamMat = createToonMaterial(0xfff3d6);
  const goldMat = createToonMaterial(0xffd166);
  const O = { outline: 1 };

  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, 0.56, 0);
    put(hip, lathe([[0.105, -0.21], [0.138, -0.205], [0.138, -0.17], [0.13, -0.16], [0.122, 0.04], [0.08, 0.09]], 18), shortsMat, [0, 0, 0], O);
    put(hip, lathe([[0.07, -0.42], [0.08, -0.32], [0.072, -0.2], [0.075, -0.1]], 16), skinMat, [0, 0, 0], O);
    // Folded sock cuff
    put(hip, lathe([[0.075, -0.45], [0.088, -0.42], [0.098, -0.39], [0.1, -0.35], [0.09, -0.33], [0.072, -0.335]], 16), sockMat, [0, 0, 0], O);
    // Rounded hiking boot with toe cap, sole and laces
    put(hip, lathe([[0.1, -0.53], [0.105, -0.47], [0.1, -0.415], [0.088, -0.405]], 16), bootMat, [0, 0, -0.005], O);
    put(hip, ball, bootMat, [0, -0.495, 0.075], { scale: [0.205, 0.165, 0.31], outline: 1 });
    put(hip, softBox(0.215, 0.05, 0.35, 0.024), soleMat, [0, -0.553, 0.05], O);
    for (let i = 0; i < 3; i++) {
      put(hip, softBox(0.1, 0.014, 0.018, 0.006), creamMat, [0, -0.412 - i * 0.017, 0.075 + i * 0.04], { rot: [0.35, 0, 0], castShadow: false });
    }
    rig.add(hip);
    return hip;
  }
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --- TORSO (Customizable Shirt + Explorer Vest + Pockets + Optional Scarf) ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.86;
  rig.add(torsoGroup);
  const torso = new THREE.Group();
  torsoGroup.add(torso);

  const shirtMat = createToonMaterial(0x4ca69a);
  const vestMat = createToonMaterial(0xebd8b0);
  const pocketMat = createToonMaterial(0xd4be8e);
  const kerchiefMat = createToonMaterial(0xdf7356);

  put(torso, lathe([[0.001, -0.34], [0.2, -0.32], [0.24, -0.2], [0.235, 0.0], [0.225, 0.14], [0.17, 0.25], [0.09, 0.3], [0.09, 0.34]], 28), shirtMat, [0, 0, 0], O);
  put(torso, lathe([[0.2, -0.33], [0.252, -0.31], [0.255, -0.24], [0.24, -0.22]], 28), shortsMat, [0, 0, 0], O);
  // Belt + buckle
  put(torso, lathe([[0.24, -0.25], [0.264, -0.245], [0.264, -0.2], [0.24, -0.195]], 28), soleMat, [0, 0, 0], { castShadow: false });
  put(torso, softBox(0.09, 0.065, 0.02, 0.012), goldMat, [0, -0.222, 0.268], { castShadow: false });
  // Vest wraps the body and stays open down the middle
  const gap = 0.3;
  const vestGeo = new THREE.LatheGeometry(
    [[0.268, -0.19], [0.272, -0.16], [0.262, 0.02], [0.25, 0.14], [0.2, 0.235], [0.17, 0.26]].map(([r, y]) => new THREE.Vector2(r, y)),
    26, gap, Math.PI * 2 - gap * 2
  );
  put(torso, vestGeo, vestMat, [0, 0, 0], O);
  for (const s of [-1, 1]) {
    const hem = [[-0.19, 0.27], [-0.05, 0.268], [0.06, 0.261], [0.14, 0.252], [0.23, 0.203]].map(([y, r]) => [Math.sin(gap) * r * s, y, Math.cos(gap) * r]);
    put(torso, tube(hem, 0.013, { segments: 10 }), pocketMat, [0, 0, 0], { castShadow: false });
    // Flapped pocket with a button
    const pocket = new THREE.Group();
    pocket.position.set(s * 0.152, -0.085, 0.222);
    pocket.rotation.y = s * 0.6;
    torso.add(pocket);
    put(pocket, softBox(0.12, 0.12, 0.03, 0.015), pocketMat, [0, 0, 0.004], O);
    put(pocket, softBox(0.128, 0.045, 0.036, 0.012), vestMat, [0, 0.048, 0.006], O);
    put(pocket, smallBall, goldMat, [0, 0.04, 0.027], { scale: 0.022, castShadow: false });
  }
  for (const y of [0.1, 0.0, -0.1]) put(torso, smallBall, creamMat, [0, y, 0.236], { scale: [0.03, 0.03, 0.016], castShadow: false });

  // Cozy explorer scarf: chunky neck wrap + front drape + fluttering back tail
  const kerchief = new THREE.Group();
  kerchief.position.y = 0.24;
  torsoGroup.add(kerchief);
  const wrapGeo = new THREE.TorusGeometry(0.17, 0.07, 12, 28);
  put(kerchief, wrapGeo, kerchiefMat, [0, 0.0, 0.01], { rot: [Math.PI / 2 + 0.12, 0, 0], outline: 1 });
  put(kerchief, wrapGeo, kerchiefMat, [0, 0.055, 0.0], { rot: [Math.PI / 2 - 0.1, 0, 0], scale: [0.9, 0.9, 0.85], outline: 1 });
  put(kerchief, ball, kerchiefMat, [0.06, -0.02, 0.225], { scale: [0.13, 0.12, 0.1], outline: 1 });
  const scarfTail = () => plate((s) => {
    s.moveTo(-0.045, 0);
    s.quadraticCurveTo(-0.08, -0.14, -0.08, -0.27);
    s.lineTo(-0.04, -0.25); s.lineTo(0, -0.28); s.lineTo(0.04, -0.25); s.lineTo(0.08, -0.27);
    s.quadraticCurveTo(0.08, -0.14, 0.045, 0);
  }, 0.035);
  put(kerchief, scarfTail(), kerchiefMat, [0.075, -0.05, 0.262], { rot: [-0.06, 0.15, 0.12], outline: 1 });
  put(kerchief, softBox(0.15, 0.028, 0.042, 0.008), creamMat, [0.1, -0.255, 0.278], { rot: [-0.06, 0.15, 0.12], castShadow: false });

  const scarfBackTail = new THREE.Group();
  scarfBackTail.userData.dynamic = true;
  scarfBackTail.position.set(-0.08, 0.02, -0.2);
  put(scarfBackTail, scarfTail(), kerchiefMat, [0, 0.02, -0.04], { rot: [0.28, 0, 0], outline: 1 });
  kerchief.add(scarfBackTail);

  // --- BACKPACK + BEDROLL + GLOWING SPECIMEN JAR ---
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.0, -0.33);
  torsoGroup.add(backpack);

  const packBodyMat = createToonMaterial(0x8f6b4b);
  const packFlapMat = createToonMaterial(0xa87f5a);
  put(backpack, softBox(0.42, 0.44, 0.24, 0.075), packBodyMat, [0, 0, 0], O);
  put(backpack, softBox(0.45, 0.2, 0.28, 0.07), packFlapMat, [0, 0.155, -0.005], O);
  put(backpack, softBox(0.28, 0.17, 0.08, 0.035), packFlapMat, [0, -0.1, -0.135], O);
  put(backpack, softBox(0.29, 0.05, 0.09, 0.02), packBodyMat, [0, -0.03, -0.136], { castShadow: false });
  for (const s of [-0.11, 0.11]) {
    put(backpack, softBox(0.04, 0.17, 0.016, 0.007), soleMat, [s, 0.07, -0.148], { castShadow: false });
    put(backpack, softBox(0.055, 0.045, 0.02, 0.01), goldMat, [s, 0.03, -0.155], { castShadow: false });
  }
  put(backpack, tube([[-0.05, 0.24, 0], [0, 0.31, 0], [0.05, 0.24, 0]], 0.014), soleMat);
  // Rolled sleeping mat with spiral ends and straps
  put(backpack, lathe([[0.001, -0.27], [0.075, -0.27], [0.082, -0.25], [0.082, 0.25], [0.075, 0.27], [0.001, 0.27]], 18), 0xf4dfb4, [0, -0.285, -0.01], { rot: [0, 0, Math.PI / 2], outline: 1 });
  for (const s of [-1, 1]) {
    put(backpack, new THREE.TorusGeometry(0.045, 0.009, 6, 16), soleMat, [s * 0.272, -0.285, -0.01], { rot: [0, Math.PI / 2, 0], castShadow: false });
    put(backpack, new THREE.TorusGeometry(0.084, 0.011, 6, 20), soleMat, [s * 0.14, -0.285, -0.01], { rot: [0, Math.PI / 2, 0], castShadow: false });
    // Shoulder straps over the vest
    put(backpack, tube([[s * 0.15, 0.17, 0.12], [s * 0.165, 0.275, 0.29], [s * 0.185, 0.16, 0.54], [s * 0.225, -0.05, 0.52], [s * 0.235, -0.16, 0.3], [s * 0.17, -0.18, 0.12]], 0.021, { segments: 22 }), packFlapMat, [0, 0, 0], O);
  }

  const jarGroup = new THREE.Group();
  jarGroup.position.set(0.27, -0.06, 0.0);
  const jarGlass = new THREE.Mesh(
    lathe([[0.07, -0.11], [0.088, -0.09], [0.088, 0.06], [0.07, 0.09]], 20),
    new THREE.MeshBasicMaterial({ color: 0xc9fbf4, transparent: true, opacity: 0.5, depthWrite: false })
  );
  const jarGlow = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: 0xffe35c }));
  const jarGlowHolder = new THREE.Group();
  jarGlowHolder.scale.setScalar(0.1);
  jarGlowHolder.userData.dynamic = true;
  jarGlowHolder.add(jarGlow);
  jarGlow.visible = false;
  put(jarGroup, lathe([[0.001, 0.13], [0.085, 0.128], [0.09, 0.12], [0.09, 0.085], [0.07, 0.08]].reverse(), 20), 0xd49654, [0, 0, 0], O);
  put(jarGroup, lathe([[0.001, -0.115], [0.08, -0.115], [0.086, -0.09]], 20), 0x8fd6cf, [0, 0, 0], O);
  put(jarGroup, tube([[0.055, -0.07, 0.07], [0.058, 0.0, 0.074], [0.055, 0.05, 0.07]], 0.007), new THREE.MeshBasicMaterial({ color: 0xffffff }), [0, 0, 0], { castShadow: false });
  jarGroup.add(jarGlass, jarGlowHolder);
  backpack.add(jarGroup);

  // --- HEAD, OPTIONAL ROUND GLASSES & 4 SWAPPABLE 3D HATS ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.5, 0);
  torsoGroup.add(headGroup);
  const headBase = new THREE.Group();
  headGroup.add(headBase);

  put(headBase, new THREE.SphereGeometry(0.305, 36, 26), skinMat, [0, 0, 0], O);
  addFace(headBase, 0.305, skinMat, { brow: 0x4a3024 });

  const hairMat = createToonMaterial(0x553828);
  const hairDark = createToonMaterial(0x432b1f);
  put(headBase, new THREE.SphereGeometry(0.322, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, [0, 0.02, -0.035], { rot: [-0.42, 0, 0], outline: 1 });
  // Tousled fringe, sideburns and nape locks
  const lock = (from, mid, to, r = 0.05, mat = hairMat) => put(headBase, taper([from, mid, to], r, 0.008, { segments: 8, sides: 8 }), mat, [0, 0, 0], O);
  lock([-0.05, 0.27, 0.16], [-0.12, 0.215, 0.255], [-0.2, 0.115, 0.245], 0.062);
  lock([0.02, 0.28, 0.16], [-0.01, 0.235, 0.27], [-0.075, 0.135, 0.298], 0.062);
  lock([0.06, 0.27, 0.15], [0.09, 0.22, 0.262], [0.055, 0.135, 0.3], 0.058);
  lock([0.12, 0.25, 0.13], [0.18, 0.19, 0.225], [0.2, 0.1, 0.24], 0.058);
  for (const s of [-1, 1]) {
    lock([s * 0.27, 0.14, 0.03], [s * 0.305, 0.03, 0.075], [s * 0.285, -0.075, 0.09], 0.05);
    lock([s * 0.15, 0.02, -0.27], [s * 0.17, -0.12, -0.27], [s * 0.13, -0.23, -0.21], 0.075, hairDark);
  }
  lock([0, 0.02, -0.3], [0, -0.13, -0.3], [0.02, -0.25, -0.23], 0.09, hairDark);

  // Optional round explorer glasses
  const glassesGroup = new THREE.Group();
  glassesGroup.visible = false;
  headGroup.add(glassesGroup);
  const frameMat = createToonMaterial(0x5b3a26);
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.26, depthWrite: false });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.112, 0.005, 0.312);
    eye.rotation.y = s * 0.24;
    glassesGroup.add(eye);
    put(eye, new THREE.TorusGeometry(0.078, 0.013, 10, 28), frameMat, [0, 0, 0], { castShadow: false });
    eye.add(new THREE.Mesh(new THREE.CircleGeometry(0.074, 24), lensMat));
    put(eye, softBox(0.012, 0.05, 0.004, 0.001), new THREE.MeshBasicMaterial({ color: 0xffffff }), [-0.03, 0.02, 0.006], { rot: [0, 0, -0.6], castShadow: false });
    put(glassesGroup, tube([[s * 0.186, 0.01, 0.295], [s * 0.285, 0.02, 0.17], [s * 0.318, 0.02, 0.02]], 0.01), frameMat, [0, 0, 0], { castShadow: false });
  }
  put(glassesGroup, tube([[-0.036, 0.015, 0.328], [0, 0.03, 0.334], [0.036, 0.015, 0.328]], 0.011), frameMat, [0, 0, 0], { castShadow: false });

  // Hat container holding 4 handcrafted swappable 3D hats
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.21, -0.01);
  hatGroup.rotation.x = -0.08;
  headGroup.add(hatGroup);

  const hatMat = createToonMaterial(0x6c9665);
  const hatBandMat = createToonMaterial(0xd96b52);

  // Hat 1: Bucket Hat (Topi Rimba) with stitched brim and leaf pin
  const hatBucket = new THREE.Group();
  put(hatBucket, lathe([[0.3, -0.0], [0.5, -0.11], [0.52, -0.105], [0.52, -0.085], [0.42, -0.02], [0.345, 0.05], [0.325, 0.12], [0.285, 0.225], [0.25, 0.262], [0.001, 0.275]], 40), hatMat, [0, 0, 0], O);
  put(hatBucket, lathe([[0.34, 0.03], [0.362, 0.035], [0.35, 0.095], [0.33, 0.1]], 40), hatBandMat, [0, 0, 0], { castShadow: false });
  for (const [r, y] of [[0.476, -0.054], [0.434, -0.026]]) {
    put(hatBucket, new THREE.TorusGeometry(r, 0.005, 5, 48), creamMat, [0, y, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  }
  for (const s of [-1, 1]) put(hatBucket, new THREE.TorusGeometry(0.018, 0.007, 6, 14), goldMat, [s * 0.315, 0.155, 0.02], { rot: [0, Math.PI / 2, 0], castShadow: false });
  const leafPin = plate((s) => {
    s.moveTo(-0.075, 0);
    s.quadraticCurveTo(-0.01, 0.065, 0.085, 0.01);
    s.quadraticCurveTo(0, -0.055, -0.075, 0);
  }, 0.018);
  put(hatBucket, leafPin, goldMat, [0.21, 0.09, 0.305], { rot: [0, 0.6, 0.6], outline: 1 });
  put(hatBucket, leafPin, 0x8ed67a, [0.245, 0.075, 0.28], { rot: [0, 0.7, -0.3], outline: 1 });
  hatGroup.add(hatBucket);

  // Hat 2: Wide Sun Straw Hat (Topi Jerami) with woven rings
  const hatStraw = new THREE.Group();
  hatStraw.visible = false;
  const strawMat = createToonMaterial(0xf2d583);
  const strawDark = createToonMaterial(0xd6ae55);
  put(hatStraw, lathe([[0.3, -0.03], [0.62, -0.055], [0.645, -0.04], [0.62, -0.02], [0.45, 0.015], [0.345, 0.03], [0.33, 0.14], [0.27, 0.235], [0.15, 0.275], [0.001, 0.285]], 44), strawMat, [0, 0, 0], O);
  for (const [r, y] of [[0.6, -0.013], [0.535, 0.002], [0.47, 0.014], [0.41, 0.024], [0.318, 0.17], [0.285, 0.221], [0.21, 0.26], [0.11, 0.281]]) {
    put(hatStraw, new THREE.TorusGeometry(r, 0.006, 5, 48), strawDark, [0, y, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  }
  put(hatStraw, lathe([[0.33, 0.03], [0.358, 0.035], [0.35, 0.1], [0.325, 0.105]], 40), hatBandMat, [0, 0, 0], { castShadow: false });
  for (const s of [-1, 1]) put(hatStraw, ball, hatBandMat, [0.31 + s * 0.02, 0.07, -0.15 - s * 0.055], { scale: [0.05, 0.08, 0.12], rot: [s * 0.4, 0.5, 0], outline: 1 });
  hatGroup.add(hatStraw);

  // Hat 3: Sporty Explorer Cap (Topi Petualang)
  const hatCap = new THREE.Group();
  hatCap.visible = false;
  put(hatCap, new THREE.SphereGeometry(0.34, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat, [0, -0.03, 0], { scale: [1, 0.92, 1], outline: 1 });
  const visorGeo = plate((s) => {
    s.moveTo(-0.27, 0);
    s.bezierCurveTo(-0.3, 0.2, -0.16, 0.36, 0, 0.36);
    s.bezierCurveTo(0.16, 0.36, 0.3, 0.2, 0.27, 0);
    s.quadraticCurveTo(0, 0.13, -0.27, 0);
  }, 0.03, 14);
  put(hatCap, visorGeo, hatBandMat, [0, 0.0, 0.2], { rot: [Math.PI / 2 + 0.16, 0, 0], outline: 1 });
  for (let i = 0; i < 3; i++) put(hatCap, new THREE.TorusGeometry(0.342, 0.0055, 5, 32, Math.PI), creamMat, [0, -0.03, 0], { rot: [0, (i * Math.PI) / 3, 0], scale: [1, 0.92, 1], castShadow: false });
  put(hatCap, smallBall, goldMat, [0, 0.285, 0], { scale: [0.08, 0.05, 0.08], outline: 1 });
  put(hatCap, softBox(0.17, 0.12, 0.03, 0.03), creamMat, [0, 0.13, 0.302], { rot: [-0.42, 0, 0], outline: 1 });
  put(hatCap, leafPin, 0x5fb35f, [0, 0.135, 0.325], { rot: [-0.42, 0, 0.5], scale: 0.75, castShadow: false });
  hatGroup.add(hatCap);

  // Hat 4: Cozy Knit Beanie (Kupluk) with ribs and pom-pom
  const hatBeanie = new THREE.Group();
  hatBeanie.visible = false;
  put(hatBeanie, new THREE.SphereGeometry(0.335, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat, [0, -0.02, 0], O);
  put(hatBeanie, lathe([[0.31, -0.07], [0.36, -0.065], [0.372, -0.02], [0.362, 0.055], [0.32, 0.065]], 36), hatBandMat, [0, 0, 0], O);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    put(hatBeanie, ball, hatBandMat, [Math.cos(a) * 0.362, -0.003, Math.sin(a) * 0.362], { scale: [0.045, 0.125, 0.045], castShadow: false });
    if (i % 2 === 0) {
      put(hatBeanie, tube([0.25, 0.6, 1.0, 1.4].map((p) => [Math.cos(a) * Math.cos(p) * 0.337, Math.sin(p) * 0.337 - 0.02, Math.sin(a) * Math.cos(p) * 0.337]), 0.009, { segments: 8, sides: 5 }), hatBandMat, [0, 0, 0], { castShadow: false });
    }
  }
  put(hatBeanie, ball, 0xfff6e2, [0, 0.375, 0], { scale: 0.21, outline: 1 });
  for (let i = 0; i < 22; i++) {
    const y = 1 - ((i + 0.5) / 22) * 1.8;
    const r = Math.sqrt(1 - y * y);
    put(hatBeanie, smallBall, i % 3 ? 0xfff6e2 : 0xf3e2bd, [Math.cos(i * 2.4) * r * 0.09, 0.375 + y * 0.09, Math.sin(i * 2.4) * r * 0.09], { scale: 0.07, castShadow: false });
  }
  hatGroup.add(hatBeanie);

  const hatMeshes = { bucket: hatBucket, straw: hatStraw, cap: hatCap, beanie: hatBeanie };

  // --- ARMS & CUSTOMIZABLE BUG-CATCHING NET ---
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.275, 0.14, 0);
    shoulder.userData.dynamic = true;
    const arm = new THREE.Group();
    arm.rotation.z = side * 0.12;
    shoulder.add(arm);
    put(arm, lathe([[0.075, -0.17], [0.102, -0.165], [0.102, -0.135], [0.094, -0.125], [0.088, -0.02], [0.06, 0.055], [0.001, 0.075]], 18), shirtMat, [0, 0, 0], O);
    put(arm, lathe([[0.046, -0.35], [0.058, -0.27], [0.062, -0.14]], 14), skinMat, [0, 0, 0], O);
    // Mitten hand with thumb and a woven bracelet
    put(arm, ball, skinMat, [0, -0.375, 0.012], { scale: [0.115, 0.13, 0.125], outline: 1 });
    put(arm, ball, skinMat, [-side * 0.045, -0.36, 0.055], { scale: [0.05, 0.085, 0.055], rot: [-0.5, 0, side * 0.4], outline: 1 });
    put(arm, new THREE.TorusGeometry(0.054, 0.012, 6, 18), side < 0 ? goldMat : kerchiefMat, [0, -0.3, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
    torsoGroup.add(shoulder);
    return shoulder;
  }
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const netPivot = new THREE.Group();
  netPivot.userData.dynamic = true;
  netPivot.position.set(0.045, -0.37, 0.06);
  rightArm.add(netPivot);

  // Anchor tracking catch center regardless of which 3D net style is equipped
  const netTipAnchor = new THREE.Object3D();
  netTipAnchor.position.set(0, 0, 1.52);
  netPivot.add(netTipAnchor);

  // Real woven mesh for the bags: crisp threads with see-through holes
  function netBag(radius, depth, color, pos, scale = [1, 1, 1], segments = 32) {
    const map = createCanvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,.2)';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      for (const o of [-128, 0, 128]) {
        ctx.moveTo(o, 0); ctx.lineTo(o + 128, 128);
        ctx.moveTo(o + 128, 0); ctx.lineTo(o, 128);
      }
      ctx.stroke();
    });
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(22, 7);
    const geo = lathe([[0.02, -1], [0.3, -0.94], [0.58, -0.76], [0.8, -0.46], [0.94, -0.18], [1, 0]].map(([r, y]) => [r * radius, y * depth]), segments);
    const bag = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    bag.position.set(...pos);
    bag.scale.set(...scale);
    return bag;
  }
  const alongZ = [Math.PI / 2, 0, 0];

  // --- NET 1: BAMBU (segmented bamboo pole, twine grip, brass hoop) ---
  const netClassic = new THREE.Group();
  const bambooMat = createToonMaterial(0xd8ab5f);
  const bambooNodeMat = createToonMaterial(0x9c7038);
  for (let i = 0; i < 5; i++) {
    put(netClassic, lathe([[0.041, -0.142], [0.034, -0.12], [0.032, 0.12], [0.041, 0.142]], 14), i % 2 ? bambooMat : createToonMaterial(0xcb9c50), [0, 0, -0.06 + i * 0.284], { rot: alongZ, outline: 1 });
    put(netClassic, new THREE.TorusGeometry(0.041, 0.009, 7, 18), bambooNodeMat, [0, 0, 0.082 + i * 0.284], { castShadow: false });
  }
  for (let i = 0; i < 7; i++) put(netClassic, new THREE.TorusGeometry(0.041, 0.013, 7, 16), 0xf3e3bd, [0, 0, -0.09 + i * 0.024], { castShadow: false });
  put(netClassic, new THREE.TorusGeometry(0.34, 0.03, 12, 44), 0xf0c04e, [0, 0, 1.56], { rot: alongZ, outline: 1 });
  put(netClassic, new THREE.TorusGeometry(0.34, 0.036, 8, 12, 0.5), 0xf3e3bd, [0, 0, 1.56], { rot: [Math.PI / 2, 0, -Math.PI / 2 - 0.25], castShadow: false });
  netClassic.add(netBag(0.335, 0.68, 0xffffff, [0, 0, 1.56]));
  netPivot.add(netClassic);

  // --- NET 2: PINUS (cedar branch fork, oval emerald hoop, leaves & pinecone) ---
  const netForest = new THREE.Group();
  netForest.visible = false;
  const cedarMat = createToonMaterial(0x7b563c);
  put(netForest, taper([[0, 0, -0.2], [0.012, 0.01, 0.3], [-0.01, 0, 0.7], [0, 0, 1.03]], 0.046, 0.037, { segments: 16, sides: 12 }), cedarMat, [0, 0, 0], O);
  for (let i = 0; i < 4; i++) put(netForest, ball, 0x5d3e2a, [i % 2 ? 0.032 : -0.032, 0.012, 0.12 + i * 0.22], { scale: [0.035, 0.03, 0.06], castShadow: false });
  for (const s of [-1, 1]) {
    put(netForest, taper([[0, 0, 0.98], [s * 0.06, 0, 1.12], [s * 0.21, 0, 1.25]], 0.034, 0.024, { sides: 10 }), cedarMat, [0, 0, 0], O);
    for (const [dz, k, c] of [[0, 1, 0x4fae62], [-0.07, 0.75, 0x7ed27a]]) {
      put(netForest, leafPin, c, [s * 0.1, 0.075, 1.04 + dz], { rot: [-Math.PI / 2 + 0.35, 0, s > 0 ? 0.6 : Math.PI - 0.6], scale: 1.7 * k, outline: 1 });
    }
  }
  for (let i = 0; i < 12; i++) put(netForest, smallBall, i % 2 ? 0x9a6a42 : 0x80532f, [Math.cos(i * 2.4) * 0.028, -0.06 - i * 0.009, 1.0 + Math.sin(i * 2.4) * 0.028], { scale: [0.045, 0.035, 0.045], castShadow: false });
  put(netForest, new THREE.TorusGeometry(0.36, 0.034, 12, 44), 0x43a874, [0, 0, 1.58], { rot: alongZ, scale: [1.12, 1, 1], outline: 1 });
  netForest.add(netBag(0.352, 0.74, 0xc9ffdc, [0, 0, 1.58], [1.12, 1, 1]));
  netPivot.add(netForest);

  // --- NET 3: BINTANG (plum staff, golden ferrules, hexagonal hoop, spinning star charm) ---
  const netRoyal = new THREE.Group();
  netRoyal.visible = false;
  put(netRoyal, lathe([[0.038, -0.66], [0.034, 0], [0.032, 0.66]], 16), 0x6f5490, [0, 0, 0.49], { rot: alongZ, outline: 1 });
  put(netRoyal, ball, goldMat, [0, 0, -0.2], { scale: 0.12, outline: 1 });
  for (const z of [-0.12, 0.2, 0.7]) put(netRoyal, lathe([[0.036, -0.03], [0.05, -0.02], [0.05, 0.02], [0.036, 0.03]], 16), goldMat, [0, 0, z], { rot: alongZ, outline: 1 });
  put(netRoyal, lathe([[0.036, -0.08], [0.062, -0.05], [0.045, 0.02], [0.07, 0.08]], 16), goldMat, [0, 0, 1.13], { rot: alongZ, outline: 1 });
  put(netRoyal, new THREE.TorusGeometry(0.38, 0.034, 12, 6), goldMat, [0, 0, 1.56], { rot: [Math.PI / 2, 0, Math.PI / 6], outline: 1 });

  const royalStarCharm = new THREE.Group();
  royalStarCharm.userData.dynamic = true;
  royalStarCharm.position.set(0, 0.05, 1.96);
  const star = plate((s) => {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.062 : 0.14;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }, 0.05);
  put(royalStarCharm, star, 0xffe35c, [0, 0, 0], O);
  put(royalStarCharm, star, 0xfff8cf, [0, 0, 0], { scale: [0.55, 0.55, 1.2], castShadow: false });
  netRoyal.add(royalStarCharm);
  for (const s of [-1, 1]) put(netRoyal, new THREE.OctahedronGeometry(0.055, 0), 0xc79bff, [s * 0.34, 0.04, 1.56], O);
  netRoyal.add(netBag(0.36, 0.72, 0xeadcff, [0, 0, 1.56], [1, 1, 1], 24));
  netPivot.add(netRoyal);

  const netMeshes = { classic: netClassic, forest: netForest, royal: netRoyal };

  // Merge each rigid part, keeping the recolorable outfit materials
  for (const part of [leftLeg, rightLeg, torso, scarfBackTail, kerchief, backpack, headBase, glassesGroup,
    hatBucket, hatStraw, hatCap, hatBeanie, ...leftArm.children, rightArm.children[0], royalStarCharm, netClassic, netForest, netRoyal]) {
    const { visible } = part;
    part.visible = true;
    bakeStaticMeshes(part, null, { keepMaterials: true });
    part.visible = visible;
  }

  // Net Swing Crescent Swoosh VFX
  const swooshGeo = new THREE.RingGeometry(0.85, 1.55, 48, 1, -Math.PI * 0.42, Math.PI * 0.84);
  const swooshMat = new THREE.MeshBasicMaterial({
    color: 0xfffdf2,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const swooshMesh = new THREE.Mesh(swooshGeo, swooshMat);
  swooshMesh.rotation.x = -Math.PI / 2;
  swooshMesh.position.set(0, 0.72, 0.35);
  root.add(swooshMesh);

  scene.add(root);

  // --- FOOTSTEP DUST PUFF POOL (Messenger-style fluffy puffs when running!) ---
  const dustPuffs = [];
  const dustGeo = new THREE.SphereGeometry(0.14, 14, 10);
  const dustMatBase = new THREE.MeshBasicMaterial({
    color: 0xf7f2e4,
    transparent: true,
    opacity: 0.75,
  });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(dustGeo, dustMatBase.clone());
    m.visible = false;
    scene.add(m);
    dustPuffs.push({ mesh: m, life: 0, maxLife: 0.45, vel: new THREE.Vector3() });
  }
  let dustIdx = 0;

  function spawnDust(worldPos, normalDir) {
    const p = dustPuffs[dustIdx];
    dustIdx = (dustIdx + 1) % dustPuffs.length;
    p.life = p.maxLife;
    p.mesh.visible = true;
    p.mesh.position.copy(worldPos).addScaledVector(normalDir, 0.12);
    p.mesh.scale.setScalar(0.75);
    p.mesh.material.opacity = 0.72;
    p.vel.copy(normalDir).multiplyScalar(0.95);
    p.vel.x += (Math.random() - 0.5) * 0.5;
    p.vel.y += (Math.random() - 0.5) * 0.5;
    p.vel.z += (Math.random() - 0.5) * 0.5;
  }

  // --- CHARACTER SPHERICAL STATE ---
  // Start right in cozy Desa Rimba plaza near Pak Bimo!
  const startDir = latLonToDir(1.42, -0.22);
  const startFacing = new THREE.Vector3(0.4, 0, 0.9);
  startFacing.addScaledVector(startDir, -startFacing.dot(startDir)).normalize();

  const state = {
    dir: startDir.clone(),
    facing: startFacing.clone(),
    moveDir: startFacing.clone(),
    speed: 0,
    maxRunSpeed: 4.35,   // Cozy Messenger-style brisk jog (~1 house frontage per ~1.5s)
    maxSneakSpeed: 1.85, // Calm, precise tiptoe for sneaking near rare insects
    sneaking: false,
    swingTimer: 0,
    swingDuration: 0.36,
    swingHitChecked: false,
    celebrateTimer: 0,
    walkPhase: 0,
    stepAccumulator: 0,
    worldPos: new THREE.Vector3(),
    netTipWorldPos: new THREE.Vector3(),
  };

  // Initial placement
  const r0 = getWalkableRadius(state.dir);
  state.worldPos.copy(state.dir).multiplyScalar(r0);
  root.position.copy(state.worldPos);
  orientObjectOnSphere(root, state.dir, state.facing);

  const _moveTangent = new THREE.Vector3();
  const _nextDir = new THREE.Vector3();
  const _push = new THREE.Vector3();
  const _rotCross = new THREE.Vector3();
  const smoothLerpWeight = (x) => clamp(x * x * (3 - 2 * x), 0.18, 1);

  // Rotate a tangent unit vector toward target around planet normal `up` (immune to 180° antipodal lerp lock!)
  function rotateTangentToward(vec, target, up, rate, dt) {
    const dot = clamp(vec.dot(target), -1, 1);
    if (dot > 0.9998) {
      vec.copy(target);
      return;
    }
    _rotCross.crossVectors(vec, target);
    let angle = Math.atan2(up.dot(_rotCross), dot);
    if (dot < -0.995 && Math.abs(angle) < 0.05) {
      angle = Math.PI;
    }
    const step = angle * (1 - Math.exp(-rate * dt));
    vec.applyAxisAngle(up, step);
    vec.addScaledVector(up, -vec.dot(up)).normalize();
  }

  return {
    root,
    state,

    triggerSwing() {
      if (state.swingTimer > 0.08) return false;
      state.swingTimer = state.swingDuration;
      state.swingHitChecked = false;
      return true;
    },

    triggerCelebrate() {
      state.celebrateTimer = 1.15;
    },

    setCaughtCount(count) {
      jarGlow.visible = count > 0;
      if (count > 0) {
        const s = 0.8 + Math.min(count, 8) * 0.08;
        jarGlow.scale.setScalar(s);
      }
    },

    applyAppearance({
      outfit = 'rimba',
      hat = 'bucket',
      net = 'classic',
      glasses = false,
      scarf = true,
      backpack: showPack = true,
    } = {}) {
      const theme = OUTFIT_THEMES[outfit] || OUTFIT_THEMES.rimba;
      shirtMat.color.setHex(theme.shirt);
      vestMat.color.setHex(theme.vest);
      pocketMat.color.setHex(theme.pocket);
      kerchiefMat.color.setHex(theme.scarf);
      shortsMat.color.setHex(theme.shorts);
      bootMat.color.setHex(theme.boots);
      hatMat.color.setHex(theme.hat);
      hatBandMat.color.setHex(theme.hatBand);
      packBodyMat.color.setHex(theme.pack);
      packFlapMat.color.setHex(theme.packFlap);

      for (const key of Object.keys(hatMeshes)) {
        hatMeshes[key].visible = key === hat;
      }

      glassesGroup.visible = Boolean(glasses);
      kerchief.visible = Boolean(scarf);
      backpack.visible = Boolean(showPack);

      for (const key of Object.keys(netMeshes)) {
        netMeshes[key].visible = key === net;
      }
      const nStyle = NET_STYLES[net] || NET_STYLES.classic;
      swooshMat.color.setHex(nStyle.swoosh);
    },

    // Update spherical movement, collision, animation, dust & net swing
    // `inputDir`: { x, y } in [-1, 1] where y>0 is forward (camera forward) and x>0 is right
    // `camForward`, `camRight`: unit tangent vectors on sphere at player's position
    update(dt, elapsed, { inputX, inputY, sneak, camForward, camRight, obstacles, onStep }) {
      state.sneaking = sneak;

      // Compute desired movement tangent vector on the sphere
      _moveTangent.set(0, 0, 0);
      _moveTangent.addScaledVector(camForward, inputY);
      _moveTangent.addScaledVector(camRight, inputX);
      // Re-project strictly tangent to current normal
      _moveTangent.addScaledVector(state.dir, -_moveTangent.dot(state.dir));

      const inputMag = clamp(_moveTangent.length(), 0, 1);
      const targetSpeed = inputMag > 0.04
        ? (sneak ? state.maxSneakSpeed : state.maxRunSpeed) * inputMag
        : 0;

      // Slight slowdown during mid-swing so net feels weighty & natural
      const swingSlow = state.swingTimer > 0 ? 0.62 : 1.0;
      const desiredSpeed = targetSpeed * swingSlow;

      // Frame-rate independent exponential smoothing (~250ms cozy ramp-up, clean stop)
      const accelRate = desiredSpeed > state.speed ? 5.4 : 8.2;
      const speedAlpha = 1 - Math.exp(-accelRate * dt);
      state.speed += (desiredSpeed - state.speed) * speedAlpha;
      if (state.speed < 0.015 && desiredSpeed === 0) state.speed = 0;

      if (inputMag > 0.04) {
        _moveTangent.normalize();
        const headingDot = state.moveDir.dot(_moveTangent);

        // If player reverses direction (e.g. UP -> DOWN), brake residual momentum & switch heading immediately!
        if (headingDot < -0.35) {
          state.moveDir.copy(_moveTangent);
          state.speed *= Math.exp(-16 * dt);
        } else {
          rotateTangentToward(state.moveDir, _moveTangent, state.dir, 14.0, dt);
        }

        // Smooth, grounded 360° character turn around surface normal (never stalls at 180°!)
        rotateTangentToward(state.facing, _moveTangent, state.dir, 13.5, dt);
      } else {
        state.moveDir.addScaledVector(state.dir, -state.moveDir.dot(state.dir)).normalize();
      }

      // Advance smoothly along the sphere surface
      if (state.speed > 0.015) {
        const currentR = getWalkableRadius(state.dir);
        const angularStep = (state.speed * dt) / currentR;

        _nextDir.copy(state.dir).addScaledVector(state.moveDir, angularStep).normalize();

        // Prevent walking into deep pond/stream water (smoothly slide along shore!)
        const nextBiome = getBiomeInfo(_nextDir);
        if (nextBiome.isWater) {
          _nextDir.copy(state.dir);
        }

        // Smooth sliding collision against planet obstacles (houses, trees, rocks, windmill, NPCs)
        const playerColRad = 0.44;
        for (let i = 0; i < obstacles.length; i++) {
          const ob = obstacles[i];
          const minDist = ob.radius + playerColRad;
          const minAngle = minDist / PLANET_RADIUS;
          const ang = sphericalAngle(_nextDir, ob.dir);
          if (ang < minAngle && ang > 1e-5) {
            _push.copy(_nextDir).sub(ob.dir);
            _push.addScaledVector(ob.dir, -_push.dot(ob.dir));
            if (_push.lengthSq() > 1e-8) {
              _push.normalize();
              _nextDir.copy(ob.dir).addScaledVector(_push, minAngle).normalize();
            }
          }
        }

        // Parallel transport facing & moveDir to stay strictly tangent to new surface normal
        state.dir.copy(_nextDir);
        state.facing.addScaledVector(state.dir, -state.facing.dot(state.dir)).normalize();
        state.moveDir.addScaledVector(state.dir, -state.moveDir.dot(state.dir)).normalize();
      }

      // Apply world position & orientation on sphere
      const groundR = getWalkableRadius(state.dir);
      let hopY = 0;
      if (state.celebrateTimer > 0) {
        state.celebrateTimer = Math.max(0, state.celebrateTimer - dt);
        const t = 1 - state.celebrateTimer / 1.15;
        hopY = Math.abs(Math.sin(t * Math.PI * 2)) * 0.55 * (1 - t * 0.4);
      }

      state.worldPos.copy(state.dir).multiplyScalar(groundR + hopY);
      root.position.copy(state.worldPos);
      orientObjectOnSphere(root, state.dir, state.facing);

      // --- PROCEDURAL CHARACTER ANIMATION (blended cleanly with velocity) ---
      const speedRatio = clamp(state.speed / state.maxRunSpeed, 0, 1);
      const isMoving = state.speed > 0.14;

      if (isMoving) {
        const freq = sneak ? 6.0 : 9.4;
        state.walkPhase += dt * freq * (0.4 + speedRatio * 0.72);
        state.stepAccumulator += dt * (sneak ? 1.5 : 2.8) * (0.45 + speedRatio * 0.6);
        if (state.stepAccumulator >= 1) {
          state.stepAccumulator = 0;
          if (onStep) onStep(sneak);
          if (!sneak && speedRatio > 0.55) {
            spawnDust(state.worldPos, state.dir);
          }
        }
      } else {
        state.walkPhase += dt * 2.0;
      }

      const strideAmp = sneak ? 0.36 : 0.68 * smoothLerpWeight(speedRatio);
      const stride = isMoving ? Math.sin(state.walkPhase) * strideAmp : 0;
      const bounce = isMoving
        ? Math.abs(Math.sin(state.walkPhase)) * (sneak ? 0.035 : 0.11 * speedRatio)
        : Math.sin(elapsed * 2.4) * 0.022;

      // Crouch & lean forward when running or sneaking
      const crouchY = sneak ? -0.14 : 0;
      rig.position.y = bounce + crouchY;
      torsoGroup.rotation.x = THREE.MathUtils.lerp(
        torsoGroup.rotation.x,
        sneak ? 0.32 : (isMoving ? 0.16 * speedRatio : 0),
        clamp(dt * 10, 0, 1)
      );

      // Leg swing
      leftLeg.rotation.x = stride;
      rightLeg.rotation.x = -stride;

      // Head lively glance + hat bob + scarf tail flutter in the breeze
      headGroup.rotation.y = Math.sin(elapsed * 1.35) * (isMoving ? 0.06 : 0.16);
      hatGroup.rotation.z = isMoving ? Math.cos(state.walkPhase) * 0.06 : 0;
      scarfBackTail.rotation.x = 0.15 + speedRatio * 0.55 + Math.sin(elapsed * (isMoving ? 10 : 3.2)) * (0.08 + speedRatio * 0.14);

      // Stealth ring visibility pulse
      const targetRingOp = sneak ? 0.58 + Math.sin(elapsed * 5) * 0.15 : 0;
      stealthRing.material.opacity = THREE.MathUtils.lerp(stealthRing.material.opacity, targetRingOp, dt * 10);
      stealthRing.rotation.z = elapsed * 0.6;

      // Left arm animation
      if (state.celebrateTimer > 0) {
        leftArm.rotation.x = -2.65;
        leftArm.rotation.z = -0.35;
      } else {
        leftArm.rotation.x = -stride * 0.75;
        leftArm.rotation.z = sneak ? -0.25 : -0.1;
      }

      // Right arm + Bug Net Swing Animation!
      let isActiveHitFrame = false;
      if (state.swingTimer > 0) {
        state.swingTimer = Math.max(0, state.swingTimer - dt);
        const p = 1 - state.swingTimer / state.swingDuration; // 0 -> 1
        if (p < 0.22) {
          // Snappy anticipation raise
          const k = p / 0.22;
          rightArm.rotation.x = THREE.MathUtils.lerp(-0.4, -2.15, k);
          rightArm.rotation.z = 0.25 * k;
          swooshMat.opacity = 0;
        } else if (p < 0.62) {
          // Fast forward downward slash!
          const k = (p - 0.22) / 0.40;
          const ease = 1 - Math.pow(1 - k, 3);
          rightArm.rotation.x = THREE.MathUtils.lerp(-2.15, 0.35, ease);
          rightArm.rotation.z = THREE.MathUtils.lerp(0.25, -0.2, ease);
          swooshMat.opacity = Math.sin(k * Math.PI) * 0.72;
          swooshMesh.rotation.z = THREE.MathUtils.lerp(0.9, -0.9, ease);
          if (k > 0.2 && !state.swingHitChecked) {
            isActiveHitFrame = true;
            state.swingHitChecked = true;
          }
        } else {
          // Smooth follow-through return
          const k = (p - 0.62) / 0.38;
          rightArm.rotation.x = THREE.MathUtils.lerp(0.35, -0.35, k);
          rightArm.rotation.z = THREE.MathUtils.lerp(-0.2, 0.1, k);
          swooshMat.opacity = 0;
        }
        netPivot.rotation.x = 0.18;
      } else if (state.celebrateTimer > 0) {
        rightArm.rotation.x = -2.6;
        rightArm.rotation.z = 0.32;
        netPivot.rotation.x = -0.35;
        swooshMat.opacity = 0;
      } else {
        // Cozy carrying pose (poised forward when sneaking, relaxed swing when running!)
        const carryBaseX = sneak ? -0.95 : -0.45;
        rightArm.rotation.x = carryBaseX + stride * (sneak ? 0.15 : 0.48);
        rightArm.rotation.z = sneak ? 0.12 : 0.18;
        netPivot.rotation.x = sneak ? 0.32 : -0.15;
        swooshMat.opacity = 0;
      }

      // Spin the golden star charm smoothly on Bintang net
      if (netRoyal.visible) {
        royalStarCharm.rotation.y = elapsed * 2.6;
        royalStarCharm.rotation.z = Math.sin(elapsed * 3.2) * 0.25;
      }

      // Compute world position of the net hoop catch zone
      netTipAnchor.getWorldPosition(state.netTipWorldPos);

      // Update dust puffs
      for (let i = 0; i < dustPuffs.length; i++) {
        const p = dustPuffs[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        const t = 1 - p.life / p.maxLife;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(0.75 + t * 1.15);
        p.mesh.material.opacity = (1 - t) * 0.65;
      }

      return { isActiveHitFrame };
    },
  };
}
