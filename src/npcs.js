import * as THREE from 'three';
import {
  latLonToDir,
  sphericalAngle,
  orientObjectOnSphere,
  makeStylizedMesh,
  createToonMaterial,
  getToonGradient,
  bakeStaticMeshes,
  clamp,
} from './utils.js?v=20';
import { ball, smallBall, softBox, lathe, tube, taper, plate, put, addFace } from './shapes.js?v=20';
import {
  PLANET_RADIUS,
  getWalkableRadius,
} from './planet.js?v=20';
import { placeOnPlanet } from './props.js?v=20';
import { INSECT_SPECIES } from './insects.js?v=20';

const O = { outline: 1 };
const headGeo = new THREE.SphereGeometry(1, 32, 24);
const hairCapGeo = new THREE.SphereGeometry(1, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);

function makeDiamondIndicator(color = 0xffd166, y = 2.38) {
  const ind = makeStylizedMesh(new THREE.OctahedronGeometry(0.14, 0), color, { outline: 1, castShadow: false });
  ind.scale.set(0.85, 1.15, 0.85);
  ind.position.y = y;
  return ind;
}

// Shared person-building parts so every villager has proper hands, shoes, hair and a face
function addHead(parent, y, r, skin, hairColor, opts = {}) {
  const headG = new THREE.Group();
  headG.position.y = y;
  parent.add(headG);
  const skinMat = createToonMaterial(skin);
  put(headG, headGeo, skinMat, [0, 0, 0], { scale: r, outline: 1 });
  addFace(headG, r, skinMat, { brow: opts.brow ?? hairColor, ...opts });
  put(headG, lathe([[0.09, -0.12], [0.09, 0.12]], 14), skinMat, [0, -r * 1.02, 0], { castShadow: false });
  put(headG, hairCapGeo, hairColor, [0, r * 0.05, -r * 0.07], { scale: r * 1.1, rot: [-0.46, 0, 0], outline: 1 });
  return headG;
}

function addLock(headG, r, color, pts, width = 0.17) {
  put(headG, taper(pts.map((p) => p.map((v) => v * r)), r * width, r * 0.03, { segments: 8, sides: 8 }), color, [0, 0, 0], O);
}

function makeArm({ sleeve, skin, len = 0.4, r = 0.075, bend = 0 }) {
  const arm = new THREE.Group();
  put(arm, taper([[0, 0.02, 0], [0, -len * 0.45, bend * 0.4], [0, -len * 0.82, bend]], r * 1.12, r * 0.98, { segments: 8, sides: 12 }), sleeve, [0, 0, 0], O);
  put(arm, ball, sleeve, [0, 0.02, 0], { scale: r * 2.24, outline: 1 });
  put(arm, new THREE.TorusGeometry(r * 0.95, r * 0.24, 7, 18), sleeve, [0, -len * 0.82, bend], { rot: [Math.PI / 2, 0, 0], outline: 1 });
  put(arm, ball, skin, [0, -len * 0.82 - r * 0.85, bend * 1.1], { scale: [r * 1.75, r * 2, r * 1.8], outline: 1 });
  return arm;
}

function addLeg(parent, x, { hipY, pants, shoe, r = 0.09, skinFrom = null }) {
  const leg = new THREE.Group();
  leg.position.set(x, hipY, 0);
  parent.add(leg);
  put(leg, lathe([[r * 0.86, -hipY + 0.09], [r, -hipY + 0.11], [r * 1.05, -hipY * 0.4], [r * 1.12, 0], [r * 0.6, 0.06]], 16), skinFrom ?? pants, [0, 0, 0], O);
  if (skinFrom) put(leg, lathe([[r * 1.2, -hipY * 0.52], [r * 1.3, -hipY * 0.5], [r * 1.22, 0.02]], 16), pants, [0, 0, 0], O);
  put(leg, ball, shoe, [0, -hipY + 0.07, r * 0.55], { scale: [r * 2.2, r * 1.5, r * 3.4], outline: 1 });
  put(leg, softBox(r * 2.2, 0.035, r * 3.5, 0.015), 0x4a3830, [0, -hipY + 0.022, r * 0.5], { castShadow: false });
  return leg;
}

function finishRig(group, moving) {
  for (const part of moving) part.userData.dynamic = true;
  for (const part of moving) bakeStaticMeshes(part);
  bakeStaticMeshes(group);
}

// 1. Pak Bimo — Village Entomologist at Alun-Alun
function buildPakBimo() {
  const g = new THREE.Group();
  const skin = 0xf0be94;
  const vest = 0xdc9a3e;
  for (const s of [-1, 1]) addLeg(g, s * 0.13, { hipY: 0.52, pants: 0x59627a, shoe: 0x6b4330, r: 0.1 });
  put(g, lathe([[0.001, 0.44], [0.22, 0.46], [0.3, 0.6], [0.31, 0.78], [0.27, 0.98], [0.2, 1.1], [0.1, 1.16]], 28), 0xfff4dc, [0, 0, 0], O);
  put(g, new THREE.LatheGeometry([[0.29, 0.5], [0.322, 0.6], [0.332, 0.78], [0.29, 0.98], [0.215, 1.1]].map(([r, y]) => new THREE.Vector2(r, y)), 28, 0.34, Math.PI * 2 - 0.68), vest, [0, 0, 0], O);
  for (const s of [-1, 1]) {
    put(g, softBox(0.13, 0.11, 0.03, 0.015), 0xb97c2c, [s * 0.2, 0.66, 0.262], { rot: [0, s * 0.62, 0], outline: 1 });
    put(g, softBox(0.12, 0.09, 0.03, 0.015), 0xb97c2c, [s * 0.18, 0.88, 0.246], { rot: [-0.18, s * 0.62, 0], outline: 1 });
  }
  // Pocket magnifier + green bow tie
  put(g, new THREE.TorusGeometry(0.036, 0.009, 7, 20), 0xf3c550, [0.18, 0.965, 0.25], { rot: [0, 0.6, 0], castShadow: false });
  for (const s of [-1, 1]) put(g, ball, 0x3f9170, [s * 0.05, 1.09, 0.2], { scale: [0.1, 0.075, 0.05], rot: [0, 0, s * 0.35], outline: 1 });
  put(g, smallBall, 0x2f7257, [0, 1.09, 0.222], { scale: 0.045, castShadow: false });

  const headG = addHead(g, 1.42, 0.31, skin, 0xe9e3da, { smile: 0 });
  // Proud silver handlebar moustache
  for (const s of [-1, 1]) put(headG, taper([[0, -0.085, 0.3], [s * 0.08, -0.115, 0.3], [s * 0.165, -0.075, 0.27]], 0.04, 0.01, { sides: 9 }), 0xf6f1e8, [0, 0, 0], O);
  for (const s of [-1, 1]) {
    put(headG, new THREE.TorusGeometry(0.074, 0.011, 8, 26), 0x7a5230, [s * 0.112, 0.005, 0.316], { rot: [0, s * 0.24, 0], castShadow: false });
    put(headG, tube([[s * 0.182, 0.01, 0.298], [s * 0.29, 0.02, 0.17], [s * 0.32, 0.02, 0.02]], 0.009), 0x7a5230, [0, 0, 0], { castShadow: false });
  }
  put(headG, tube([[-0.04, 0.012, 0.328], [0, 0.026, 0.332], [0.04, 0.012, 0.328]], 0.009), 0x7a5230, [0, 0, 0], { castShadow: false });
  // Woven straw hat
  put(headG, lathe([[0.28, 0.19], [0.55, 0.165], [0.575, 0.18], [0.55, 0.2], [0.36, 0.25], [0.345, 0.36], [0.28, 0.46], [0.15, 0.5], [0.001, 0.505]], 40), 0xf0d483, [0, 0, 0], O);
  for (const [r, y] of [[0.52, 0.212], [0.45, 0.23], [0.3, 0.443], [0.2, 0.49]]) put(headG, new THREE.TorusGeometry(r, 0.006, 5, 44), 0xd0a850, [0, y, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  put(headG, lathe([[0.35, 0.25], [0.374, 0.255], [0.366, 0.32], [0.345, 0.325]], 36), 0x3f9170, [0, 0, 0], { castShadow: false });
  put(headG, taper([[0.3, 0.29, 0.2], [0.33, 0.42, 0.14], [0.3, 0.56, 0.04]], 0.03, 0.006), 0xec6a50, [0, 0, 0], O);

  const rightArm = makeArm({ sleeve: 0xfff4dc, skin });
  rightArm.position.set(-0.3, 1.0, 0);
  g.add(rightArm);
  const leftArm = makeArm({ sleeve: 0xfff4dc, skin, len: 0.36, bend: 0.2 });
  leftArm.position.set(0.3, 0.99, 0.02);
  g.add(leftArm);

  // Field clipboard with a pinned butterfly sketch
  const board = new THREE.Group();
  board.position.set(0.26, 0.76, 0.34);
  board.rotation.set(-0.5, -0.25, 0);
  g.add(board);
  put(board, softBox(0.3, 0.38, 0.03, 0.012), 0x9b6b43, [0, 0, 0], O);
  put(board, softBox(0.25, 0.31, 0.012, 0.004), 0xfffaf0, [0, -0.012, 0.02], { castShadow: false });
  put(board, softBox(0.1, 0.04, 0.03, 0.01), 0xb8bcc8, [0, 0.175, 0.02], O);
  for (const s of [-1, 1]) {
    put(board, ball, 0x4aa8ea, [s * 0.045, 0.05, 0.027], { scale: [0.085, 0.07, 0.006], rot: [0, 0, s * 0.5], castShadow: false });
    put(board, ball, 0x86d0ff, [s * 0.035, 0.005, 0.027], { scale: [0.06, 0.05, 0.006], castShadow: false });
  }
  for (let i = 0; i < 3; i++) put(board, softBox(0.18 - i * 0.03, 0.01, 0.004, 0.001), 0x8d8a97, [0, -0.065 - i * 0.035, 0.028], { castShadow: false });

  finishRig(g, [headG, rightArm]);
  const indicator = makeDiamondIndicator(0xffd166, 2.42);
  g.add(indicator);
  return { group: g, rightArm, headG, indicator };
}

// 2. Nenek Sari — Sweet Grandma sitting comfortably on a park bench in Taman Kenanga
function buildNenekSari() {
  const g = new THREE.Group();
  const skin = 0xeebd94;
  const kebaya = 0xe08fc0;
  const batik = 0x76508a;
  const silver = 0xeeebf3;

  put(g, softBox(0.54, 0.26, 0.54, 0.11), batik, [0, 0.63, 0.12], O);
  put(g, lathe([[0.2, 0.12], [0.225, 0.15], [0.24, 0.4], [0.25, 0.66]], 22), batik, [0, 0, 0.34], { scale: [1, 1, 0.62], outline: 1 });
  // Batik kawung motif
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.13;
    const y = 0.24 + Math.floor(i / 3) * 0.13;
    for (const [dx, dy] of [[0.022, 0], [-0.022, 0], [0, 0.022], [0, -0.022]]) {
      put(g, smallBall, 0xf5d58a, [x + dx, y + dy, 0.34 + 0.148 * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2))], { scale: [dy ? 0.016 : 0.032, dy ? 0.032 : 0.016, 0.012], castShadow: false });
    }
  }
  for (const s of [-1, 1]) put(g, ball, 0x8a4a4e, [s * 0.1, 0.075, 0.43], { scale: [0.15, 0.11, 0.26], outline: 1 });

  put(g, lathe([[0.001, 0.64], [0.23, 0.66], [0.275, 0.78], [0.265, 0.95], [0.21, 1.1], [0.1, 1.18]], 28), kebaya, [0, 0, -0.02], O);
  for (let i = 0; i < 4; i++) put(g, smallBall, 0xf7c84f, [0, 0.8 + i * 0.075, 0.252 - i * i * 0.005], { scale: 0.034, castShadow: false });
  // Knitted shawl draped over the shoulders, with fringe
  put(g, lathe([[0.31, 0.9], [0.325, 0.92], [0.29, 1.04], [0.2, 1.15], [0.11, 1.18]], 28), 0xfff1d8, [0, 0, -0.02], O);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    put(g, softBox(0.018, 0.075, 0.018, 0.007), 0xf4d9ac, [Math.cos(a) * 0.316, 0.88, Math.sin(a) * 0.316 - 0.02], { castShadow: false });
  }

  const headG = addHead(g, 1.46, 0.28, skin, silver, { brow: 0xc9c4d2 });
  for (const s of [-1, 1]) {
    addLock(headG, 0.28, silver, [[0, 0.98, 0.3], [s * 0.42, 0.78, 0.68], [s * 0.86, 0.32, 0.52]], 0.24);
    put(headG, new THREE.TorusGeometry(0.066, 0.01, 8, 26), 0xc48a3a, [s * 0.101, 0.002, 0.287], { rot: [0, s * 0.26, 0], castShadow: false });
    put(headG, tube([[s * 0.164, 0.01, 0.27], [s * 0.262, 0.02, 0.15], [s * 0.29, 0.02, 0.02]], 0.008), 0xc48a3a, [0, 0, 0], { castShadow: false });
    put(headG, smallBall, 0xf7c84f, [s * 0.282, -0.085, 0.01], { scale: 0.042, castShadow: false });
  }
  put(headG, tube([[-0.035, 0.012, 0.298], [0, 0.022, 0.302], [0.035, 0.012, 0.298]], 0.008), 0xc48a3a, [0, 0, 0], { castShadow: false });
  // Konde bun with a golden hairpin and jasmine
  put(headG, ball, silver, [0, 0.09, -0.33], { scale: [0.3, 0.28, 0.22], outline: 1 });
  put(headG, tube([[-0.19, 0.16, -0.35], [0, 0.12, -0.42], [0.19, 0.06, -0.35]], 0.013), 0xf7c84f, [0, 0, 0], O);
  for (let i = 0; i < 5; i++) put(headG, smallBall, 0xffffff, [0.15 + Math.cos(i * 1.257) * 0.03, 0.18 + Math.sin(i * 1.257) * 0.03, -0.26], { scale: 0.045, castShadow: false });

  const leftArm = makeArm({ sleeve: kebaya, skin, len: 0.36, r: 0.07, bend: 0.2 });
  leftArm.position.set(0.25, 1.02, 0.02);
  leftArm.rotation.z = -0.25;
  g.add(leftArm);

  // Woven bamboo hand fan (kipas anyaman)
  const fanArm = new THREE.Group();
  fanArm.position.set(-0.26, 1.02, 0.03);
  g.add(fanArm);
  const sleeve = makeArm({ sleeve: kebaya, skin, len: 0.34, r: 0.07, bend: 0.22 });
  sleeve.rotation.x = -0.2;
  fanArm.add(sleeve);
  const fan = new THREE.Group();
  fan.position.set(-0.01, -0.24, 0.36);
  fan.rotation.set(-0.1, 0.35, 0.12);
  fanArm.add(fan);
  put(fan, softBox(0.026, 0.24, 0.026, 0.01), 0x9b6b43, [0, 0, 0], O);
  put(fan, plate((s) => {
    s.moveTo(-0.05, 0.08);
    s.bezierCurveTo(-0.24, 0.16, -0.2, 0.38, 0, 0.42);
    s.bezierCurveTo(0.2, 0.38, 0.24, 0.16, 0.05, 0.08);
  }, 0.02, 12), 0xf0ce7c, [0, 0, 0], O);
  for (let i = -2; i <= 2; i++) {
    put(fan, softBox(0.01, 0.26 - Math.abs(i) * 0.035, 0.028, 0.002), 0xd58a4a, [i * 0.055, 0.24, 0], { castShadow: false });
    put(fan, softBox(0.29 - Math.abs(i) * 0.035, 0.01, 0.026, 0.002), 0xd9a951, [0, 0.24 + i * 0.05, 0], { castShadow: false });
  }

  finishRig(g, [headG, fanArm]);
  const indicator = makeDiamondIndicator(0xffb5d8, 2.2);
  g.add(indicator);
  return { group: g, headG, fanArm, indicator };
}

// 3. Ibu Rina & Adik Mio — Parent walking hand-in-hand with their child
function buildParentAndChild() {
  const pair = new THREE.Group();

  // --- IBU RINA ---
  const mom = new THREE.Group();
  mom.position.x = -0.34;
  pair.add(mom);
  const momSkin = 0xf3c39a;
  const cardigan = 0xe7755a;
  const skirtCol = 0x4f8576;
  const hair = 0x46302a;

  const mLegL = addLeg(mom, -0.1, { hipY: 0.48, pants: 0x5a4d60, shoe: 0xb0533f, r: 0.075 });
  const mLegR = addLeg(mom, 0.1, { hipY: 0.48, pants: 0x5a4d60, shoe: 0xb0533f, r: 0.075 });
  // Pleated skirt with a cream hem
  const skirt = new THREE.LatheGeometry([[0.335, 0.33], [0.35, 0.35], [0.29, 0.56], [0.2, 0.8]].map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const a = Math.atan2(sp.getZ(i), sp.getX(i));
    const k = 1 + Math.cos(a * 10) * 0.045 * (0.85 - sp.getY(i)) * 2;
    sp.setX(i, sp.getX(i) * k);
    sp.setZ(i, sp.getZ(i) * k);
  }
  skirt.computeVertexNormals();
  put(mom, skirt, skirtCol, [0, 0, 0], O);
  put(mom, new THREE.TorusGeometry(0.334, 0.012, 6, 40), 0xfff1d8, [0, 0.385, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  put(mom, lathe([[0.001, 0.74], [0.2, 0.76], [0.22, 0.9], [0.215, 1.02], [0.17, 1.14], [0.09, 1.2]], 26), 0xfff4e2, [0, 0, 0], O);
  put(mom, new THREE.LatheGeometry([[0.225, 0.68], [0.245, 0.72], [0.24, 0.9], [0.232, 1.02], [0.18, 1.15]].map(([r, y]) => new THREE.Vector2(r, y)), 26, 0.36, Math.PI * 2 - 0.72), cardigan, [0, 0, 0], O);
  for (let i = 0; i < 3; i++) put(mom, smallBall, 0xf7c84f, [0.088, 0.78 + i * 0.1, 0.228], { scale: 0.03, castShadow: false });

  // Shoulder tote with a leaf print
  put(mom, softBox(0.12, 0.28, 0.3, 0.035), 0xf7e6c4, [-0.33, 0.66, -0.02], O);
  put(mom, tube([[-0.33, 0.79, 0.09], [-0.27, 1.08, 0.05], [-0.18, 1.15, 0], [-0.27, 1.06, -0.09], [-0.33, 0.79, -0.13]], 0.014, { segments: 16 }), 0xb0714a, [0, 0, 0], O);
  put(mom, ball, 0x5fae5f, [-0.392, 0.66, -0.02], { scale: [0.01, 0.13, 0.075], rot: [0.5, 0, 0], castShadow: false });

  const mHead = addHead(mom, 1.46, 0.265, momSkin, hair);
  for (const s of [-1, 1]) {
    addLock(mHead, 0.265, hair, [[s * 0.1, 1.0, 0.35], [s * 0.6, 0.72, 0.68], [s * 0.94, 0.12, 0.42]], 0.26);
    addLock(mHead, 0.265, hair, [[s * 0.85, 0.3, -0.2], [s * 1.0, -0.5, -0.1], [s * 0.72, -1.15, 0.05]], 0.3);
  }
  addLock(mHead, 0.265, hair, [[0, 0.3, -0.95], [0, -0.6, -1.0], [0, -1.3, -0.7]], 0.55);
  put(mHead, tube([[-0.27, 0.1, 0], [-0.19, 0.235, 0.06], [0, 0.305, 0.09], [0.19, 0.235, 0.06], [0.27, 0.1, 0]], 0.02, { segments: 18 }), 0xffd166, [0, 0, 0], O);

  const mArmL = makeArm({ sleeve: cardigan, skin: momSkin, len: 0.4, r: 0.066 });
  mArmL.position.set(-0.25, 1.05, 0);
  mom.add(mArmL);
  const mArmHold = makeArm({ sleeve: cardigan, skin: momSkin, len: 0.42, r: 0.066 });
  mArmHold.position.set(0.24, 1.05, 0.02);
  mArmHold.rotation.z = 0.36;
  mom.add(mArmHold);

  // --- ADIK MIO ---
  const kid = new THREE.Group();
  kid.position.x = 0.36;
  pair.add(kid);
  const kidSkin = 0xf9cfa6;
  const tee = 0x55aee6;

  const kLeg = { hipY: 0.36, pants: 0x47597c, shoe: 0xf2604f, r: 0.062, skinFrom: kidSkin };
  const kLegL = addLeg(kid, -0.075, kLeg);
  const kLegR = addLeg(kid, 0.075, kLeg);
  put(kid, lathe([[0.001, 0.32], [0.15, 0.33], [0.17, 0.44], [0.16, 0.6], [0.12, 0.72], [0.07, 0.76]], 24), tee, [0, 0, 0], O);
  for (const y of [0.45, 0.55]) put(kid, new THREE.TorusGeometry(0.166, 0.014, 6, 32), 0xffffff, [0, y, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  // Bright yellow school backpack
  put(kid, softBox(0.27, 0.31, 0.17, 0.06), 0xffce4a, [0, 0.56, -0.22], O);
  put(kid, softBox(0.19, 0.13, 0.05, 0.025), 0xf6a938, [0, 0.5, -0.315], O);
  put(kid, smallBall, 0xffffff, [0, 0.55, -0.342], { scale: 0.03, castShadow: false });
  for (const s of [-1, 1]) put(kid, tube([[s * 0.09, 0.7, -0.14], [s * 0.1, 0.755, 0], [s * 0.11, 0.64, 0.145], [s * 0.13, 0.47, 0.12], [s * 0.13, 0.42, -0.1]], 0.016, { segments: 14 }), 0xf6a938, [0, 0, 0], O);

  const kHead = addHead(kid, 0.95, 0.215, kidSkin, 0x3a2822, { smile: 1.25 });
  for (const s of [-1, 0, 1]) addLock(kHead, 0.215, 0x3a2822, [[s * 0.2, 0.5, 0.8], [s * 0.32, 0.42, 0.92], [s * 0.4 + 0.08, 0.27, 0.97]], 0.13);
  // Orange cap with a rounded visor
  put(kHead, new THREE.SphereGeometry(0.238, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), 0xfb923c, [0, 0.03, -0.01], { rot: [-0.12, 0, 0], outline: 1 });
  put(kHead, plate((s) => {
    s.moveTo(-0.17, 0);
    s.bezierCurveTo(-0.19, 0.13, -0.1, 0.22, 0, 0.22);
    s.bezierCurveTo(0.1, 0.22, 0.19, 0.13, 0.17, 0);
    s.quadraticCurveTo(0, 0.09, -0.17, 0);
  }, 0.022, 12), 0xf2604f, [0, 0.085, 0.145], { rot: [Math.PI / 2 - 0.12, 0, 0], outline: 1 });
  put(kHead, smallBall, 0xf2604f, [0, 0.268, -0.04], { scale: 0.05, castShadow: false });

  const kArmHold = makeArm({ sleeve: tee, skin: kidSkin, len: 0.27, r: 0.05 });
  kArmHold.position.set(-0.165, 0.66, 0.02);
  kArmHold.rotation.z = -1.0;
  kid.add(kArmHold);
  const kArmR = makeArm({ sleeve: tee, skin: kidSkin, len: 0.27, r: 0.05 });
  kArmR.position.set(0.17, 0.66, 0);
  kid.add(kArmR);

  finishRig(mom, [mLegL, mLegR, mArmL]);
  finishRig(kid, [kLegL, kLegR, kArmR]);
  const indicator = makeDiamondIndicator(0x88e5d0, 2.15);
  pair.add(indicator);
  return { group: pair, mom, kid, mLegL, mLegR, mArmL, kLegL, kLegR, kArmR, indicator };
}

// 4 & 5. Pedagang — Bang Udin at Warung Buah & Ibu Tini at Kios Bunga
function buildVendor(variant = 'fruit') {
  const g = new THREE.Group();
  const isFruit = variant === 'fruit';
  const skin = isFruit ? 0xe9b383 : 0xf4c49c;
  const shirt = isFruit ? 0xfff6e2 : 0xffd05c;
  const apron = isFruit ? 0x3f9a68 : 0xf0718c;
  const hair = isFruit ? 0x33241e : 0x5a382b;

  for (const s of [-1, 1]) addLeg(g, s * 0.115, { hipY: 0.5, pants: isFruit ? 0x50586e : 0x5d8570, shoe: isFruit ? 0x6b4330 : 0xc9694c, r: 0.09 });
  put(g, lathe([[0.001, 0.42], [0.2, 0.44], [0.265, 0.58], [0.27, 0.76], [0.25, 0.94], [0.19, 1.06], [0.09, 1.12]], 28), shirt, [0, 0, 0], O);
  // Apron wrapped around the front, with neck strap, pocket and waist tie
  put(g, new THREE.LatheGeometry([[0.29, 0.34], [0.3, 0.4], [0.284, 0.58], [0.288, 0.72], [0.268, 0.92]].map(([r, y]) => new THREE.Vector2(r, y)), 20, -0.75, 1.5), new THREE.MeshToonMaterial({ color: apron, side: THREE.DoubleSide, gradientMap: getToonGradient() }), [0, 0, 0]);
  put(g, new THREE.TorusGeometry(0.285, 0.02, 7, 32), new THREE.Color(apron).offsetHSL(0, 0, -0.1), [0, 0.66, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
  for (const s of [-1, 1]) put(g, tube([[s * 0.15, 0.91, 0.222], [s * 0.13, 1.05, 0.15], [s * 0.09, 1.1, 0.02]], 0.017), apron, [0, 0, 0], { castShadow: false });
  put(g, softBox(0.24, 0.12, 0.03, 0.015), 0xfff6e2, [0, 0.54, 0.292], O);
  if (isFruit) {
    put(g, ball, 0xe23f3f, [0, 0.545, 0.314], { scale: [0.07, 0.066, 0.02], castShadow: false });
    put(g, ball, 0x5fae5f, [0.018, 0.587, 0.314], { scale: [0.04, 0.018, 0.012], rot: [0, 0, 0.5], castShadow: false });
  } else {
    for (let i = 0; i < 5; i++) put(g, ball, 0xff8fae, [Math.cos(i * 1.257) * 0.027, 0.54 + Math.sin(i * 1.257) * 0.027, 0.312], { scale: [0.036, 0.036, 0.012], castShadow: false });
    put(g, ball, 0xffd84d, [0, 0.54, 0.318], { scale: [0.03, 0.03, 0.014], castShadow: false });
  }

  const headG = addHead(g, 1.38, 0.28, skin, hair, { smile: 1.2 });
  if (isFruit) {
    // Knotted red bandana over messy hair, plus a friendly moustache
    for (const x of [-0.45, -0.1, 0.3]) addLock(headG, 0.28, hair, [[x * 0.5, 0.95, 0.4], [x, 0.76, 0.76], [x * 1.3 + 0.08, 0.5, 0.88]], 0.2);
    put(headG, lathe([[0.27, 0.13], [0.305, 0.14], [0.292, 0.205], [0.255, 0.215]], 34), 0xe8503e, [0, 0, -0.01], { rot: [-0.12, 0, 0], outline: 1 });
    for (const s of [-1, 1]) {
      put(headG, taper([[0, 0.13, -0.29], [s * 0.07, 0.09, -0.36], [s * 0.1, -0.01, -0.38]], 0.032, 0.02), 0xe8503e, [0, 0, 0], O);
      put(headG, taper([[0, -0.067, 0.283], [s * 0.045, -0.075, 0.28], [s * 0.09, -0.058, 0.265]], 0.02, 0.006), hair, [0, 0, 0], { castShadow: false });
    }
  } else {
    // Sun bonnet crowned with fresh flowers, braids over the shoulders
    for (const s of [-1, 1]) {
      addLock(headG, 0.28, hair, [[s * 0.05, 0.98, 0.35], [s * 0.5, 0.72, 0.7], [s * 0.9, 0.2, 0.45]], 0.24);
      for (let i = 0; i < 5; i++) put(headG, ball, hair, [s * (0.27 - i * 0.012), -0.08 - i * 0.065, 0.05 + i * 0.03], { scale: 0.1 - i * 0.007, outline: 1 });
      put(headG, smallBall, 0xf0718c, [s * 0.215, -0.395, 0.19], { scale: 0.075, outline: 1 });
    }
    put(headG, lathe([[0.25, 0.14], [0.47, 0.11], [0.495, 0.125], [0.47, 0.145], [0.31, 0.19], [0.295, 0.3], [0.22, 0.38], [0.001, 0.41]], 38), 0xf4d98a, [0, 0, 0], O);
    for (const r of [0.44, 0.38]) put(headG, new THREE.TorusGeometry(r, 0.005, 5, 40), 0xd3ab55, [0, 0.147 + (0.47 - r) * 0.27, 0], { rot: [Math.PI / 2, 0, 0], castShadow: false });
    [0xff7b9c, 0xffffff, 0xb892ff, 0xff9f68, 0xffffff].forEach((c, i) => {
      const a = 0.35 + i * 0.42;
      const p = [Math.cos(a) * 0.325, 0.215, Math.sin(a) * 0.325];
      for (let k = 0; k < 5; k++) put(headG, smallBall, c, [p[0] + Math.cos(k * 1.257) * 0.028 * -Math.sin(a), p[1] + Math.sin(k * 1.257) * 0.028, p[2] + Math.cos(k * 1.257) * 0.028 * Math.cos(a)], { scale: 0.046, castShadow: false });
      put(headG, smallBall, 0xffd84d, [p[0] * 1.06, p[1], p[2] * 1.06], { scale: 0.034, castShadow: false });
    });
  }

  const waveArm = makeArm({ sleeve: shirt, skin, r: 0.07 });
  waveArm.position.set(-0.28, 0.97, 0);
  g.add(waveArm);
  const otherArm = makeArm({ sleeve: shirt, skin, len: 0.36, r: 0.07, bend: 0.18 });
  otherArm.position.set(0.28, 0.97, 0.02);
  g.add(otherArm);

  finishRig(g, [headG, waveArm]);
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
        return 'Halo Shaheen! Jelajahi perumahan, jalan tikus, Taman Kenanga, sungai kecil, Bukit Pandang, hingga Hutan Rindang untuk mencatat 8 jenis serangga unik. Dua yang paling pemalu bersembunyi di dalam gang-gang Kampung Seribu Gang dan pedalaman Hutan Purba! Ayunkan jaring untuk menangkapnya, dan berjalan pelan agar serangga langka tidak kabur.';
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
      for (const npc of npcs) npc.rig.group.visible = sphericalAngle(playerDir, npc.dir) * PLANET_RADIUS < 34;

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
