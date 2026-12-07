import * as THREE from 'three';
import {
  makeStylizedMesh,
  createToonMaterial,
  orientObjectOnSphere,
  sphericalAngle,
  clamp,
  latLonToDir,
} from './utils.js?v=3';
import {
  PLANET_RADIUS,
  getWalkableRadius,
  getBiomeInfo,
} from './planet.js?v=3';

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
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({
      color: 0x1e2b24,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  shadowBlob.rotation.x = -Math.PI / 2;
  shadowBlob.position.y = 0.03;
  root.add(shadowBlob);

  // Subtle stealth ring shown while sneaking (Mengendap)
  const stealthRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.68, 24),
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
  const skinMat = createToonMaterial(0xf5c9a3);
  const sockMat = createToonMaterial(0xf8f1df);
  const bootMat = createToonMaterial(0x874c34);

  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.145, 0.56, 0);

    const shortCuff = makeStylizedMesh(new THREE.CylinderGeometry(0.115, 0.125, 0.22, 8), shortsMat, { outline: 0.065 });
    shortCuff.position.y = -0.10;
    hip.add(shortCuff);

    const shin = makeStylizedMesh(new THREE.CylinderGeometry(0.082, 0.082, 0.22, 8), skinMat, { outline: 0.065 });
    shin.position.y = -0.28;
    hip.add(shin);

    const sock = makeStylizedMesh(new THREE.CylinderGeometry(0.088, 0.086, 0.11, 8), sockMat, { castShadow: false });
    sock.position.y = -0.39;
    hip.add(sock);

    const boot = makeStylizedMesh(new THREE.BoxGeometry(0.19, 0.15, 0.29), bootMat, { outline: 0.065 });
    boot.position.set(0, -0.49, 0.045);
    hip.add(boot);

    return hip;
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  rig.add(leftLeg, rightLeg);

  // --- TORSO (Customizable Shirt + Explorer Vest + Pockets + Optional Scarf) ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.86;
  rig.add(torsoGroup);

  const shirtMat = createToonMaterial(0x4ca69a);
  const vestMat = createToonMaterial(0xebd8b0);
  const pocketMat = createToonMaterial(0xd4be8e);
  const kerchiefMat = createToonMaterial(0xdf7356);

  const shirt = makeStylizedMesh(new THREE.CapsuleGeometry(0.24, 0.30, 5, 10), shirtMat, { outline: 0.055 });
  torsoGroup.add(shirt);

  const vest = makeStylizedMesh(new THREE.CylinderGeometry(0.255, 0.275, 0.42, 10), vestMat, { outline: 0.055 });
  vest.position.y = -0.02;
  torsoGroup.add(vest);

  for (const sx of [-0.12, 0.12]) {
    const pkt = makeStylizedMesh(new THREE.BoxGeometry(0.11, 0.12, 0.06), pocketMat, { castShadow: false });
    pkt.position.set(sx, -0.06, 0.24);
    torsoGroup.add(pkt);
  }
  // Cozy visible explorer scarf (Syal Leher): chunky neck wrap + front drape + fluttering back tail!
  const kerchief = new THREE.Group();
  kerchief.position.y = 0.24;

  const scarfWrap = makeStylizedMesh(new THREE.TorusGeometry(0.255, 0.078, 8, 16), kerchiefMat, { outline: 0.05 });
  scarfWrap.rotation.x = Math.PI / 2;
  kerchief.add(scarfWrap);

  // Front scarf knot & bib drape visible clearly from front 3/4 view
  const scarfKnot = makeStylizedMesh(new THREE.SphereGeometry(0.088, 8, 8), kerchiefMat, { outline: 0.055 });
  scarfKnot.position.set(0.06, -0.02, 0.27);
  kerchief.add(scarfKnot);

  const scarfFrontTail = makeStylizedMesh(new THREE.BoxGeometry(0.14, 0.28, 0.055), kerchiefMat, { outline: 0.05 });
  scarfFrontTail.position.set(0.08, -0.17, 0.285);
  scarfFrontTail.rotation.set(-0.1, 0.12, -0.14);
  kerchief.add(scarfFrontTail);

  // Cute fluttering tail at the back so the scarf looks lively when running too!
  const scarfBackTail = new THREE.Group();
  scarfBackTail.position.set(-0.08, -0.02, -0.25);
  const backCloth = makeStylizedMesh(new THREE.BoxGeometry(0.13, 0.26, 0.05), kerchiefMat, { outline: 0.05 });
  backCloth.position.set(0, -0.12, -0.04);
  backCloth.rotation.x = 0.28;
  scarfBackTail.add(backCloth);
  kerchief.add(scarfBackTail);

  torsoGroup.add(kerchief);

  // --- BACKPACK + ROLLED MAP + GLOWING SPECIMEN JAR ---
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.02, -0.29);
  torsoGroup.add(backpack);

  const packBodyMat = createToonMaterial(0x8f6b4b);
  const packFlapMat = createToonMaterial(0xa87f5a);
  const packBody = makeStylizedMesh(new THREE.BoxGeometry(0.40, 0.44, 0.24), packBodyMat, { outline: 0.055 });
  backpack.add(packBody);

  const packFlap = makeStylizedMesh(new THREE.BoxGeometry(0.42, 0.15, 0.26), packFlapMat, { outline: 0.055 });
  packFlap.position.set(0, 0.17, 0.01);
  backpack.add(packFlap);

  const mapRoll = makeStylizedMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.44, 8), 0xf6ebd4, { outline: 0.06 });
  mapRoll.rotation.z = Math.PI / 2;
  mapRoll.position.set(0, -0.25, 0);
  backpack.add(mapRoll);

  const jarGroup = new THREE.Group();
  jarGroup.position.set(0.24, -0.06, 0.02);
  const jarGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.21, 8),
    new THREE.MeshBasicMaterial({ color: 0xbff7ef, transparent: true, opacity: 0.65 })
  );
  const jarLid = makeStylizedMesh(new THREE.CylinderGeometry(0.092, 0.092, 0.05, 8), 0xd49654, { castShadow: false });
  jarLid.position.y = 0.11;
  const jarGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe670 })
  );
  jarGlow.visible = false;
  jarGroup.add(jarGlass, jarLid, jarGlow);
  backpack.add(jarGroup);

  // --- HEAD, OPTIONAL ROUND GLASSES & 4 SWAPPABLE 3D HATS ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.50, 0);
  torsoGroup.add(headGroup);

  const head = makeStylizedMesh(new THREE.SphereGeometry(0.305, 14, 12), skinMat, { outline: 0.055 });
  headGroup.add(head);

  const hairMat = createToonMaterial(0x4a3529);
  const hairBack = makeStylizedMesh(new THREE.SphereGeometry(0.31, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat, { castShadow: false });
  hairBack.rotation.x = -0.35;
  hairBack.position.set(0, 0.04, -0.04);
  headGroup.add(hairBack);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241d29 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf29688, transparent: true, opacity: 0.75 });
  for (const sx of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), eyeMat);
    eye.position.set(sx, 0.01, 0.275);
    headGroup.add(eye);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), shineMat);
    shine.position.set(sx + 0.014, 0.025, 0.308);
    headGroup.add(shine);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), cheekMat);
    cheek.scale.set(1.2, 0.65, 0.45);
    cheek.position.set(sx * 1.65, -0.06, 0.24);
    headGroup.add(cheek);
  }

  // Optional Round Explorer Glasses accessory
  const glassesGroup = new THREE.Group();
  glassesGroup.visible = false;
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x3d2e26 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.32 });
  for (const sx of [-0.11, 0.11]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 6, 14), frameMat);
    rim.position.set(sx, 0.015, 0.305);
    glassesGroup.add(rim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.066, 12), lensMat);
    lens.position.set(sx, 0.015, 0.302);
    glassesGroup.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.018), frameMat);
  bridge.position.set(0, 0.02, 0.308);
  glassesGroup.add(bridge);
  headGroup.add(glassesGroup);

  // Hat container holding 4 handcrafted swappable 3D hats!
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.21, -0.01);
  hatGroup.rotation.x = -0.08;
  headGroup.add(hatGroup);

  const hatMat = createToonMaterial(0x6c9665);
  const hatBandMat = createToonMaterial(0xd96b52);

  // Hat 1: Bucket Hat (Topi Rimba)
  const hatBucket = new THREE.Group();
  const hatBrim = makeStylizedMesh(new THREE.CylinderGeometry(0.34, 0.50, 0.13, 14), hatMat, { outline: 0.05 });
  hatBrim.position.y = -0.02;
  const hatCrown = makeStylizedMesh(new THREE.CylinderGeometry(0.27, 0.34, 0.25, 14), hatMat, { outline: 0.05 });
  hatCrown.position.y = 0.13;
  const hatBand = makeStylizedMesh(new THREE.CylinderGeometry(0.348, 0.352, 0.065, 14), hatBandMat, { castShadow: false });
  hatBand.position.y = 0.055;
  const leafPin = makeStylizedMesh(new THREE.BoxGeometry(0.11, 0.07, 0.03), 0xffd166, { castShadow: false });
  leafPin.position.set(0.29, 0.09, 0.16);
  leafPin.rotation.set(0, 0.55, 0.35);
  hatBucket.add(hatBrim, hatCrown, hatBand, leafPin);
  hatGroup.add(hatBucket);

  // Hat 2: Wide Sun Straw Hat (Topi Jerami)
  const hatStraw = new THREE.Group();
  hatStraw.visible = false;
  const strawMat = createToonMaterial(0xedd085);
  const sBrim = makeStylizedMesh(new THREE.CylinderGeometry(0.60, 0.63, 0.06, 16), strawMat, { outline: 0.045 });
  sBrim.position.y = 0.0;
  const sCrown = makeStylizedMesh(new THREE.CylinderGeometry(0.26, 0.33, 0.24, 14), strawMat, { outline: 0.05 });
  sCrown.position.y = 0.13;
  const sRibbon = makeStylizedMesh(new THREE.CylinderGeometry(0.335, 0.34, 0.06, 14), hatBandMat, { castShadow: false });
  sRibbon.position.y = 0.05;
  hatStraw.add(sBrim, sCrown, sRibbon);
  hatGroup.add(hatStraw);

  // Hat 3: Sporty Explorer Cap (Topi Petualang)
  const hatCap = new THREE.Group();
  hatCap.visible = false;
  const cDome = makeStylizedMesh(
    new THREE.SphereGeometry(0.335, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatMat,
    { outline: 0.05 }
  );
  cDome.position.y = -0.02;
  const cVisor = makeStylizedMesh(new THREE.BoxGeometry(0.42, 0.055, 0.28), hatBandMat, { outline: 0.05 });
  cVisor.position.set(0, 0.01, 0.30);
  cVisor.rotation.x = 0.1;
  const cButton = makeStylizedMesh(new THREE.SphereGeometry(0.045, 7, 7), 0xffd166, { castShadow: false });
  cButton.position.y = 0.32;
  hatCap.add(cDome, cVisor, cButton);
  hatGroup.add(hatCap);

  // Hat 4: Cozy Knit Beanie (Kupluk)
  const hatBeanie = new THREE.Group();
  hatBeanie.visible = false;
  const bDome = makeStylizedMesh(
    new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hatMat,
    { outline: 0.05 }
  );
  bDome.position.y = 0.0;
  const bCuff = makeStylizedMesh(new THREE.TorusGeometry(0.305, 0.072, 8, 16), hatBandMat, { outline: 0.045 });
  bCuff.rotation.x = Math.PI / 2;
  bCuff.position.y = 0.02;
  const bPom = makeStylizedMesh(new THREE.SphereGeometry(0.11, 9, 8), 0xfff4de, { outline: 0.055 });
  bPom.position.y = 0.36;
  hatBeanie.add(bDome, bCuff, bPom);
  hatGroup.add(hatBeanie);

  const hatMeshes = {
    bucket: hatBucket,
    straw: hatStraw,
    cap: hatCap,
    beanie: hatBeanie,
  };

  // --- ARMS & CUSTOMIZABLE BUG-CATCHING NET ---
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.13, 0);

    const sleeve = makeStylizedMesh(new THREE.CylinderGeometry(0.085, 0.095, 0.16, 8), shirtMat, { outline: 0.065 });
    sleeve.position.y = -0.08;
    shoulder.add(sleeve);

    const forearm = makeStylizedMesh(new THREE.CapsuleGeometry(0.068, 0.20, 4, 8), skinMat, { outline: 0.065 });
    forearm.position.y = -0.26;
    shoulder.add(forearm);

    return shoulder;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm, rightArm);

  const netPivot = new THREE.Group();
  netPivot.position.set(0, -0.35, 0.06);
  rightArm.add(netPivot);

  // Anchor tracking catch center regardless of which 3D net style is equipped
  const netTipAnchor = new THREE.Object3D();
  netTipAnchor.position.set(0, 0, 1.52);
  netPivot.add(netTipAnchor);

  // --- NET 1: BAMBU (Segmented bamboo pole + joint rings + twine wrap + classic round brass hoop) ---
  const netClassic = new THREE.Group();
  const bambooMat = createToonMaterial(0xc49556);
  const bambooNodeMat = createToonMaterial(0x8c6334);
  const classicHandle = makeStylizedMesh(new THREE.CylinderGeometry(0.032, 0.038, 1.38, 7), bambooMat, { outline: 0.06 });
  classicHandle.rotation.x = Math.PI / 2;
  classicHandle.position.z = 0.52;
  netClassic.add(classicHandle);

  // Bamboo segmented node rings along shaft
  for (const nz of [0.18, 0.52, 0.86, 1.12]) {
    const node = makeStylizedMesh(new THREE.TorusGeometry(0.041, 0.014, 6, 10), bambooNodeMat, { castShadow: false });
    node.position.z = nz;
    netClassic.add(node);
  }
  const classicHoop = makeStylizedMesh(new THREE.TorusGeometry(0.34, 0.035, 7, 16), 0xe6b655, { outline: 0.05 });
  classicHoop.rotation.x = Math.PI / 2;
  classicHoop.position.set(0, 0, 1.52);
  netClassic.add(classicHoop);

  const classicBag = new THREE.Mesh(
    new THREE.ConeGeometry(0.33, 0.68, 12, 1, true),
    new THREE.MeshToonMaterial({ color: 0xf7fbff, transparent: true, opacity: 0.74, side: THREE.DoubleSide })
  );
  classicBag.rotation.x = Math.PI;
  classicBag.position.set(0, -0.34, 1.52);
  netClassic.add(classicBag);
  netPivot.add(netClassic);

  // --- NET 2: PINUS (Rustic cedar branch fork + wide oval emerald hoop + 2 sprouting leaves & pinecone!) ---
  const netForest = new THREE.Group();
  netForest.visible = false;
  const cedarMat = createToonMaterial(0x6b4b35);
  const forestHandle = makeStylizedMesh(new THREE.CylinderGeometry(0.036, 0.044, 1.24, 7), cedarMat, { outline: 0.06 });
  forestHandle.rotation.x = Math.PI / 2;
  forestHandle.position.z = 0.45;
  netForest.add(forestHandle);

  // Forked wooden Y-prongs joining the wider oval hoop
  for (const sx of [-1, 1]) {
    const prong = makeStylizedMesh(new THREE.CylinderGeometry(0.024, 0.032, 0.34, 6), cedarMat, { outline: 0.06 });
    prong.rotation.x = Math.PI / 2;
    prong.rotation.z = sx * -0.45;
    prong.position.set(sx * 0.09, 0, 1.13);
    netForest.add(prong);

    // Cute fresh green pine/forest leaves sprouting right at the branch joint!
    const leaf = makeStylizedMesh(new THREE.ConeGeometry(0.085, 0.25, 4), sx < 0 ? 0x52a866 : 0x6ac474, { outline: 0.06, castShadow: false });
    leaf.position.set(sx * 0.14, 0.09, 1.05);
    leaf.rotation.set(0.35, 0, sx * -0.85);
    netForest.add(leaf);
  }

  // Wider oval pine-emerald hoop
  const forestHoop = makeStylizedMesh(new THREE.TorusGeometry(0.36, 0.038, 7, 16), 0x4ca87a, { outline: 0.05 });
  forestHoop.rotation.x = Math.PI / 2;
  forestHoop.scale.set(1.18, 1.05, 1);
  forestHoop.position.set(0, 0, 1.56);
  netForest.add(forestHoop);

  const forestBag = new THREE.Mesh(
    new THREE.ConeGeometry(0.35, 0.74, 12, 1, true),
    new THREE.MeshToonMaterial({ color: 0xdfffe9, transparent: true, opacity: 0.76, side: THREE.DoubleSide })
  );
  forestBag.rotation.x = Math.PI;
  forestBag.scale.set(1.16, 1, 1.04);
  forestBag.position.set(0, -0.37, 1.56);
  netForest.add(forestBag);
  netPivot.add(netForest);

  // --- NET 3: BINTANG (Plum staff + golden ferrule + hexagonal crown hoop + spinning star charm!) ---
  const netRoyal = new THREE.Group();
  netRoyal.visible = false;
  const royalStaffMat = createToonMaterial(0x5e4a73);
  const goldMat = createToonMaterial(0xffd166);
  const royalHandle = makeStylizedMesh(new THREE.CylinderGeometry(0.032, 0.038, 1.32, 8), royalStaffMat, { outline: 0.06 });
  royalHandle.rotation.x = Math.PI / 2;
  royalHandle.position.z = 0.49;
  netRoyal.add(royalHandle);

  // Decorative golden grip pommel & neck ferrule
  const pommel = makeStylizedMesh(new THREE.OctahedronGeometry(0.065, 0), goldMat, { outline: 0.06, castShadow: false });
  pommel.position.z = -0.18;
  const ferrule = makeStylizedMesh(new THREE.CylinderGeometry(0.052, 0.042, 0.14, 6), goldMat, { outline: 0.06, castShadow: false });
  ferrule.rotation.x = Math.PI / 2;
  ferrule.position.z = 1.13;
  netRoyal.add(pommel, ferrule);

  // Crisp 6-sided hexagonal golden hoop
  const royalHoop = makeStylizedMesh(new THREE.TorusGeometry(0.38, 0.038, 7, 6), goldMat, { outline: 0.05 });
  royalHoop.rotation.x = Math.PI / 2;
  royalHoop.rotation.z = Math.PI / 6;
  royalHoop.position.set(0, 0, 1.54);
  netRoyal.add(royalHoop);

  // Gleaming 3D Star Charm perched at the front tip + side sparkle gems!
  const royalStarCharm = new THREE.Group();
  royalStarCharm.position.set(0, 0.03, 1.97);
  const starA = makeStylizedMesh(new THREE.OctahedronGeometry(0.105, 0), 0xffe670, { outline: 0.06, castShadow: false });
  const starB = makeStylizedMesh(new THREE.OctahedronGeometry(0.085, 0), 0xfff5b8, { castShadow: false });
  starB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
  royalStarCharm.add(starA, starB);
  netRoyal.add(royalStarCharm);

  for (const sx of [-0.36, 0.36]) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.048, 0),
      new THREE.MeshBasicMaterial({ color: 0xd8b4ff })
    );
    gem.position.set(sx, 0.02, 1.54);
    netRoyal.add(gem);
  }

  const royalBag = new THREE.Mesh(
    new THREE.ConeGeometry(0.35, 0.72, 6, 1, true),
    new THREE.MeshToonMaterial({ color: 0xf4e8ff, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  royalBag.rotation.x = Math.PI;
  royalBag.position.set(0, -0.36, 1.54);
  netRoyal.add(royalBag);
  netPivot.add(netRoyal);

  const netMeshes = {
    classic: netClassic,
    forest: netForest,
    royal: netRoyal,
  };

  // Net Swing Crescent Swoosh VFX
  const swooshGeo = new THREE.RingGeometry(0.85, 1.55, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);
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
  const dustGeo = new THREE.IcosahedronGeometry(0.14, 1);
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
