import * as THREE from 'three';
import {
  latLonToDir,
  sphericalAngle,
  orientObjectOnSphere,
  makeStylizedMesh,
  createToonMaterial,
  clamp,
} from './utils.js?v=3';
import {
  PLANET_RADIUS,
  getWalkableRadius,
} from './planet.js?v=3';
import { placeOnPlanet } from './props.js?v=3';
import { INSECT_SPECIES } from './insects.js?v=3';

const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261f2b });
const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf29688, transparent: true, opacity: 0.65 });

function addEyesAndCheeks(headGroup, y = 0.02, z = 0.27, scale = 1) {
  for (const sx of [-0.105, 0.105]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038 * scale, 8, 8), eyeMat);
    eye.position.set(sx * scale, y, z * scale);
    headGroup.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.04 * scale, 6, 6), cheekMat);
    cheek.scale.set(1.2, 0.65, 0.4);
    cheek.position.set(sx * 1.55 * scale, y - 0.06 * scale, (z - 0.03) * scale);
    headGroup.add(cheek);
  }
}

function makeDiamondIndicator(color = 0xffd166, y = 2.38) {
  const ind = makeStylizedMesh(new THREE.OctahedronGeometry(0.14, 0), color, {
    outline: 0.07,
    castShadow: false,
  });
  ind.position.y = y;
  return ind;
}

// 1. Pak Bimo — Village Entomologist at Alun-Alun
function buildPakBimo() {
  const g = new THREE.Group();
  const legMat = createToonMaterial(0x555c6e);
  for (const sx of [-0.14, 0.14]) {
    const leg = makeStylizedMesh(new THREE.CapsuleGeometry(0.11, 0.32, 4, 8), legMat, { outline: 0.06 });
    leg.position.set(sx, 0.28, 0);
    g.add(leg);
  }
  const torso = makeStylizedMesh(new THREE.CapsuleGeometry(0.27, 0.36, 5, 10), 0xd89c4a, { outline: 0.055 });
  torso.position.y = 0.82;
  g.add(torso);

  const headG = new THREE.Group();
  headG.position.y = 1.42;
  const head = makeStylizedMesh(new THREE.SphereGeometry(0.31, 12, 10), 0xf3c7a2, { outline: 0.055 });
  headG.add(head);
  addEyesAndCheeks(headG, 0.02, 0.285);
  const stache = makeStylizedMesh(new THREE.BoxGeometry(0.26, 0.075, 0.1), 0xeee8df, { castShadow: false });
  stache.position.set(0, -0.09, 0.27);
  headG.add(stache);
  g.add(headG);

  const brim = makeStylizedMesh(new THREE.CylinderGeometry(0.55, 0.57, 0.06, 12), 0xe9cf8a, { outline: 0.05 });
  brim.position.y = 1.66;
  const crown = makeStylizedMesh(new THREE.CylinderGeometry(0.29, 0.34, 0.24, 12), 0xe9cf8a, { outline: 0.05 });
  crown.position.y = 1.80;
  const band = makeStylizedMesh(new THREE.CylinderGeometry(0.345, 0.345, 0.065, 12), 0x4b8f74, { castShadow: false });
  band.position.y = 1.71;
  g.add(brim, crown, band);

  const rightArm = new THREE.Group();
  rightArm.position.set(-0.34, 0.98, 0);
  const armMesh = makeStylizedMesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), 0xd89c4a, { outline: 0.06 });
  armMesh.position.y = -0.15;
  rightArm.add(armMesh);
  g.add(rightArm);

  const leftArm = makeStylizedMesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), 0xd89c4a, { outline: 0.06 });
  leftArm.position.set(0.34, 0.85, 0.12);
  leftArm.rotation.x = -0.7;
  g.add(leftArm);

  const board = makeStylizedMesh(new THREE.BoxGeometry(0.28, 0.36, 0.05), 0x9b6b43, { outline: 0.05 });
  board.position.set(0.34, 0.84, 0.35);
  board.rotation.x = -0.4;
  g.add(board);

  const indicator = makeDiamondIndicator(0xffd166, 2.42);
  g.add(indicator);

  return { group: g, rightArm, headG, indicator };
}

// 2. Nenek Sari — Sweet Grandma sitting comfortably on a park bench in Taman Kenanga!
function buildNenekSari() {
  const g = new THREE.Group();
  const skirtMat = createToonMaterial(0x7c5d87); // soft batik/plum skirt
  const kebayaMat = createToonMaterial(0xd99ec4); // pastel rose-lavender kebaya
  const shawlMat = createToonMaterial(0xf7ead6);  // warm cream shawl
  const skinMat = createToonMaterial(0xedc09a);
  const hairMat = createToonMaterial(0xe3e0e8);   // silver-white hair + konde!

  // Seated lap & bent legs resting nicely forward off the bench seat
  const lap = makeStylizedMesh(new THREE.BoxGeometry(0.52, 0.24, 0.48), skirtMat, { outline: 0.05 });
  lap.position.set(0, 0.56, 0.14);
  g.add(lap);

  for (const sx of [-0.14, 0.14]) {
    const calf = makeStylizedMesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 8), skirtMat, { outline: 0.06 });
    calf.position.set(sx, 0.32, 0.35);
    g.add(calf);
    const slipper = makeStylizedMesh(new THREE.BoxGeometry(0.16, 0.1, 0.24), 0x6e473b, { outline: 0.06 });
    slipper.position.set(sx, 0.08, 0.40);
    g.add(slipper);
  }

  // Torso (kebaya + cozy draped shawl)
  const torso = makeStylizedMesh(new THREE.CapsuleGeometry(0.25, 0.30, 5, 10), kebayaMat, { outline: 0.055 });
  torso.position.set(0, 0.94, -0.02);
  g.add(torso);

  const shawl = makeStylizedMesh(new THREE.CylinderGeometry(0.26, 0.30, 0.20, 10), shawlMat, { outline: 0.05 });
  shawl.position.set(0, 1.07, -0.02);
  g.add(shawl);

  // Head + Silver Hair + Traditional Hair Bun (Konde!) + Spectacles
  const headG = new THREE.Group();
  headG.position.set(0, 1.46, 0.0);
  const head = makeStylizedMesh(new THREE.SphereGeometry(0.28, 12, 10), skinMat, { outline: 0.055 });
  headG.add(head);
  addEyesAndCheeks(headG, 0.01, 0.255, 0.92);

  // Silver hair cap & cute round konde bun in the back
  const hair = makeStylizedMesh(
    new THREE.SphereGeometry(0.295, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
    { outline: 0.05 }
  );
  hair.position.set(0, 0.04, -0.03);
  hair.rotation.x = -0.25;
  headG.add(hair);

  const konde = makeStylizedMesh(new THREE.SphereGeometry(0.145, 9, 8), hairMat, { outline: 0.055 });
  konde.position.set(0, 0.04, -0.32);
  headG.add(konde);

  // Tiny round glasses frames
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x5c4738 });
  for (const sx of [-0.095, 0.095]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 12), rimMat);
    ring.position.set(sx, 0.01, 0.268);
    headG.add(ring);
  }
  g.add(headG);

  // Left arm resting calmly on lap
  const leftArm = makeStylizedMesh(new THREE.CapsuleGeometry(0.075, 0.28, 4, 8), kebayaMat, { outline: 0.06 });
  leftArm.position.set(0.28, 0.85, 0.14);
  leftArm.rotation.x = -0.85;
  g.add(leftArm);

  // Right arm holding a traditional woven bamboo hand fan (kipas anyaman!) gently waving!
  const fanArm = new THREE.Group();
  fanArm.position.set(-0.29, 0.98, 0.05);
  const armMesh = makeStylizedMesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), kebayaMat, { outline: 0.06 });
  armMesh.position.set(0, -0.10, 0.12);
  armMesh.rotation.x = -0.9;
  fanArm.add(armMesh);

  const fanBlade = makeStylizedMesh(new THREE.BoxGeometry(0.28, 0.24, 0.03), 0xe8c77b, { outline: 0.06 });
  fanBlade.position.set(0, -0.02, 0.34);
  fanBlade.rotation.y = 0.35;
  fanArm.add(fanBlade);
  g.add(fanArm);

  const indicator = makeDiamondIndicator(0xffb5d8, 2.2);
  g.add(indicator);

  return { group: g, headG, fanArm, indicator };
}

// 3. Ibu Rina & Adik Mio — Parent walking hand-in-hand with their child along the neighborhood & park!
function buildParentAndChild() {
  const pair = new THREE.Group();

  // --- IBU RINA (Parent) ---
  const mom = new THREE.Group();
  mom.position.x = -0.34;
  pair.add(mom);

  const momSkin = createToonMaterial(0xf3c6a0);
  const momCardigan = createToonMaterial(0xe07a5f); // warm terracotta cardigan
  const momSkirt = createToonMaterial(0x52796f);    // cozy sage skirt
  const momHair = createToonMaterial(0x3a2a24);

  const mLegL = makeStylizedMesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), 0x4b4652, { outline: 0.06 });
  mLegL.position.set(-0.11, 0.24, 0);
  const mLegR = makeStylizedMesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), 0x4b4652, { outline: 0.06 });
  mLegR.position.set(0.11, 0.24, 0);
  mom.add(mLegL, mLegR);

  const skirt = makeStylizedMesh(new THREE.CylinderGeometry(0.20, 0.32, 0.48, 10), momSkirt, { outline: 0.05 });
  skirt.position.y = 0.56;
  mom.add(skirt);

  const mTorso = makeStylizedMesh(new THREE.CapsuleGeometry(0.22, 0.30, 5, 10), momCardigan, { outline: 0.055 });
  mTorso.position.y = 0.96;
  mom.add(mTorso);

  // Shoulder tote bag
  const tote = makeStylizedMesh(new THREE.BoxGeometry(0.14, 0.32, 0.32), 0xf2e3c6, { outline: 0.05 });
  tote.position.set(-0.30, 0.72, -0.02);
  mom.add(tote);

  const mHead = new THREE.Group();
  mHead.position.y = 1.48;
  const mh = makeStylizedMesh(new THREE.SphereGeometry(0.26, 12, 10), momSkin, { outline: 0.055 });
  mHead.add(mh);
  addEyesAndCheeks(mHead, 0.01, 0.235, 0.88);
  const mHair = makeStylizedMesh(new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68), momHair, { outline: 0.05 });
  mHair.position.set(0, 0.05, -0.04);
  mHair.rotation.x = -0.22;
  mHead.add(mHair);
  mom.add(mHead);

  // Mom's outer swinging arm + inner arm reaching down to hold child's hand!
  const mArmL = makeStylizedMesh(new THREE.CapsuleGeometry(0.072, 0.30, 4, 8), momCardigan, { outline: 0.06 });
  mArmL.position.set(-0.29, 0.94, 0);
  const mArmHold = makeStylizedMesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), momCardigan, { outline: 0.06 });
  mArmHold.position.set(0.31, 0.84, 0.04);
  mArmHold.rotation.z = 0.42;
  mom.add(mArmL, mArmHold);

  // --- ADIK MIO (Child skipping happily alongside Mom!) ---
  const kid = new THREE.Group();
  kid.position.x = 0.36;
  pair.add(kid);

  const kidSkin = createToonMaterial(0xf7cfa9);
  const kidShirt = createToonMaterial(0x5ea9d6);   // cheerful sky-blue tee
  const kidShorts = createToonMaterial(0x465775);

  const kLegL = makeStylizedMesh(new THREE.CapsuleGeometry(0.065, 0.18, 4, 8), kidShorts, { outline: 0.07 });
  kLegL.position.set(-0.08, 0.18, 0);
  const kLegR = makeStylizedMesh(new THREE.CapsuleGeometry(0.065, 0.18, 4, 8), kidShorts, { outline: 0.07 });
  kLegR.position.set(0.08, 0.18, 0);
  kid.add(kLegL, kLegR);

  const kTorso = makeStylizedMesh(new THREE.CapsuleGeometry(0.16, 0.20, 5, 10), kidShirt, { outline: 0.06 });
  kTorso.position.y = 0.56;
  kid.add(kTorso);

  // Cute bright yellow school backpack on Adik Mio!
  const kPack = makeStylizedMesh(new THREE.BoxGeometry(0.28, 0.30, 0.18), 0xffd166, { outline: 0.06 });
  kPack.position.set(0, 0.56, -0.20);
  kid.add(kPack);

  const kHead = new THREE.Group();
  kHead.position.y = 0.96;
  const kh = makeStylizedMesh(new THREE.SphereGeometry(0.21, 10, 10), kidSkin, { outline: 0.06 });
  kHead.add(kh);
  addEyesAndCheeks(kHead, 0.0, 0.19, 0.72);

  // Cute red/yellow little kid cap!
  const cap = makeStylizedMesh(
    new THREE.SphereGeometry(0.22, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
    0xf4a261,
    { outline: 0.06 }
  );
  cap.position.y = 0.04;
  const visor = makeStylizedMesh(new THREE.BoxGeometry(0.26, 0.04, 0.16), 0xf4a261, { castShadow: false });
  visor.position.set(0, 0.06, 0.20);
  kHead.add(cap, visor);
  kid.add(kHead);

  // Kid's inner arm reaching up to hold Mom's hand + outer swinging arm!
  const kArmHold = makeStylizedMesh(new THREE.CapsuleGeometry(0.055, 0.24, 4, 8), kidShirt, { outline: 0.07 });
  kArmHold.position.set(-0.22, 0.64, 0.04);
  kArmHold.rotation.z = -0.82;
  const kArmR = makeStylizedMesh(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), kidShirt, { outline: 0.07 });
  kArmR.position.set(0.22, 0.54, 0);
  kid.add(kArmHold, kArmR);

  const indicator = makeDiamondIndicator(0x88e5d0, 2.15);
  pair.add(indicator);

  return {
    group: pair,
    mom,
    kid,
    mLegL,
    mLegR,
    mArmL,
    kLegL,
    kLegR,
    kArmR,
    indicator,
  };
}

// 4 & 5. Pedagang (Market Vendors — Bang Udin at Warung Buah & Ibu Tini at Kios Bunga!)
function buildVendor(variant = 'fruit') {
  const g = new THREE.Group();
  const isFruit = variant === 'fruit';

  const pantsMat = createToonMaterial(isFruit ? 0x4e5466 : 0x5f7d69);
  const shirtMat = createToonMaterial(isFruit ? 0xf7f1e1 : 0xf7cf6b);
  const apronMat = createToonMaterial(isFruit ? 0x4f9468 : 0xe87d92);
  const skinMat = createToonMaterial(0xf0c199);

  for (const sx of [-0.13, 0.13]) {
    const leg = makeStylizedMesh(new THREE.CapsuleGeometry(0.095, 0.30, 4, 8), pantsMat, { outline: 0.06 });
    leg.position.set(sx, 0.26, 0);
    g.add(leg);
  }

  const torso = makeStylizedMesh(new THREE.CapsuleGeometry(0.25, 0.34, 5, 10), shirtMat, { outline: 0.055 });
  torso.position.y = 0.80;
  g.add(torso);

  // Market apron in front
  const apron = makeStylizedMesh(new THREE.BoxGeometry(0.38, 0.54, 0.12), apronMat, { outline: 0.05 });
  apron.position.set(0, 0.68, 0.22);
  g.add(apron);

  const headG = new THREE.Group();
  headG.position.y = 1.38;
  const head = makeStylizedMesh(new THREE.SphereGeometry(0.28, 12, 10), skinMat, { outline: 0.055 });
  headG.add(head);
  addEyesAndCheeks(headG, 0.01, 0.255, 0.92);

  if (isFruit) {
    // Cheerful rolled cloth bandana/headband!
    const hair = makeStylizedMesh(new THREE.SphereGeometry(0.29, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.54), 0x3b2c25, { outline: 0.05 });
    hair.position.y = 0.04;
    const bandana = makeStylizedMesh(new THREE.CylinderGeometry(0.29, 0.295, 0.09, 12), 0xe05a47, { castShadow: false });
    bandana.position.y = 0.11;
    headG.add(hair, bandana);
  } else {
    // Sunny straw garden bonnet with flower!
    const brim = makeStylizedMesh(new THREE.CylinderGeometry(0.46, 0.48, 0.055, 12), 0xebd28a, { outline: 0.05 });
    brim.position.y = 0.18;
    const crown = makeStylizedMesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 12), 0xebd28a, { outline: 0.05 });
    crown.position.y = 0.28;
    const flowerPin = makeStylizedMesh(new THREE.SphereGeometry(0.08, 7, 7), 0xff7b9c, { castShadow: false });
    flowerPin.position.set(0.24, 0.23, 0.18);
    headG.add(brim, crown, flowerPin);
  }
  g.add(headG);

  const waveArm = new THREE.Group();
  waveArm.position.set(-0.32, 0.96, 0);
  const wMesh = makeStylizedMesh(new THREE.CapsuleGeometry(0.075, 0.30, 4, 8), shirtMat, { outline: 0.06 });
  wMesh.position.y = -0.14;
  waveArm.add(wMesh);
  g.add(waveArm);

  const otherArm = makeStylizedMesh(new THREE.CapsuleGeometry(0.075, 0.30, 4, 8), shirtMat, { outline: 0.06 });
  otherArm.position.set(0.32, 0.82, 0.12);
  otherArm.rotation.x = -0.5;
  g.add(otherArm);

  const indicator = makeDiamondIndicator(isFruit ? 0xff9f43 : 0xff8fab, 2.28);
  g.add(indicator);

  return { group: g, waveArm, headG, indicator };
}

export function createNPCSystem(planet, propsData) {
  const npcGroup = new THREE.Group();
  npcGroup.name = 'VillageNPCs';
  planet.planetGroup.add(npcGroup);

  const npcs = [];

  // --- 1. PAK BIMO (Village Entomologist) ---
  const bimoDir = latLonToDir(1.37, 0.34);
  const bimoRig = buildPakBimo();
  const toStart = latLonToDir(1.42, -0.22).sub(bimoDir);
  placeOnPlanet(bimoRig.group, npcGroup, bimoDir, { radiusOffset: 0, forwardHint: toStart });
  planet.obstacles.push({ dir: bimoDir.clone(), radius: 0.65, label: 'npc_bimo' });
  npcs.push({
    id: 'pak_bimo',
    speaker: 'Pak Bimo',
    role: 'Penjaga Museum Serangga',
    accent: '#d89c4a',
    dir: bimoDir,
    rig: bimoRig,
    getDialogue(collection) {
      const found = Object.keys(collection).length;
      const total = INSECT_SPECIES.length;
      if (found === 0) {
        return 'Halo Shaheen! Jelajahi perumahan, jalan tikus, Taman Kenanga, sungai kecil, Bukit Pandang, hingga Hutan Rindang untuk mencatat 8 jenis serangga unik. Ayunkan jaring untuk menangkapnya, dan berjalan pelan agar serangga langka tidak kabur.';
      }
      if (found < total) {
        const missing = INSECT_SPECIES.filter((s) => !collection[s.id]);
        const nextHint = missing[0];
        return `Bagus sekali, Shaheen — ${found} dari ${total} spesies sudah tercatat! Coba cari "${nextHint.name}" di sekitar ${nextHint.habitat}, atau buka Buku Serangga untuk melacak arahnya.`;
      }
      return `Luar biasa, Shaheen! Seluruh ${total} spesies serangga di Dunia Serangga sudah tercatat lengkap. Selamat menikmati pemandangan dari Bukit Pandang dan Puncak Kincir!`;
    },
  });

  // --- 2. NENEK SARI (Sitting on Bench #0 in Taman Kenanga!) ---
  const bench0 = propsData.parkBenches[0];
  const nenekDir = bench0.dir.clone();
  const nenekRig = buildNenekSari();
  placeOnPlanet(nenekRig.group, npcGroup, nenekDir, {
    radiusOffset: 0.0,
    forwardHint: bench0.facing,
  });
  npcs.push({
    id: 'nenek_sari',
    speaker: 'Nenek Sari',
    role: 'Taman Kenanga',
    accent: '#c77eb5',
    dir: nenekDir,
    rig: nenekRig,
    getDialogue() {
      return 'Halo nak Shaheen... Angin sore di Taman Kenanga sejuk sekali ya. Nenek senang duduk di sini melihat kupu-kupu biru dan Belalang Sembah Anggrek menari di dekat bunga taman.';
    },
  });

  // --- 3. BANG UDIN (Pedagang Buah & Sayur beside his Warung Buah!) ---
  const stallFruit = propsData.stalls.fruit;
  const udinSide = new THREE.Vector3().crossVectors(stallFruit.dir, stallFruit.forward).normalize();
  const udinDir = stallFruit.dir.clone()
    .addScaledVector(stallFruit.forward, 0.022)
    .addScaledVector(udinSide, -0.052)
    .normalize();
  const udinRig = buildVendor('fruit');
  placeOnPlanet(udinRig.group, npcGroup, udinDir, {
    radiusOffset: 0,
    forwardHint: stallFruit.forward,
  });
  npcs.push({
    id: 'bang_udin',
    speaker: 'Bang Udin',
    role: 'Pedagang Buah & Sayur',
    accent: '#e0724a',
    dir: udinDir,
    rig: udinRig,
    getDialogue() {
      return 'Jeruk manis, apel segar! Tadi pagi Kumbang Koksi sering mampir dekat keranjang buahku. Kalau lewat jalan tikus di belakang perumahan, cepat sekali sampai ke jembatan hutan dan Bukit Pandang!';
    },
  });

  // --- 4. IBU TINI (Pedagang Bunga beside her Kios Bunga at Taman Kenanga!) ---
  const stallFlower = propsData.stalls.flower;
  const tiniSide = new THREE.Vector3().crossVectors(stallFlower.dir, stallFlower.forward).normalize();
  const tiniDir = stallFlower.dir.clone()
    .addScaledVector(stallFlower.forward, 0.022)
    .addScaledVector(tiniSide, 0.052)
    .normalize();
  const tiniRig = buildVendor('flower');
  placeOnPlanet(tiniRig.group, npcGroup, tiniDir, {
    radiusOffset: 0,
    forwardHint: stallFlower.forward,
  });
  npcs.push({
    id: 'ibu_tini',
    speaker: 'Ibu Tini',
    role: 'Pedagang Bunga',
    accent: '#56a88c',
    dir: tiniDir,
    rig: tiniRig,
    getDialogue() {
      return 'Selamat datang di tepi Taman Kenanga, Shaheen! Bunga segarku sering mengundang Kupu-Kupu Sayap Biru. Coba seberangi jembatan batu di sungai kecil dekat sini ya!';
    },
  });

  // --- 5. IBU RINA & ADIK MIO (Walking hand-in-hand along the ring street between Perumahan & Taman!) ---
  const walkWaypoints = [
    latLonToDir(1.23, -0.82),
    latLonToDir(1.19, -1.24),
    latLonToDir(1.12, -1.62),
    latLonToDir(1.22, -2.18),
    latLonToDir(1.24, -2.75),
    latLonToDir(1.23, 2.72),
    latLonToDir(1.22, 1.98),
    latLonToDir(1.22, 1.15),
    latLonToDir(1.22, 0.35),
    latLonToDir(1.22, -0.35),
  ];

  const pairRig = buildParentAndChild();
  npcGroup.add(pairRig.group);

  const pairState = {
    dir: walkWaypoints[0].clone(),
    facing: new THREE.Vector3(1, 0, 0),
    segIdx: 0,
    segT: 0,
    walkPhase: 0,
    paused: false,
  };

  npcs.push({
    id: 'ibu_rina_mio',
    speaker: 'Ibu Rina & Adik Mio',
    role: 'Warga Desa Rimba',
    accent: '#5ea9d6',
    dir: pairState.dir, // live reference updated every frame!
    rig: pairRig,
    getDialogue() {
      return 'Ibu Rina: "Halo Shaheen, Ibu lagi mengantar Mio jalan-jalan keliling perumahan." — Adik Mio: "Kak Shaheen! Tadi aku lihat perahu kertas di sungai kecil dan Capung Kristal di atas kolam!"';
    },
  });

  const _tmpFwd = new THREE.Vector3();

  return {
    npcs,

    // Find closest interactive NPC within talk range
    getNearestInteractable(playerDir, maxMeters = 4.2) {
      let best = null;
      let bestDist = maxMeters;
      for (const npc of npcs) {
        const d = sphericalAngle(playerDir, npc.dir) * PLANET_RADIUS;
        if (d < bestDist) {
          bestDist = d;
          best = npc;
        }
      }
      return best;
    },

    update(dt, elapsed, playerDir) {
      // 1. Pak Bimo waves when Raka gets close
      const distBimo = sphericalAngle(playerDir, bimoDir) * PLANET_RADIUS;
      if (distBimo < 6.5) {
        bimoRig.rightArm.rotation.z = -2.45 + Math.sin(elapsed * 8.5) * 0.35;
      } else {
        bimoRig.rightArm.rotation.z = THREE.MathUtils.lerp(bimoRig.rightArm.rotation.z, -0.12, dt * 6);
      }
      bimoRig.indicator.position.y = 2.42 + Math.sin(elapsed * 3.2) * 0.1;
      bimoRig.indicator.rotation.y = elapsed * 1.6;

      // 2. Nenek Sari gently fans herself & nods warmly on the park bench
      nenekRig.fanArm.rotation.y = Math.sin(elapsed * 5.2) * 0.34;
      nenekRig.headG.rotation.y = Math.sin(elapsed * 1.1) * 0.18;
      nenekRig.indicator.position.y = 2.18 + Math.sin(elapsed * 2.8 + 1) * 0.09;
      nenekRig.indicator.rotation.y = elapsed * 1.4;

      // 3 & 4. Vendors (Bang Udin & Ibu Tini) wave cheerfully when Raka walks nearby
      for (const [vDir, vRig, phase] of [[udinDir, udinRig, 0], [tiniDir, tiniRig, 2.1]]) {
        const d = sphericalAngle(playerDir, vDir) * PLANET_RADIUS;
        if (d < 7.5) {
          vRig.waveArm.rotation.z = -2.35 + Math.sin(elapsed * 9.0 + phase) * 0.38;
        } else {
          vRig.waveArm.rotation.z = THREE.MathUtils.lerp(vRig.waveArm.rotation.z, -0.16, dt * 5);
        }
        vRig.headG.rotation.y = Math.sin(elapsed * 1.5 + phase) * 0.2;
        vRig.indicator.position.y = 2.28 + Math.sin(elapsed * 3.0 + phase) * 0.09;
        vRig.indicator.rotation.y = elapsed * 1.5;
      }

      // 5. Ibu Rina & Adik Mio stroll smoothly around the residential loop (pausing politely if Raka stands right next to them!)
      const distPair = sphericalAngle(playerDir, pairState.dir) * PLANET_RADIUS;
      pairState.paused = distPair < 3.2;

      if (!pairState.paused) {
        const a = walkWaypoints[pairState.segIdx];
        const b = walkWaypoints[(pairState.segIdx + 1) % walkWaypoints.length];
        const segMeters = Math.max(0.1, sphericalAngle(a, b) * PLANET_RADIUS);
        const strollSpeed = 2.15; // cozy strolling pace
        pairState.segT += (strollSpeed * dt) / segMeters;
        if (pairState.segT >= 1) {
          pairState.segT -= 1;
          pairState.segIdx = (pairState.segIdx + 1) % walkWaypoints.length;
        }
        const curA = walkWaypoints[pairState.segIdx];
        const curB = walkWaypoints[(pairState.segIdx + 1) % walkWaypoints.length];
        pairState.dir.copy(curA).lerp(curB, pairState.segT).normalize();

        _tmpFwd.copy(curB).sub(curA);
        _tmpFwd.addScaledVector(pairState.dir, -_tmpFwd.dot(pairState.dir));
        if (_tmpFwd.lengthSq() > 1e-6) {
          _tmpFwd.normalize();
          pairState.facing.lerp(_tmpFwd, clamp(dt * 6, 0, 1));
          pairState.facing.addScaledVector(pairState.dir, -pairState.facing.dot(pairState.dir)).normalize();
        }
        pairState.walkPhase += dt * 7.8;
      }

      const rPair = getWalkableRadius(pairState.dir);
      pairRig.group.position.copy(pairState.dir).multiplyScalar(rPair);
      orientObjectOnSphere(pairRig.group, pairState.dir, pairState.facing);

      // Animate Mom's gentle walk & Adik Mio's happy little skipping steps!
      const moveAmt = pairState.paused ? 0 : 1;
      const mStride = Math.sin(pairState.walkPhase) * 0.55 * moveAmt;
      const kStride = Math.sin(pairState.walkPhase * 1.45) * 0.78 * moveAmt;
      pairRig.mLegL.rotation.x = mStride;
      pairRig.mLegR.rotation.x = -mStride;
      pairRig.mArmL.rotation.x = -mStride * 0.65;
      pairRig.mom.position.y = Math.abs(Math.sin(pairState.walkPhase)) * 0.06 * moveAmt;

      pairRig.kLegL.rotation.x = kStride;
      pairRig.kLegR.rotation.x = -kStride;
      pairRig.kArmR.rotation.x = -kStride * 0.7;
      pairRig.kid.position.y = Math.abs(Math.sin(pairState.walkPhase * 1.45)) * 0.14 * moveAmt;

      pairRig.indicator.position.y = 2.15 + Math.sin(elapsed * 3.1 + 3) * 0.09;
      pairRig.indicator.rotation.y = elapsed * 1.5;
    },
  };
}
