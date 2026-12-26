import * as THREE from 'three';
import { createRng, shadeByHeight, getToonGradient } from './utils.js?v=20';
import { ball, dot, softBox, lathe, tube, taper, put, signTexture } from './shapes.js?v=20';
import { KAMPUNG, PURBA } from './denseAreas.js?v=20';

// Everything crowding the kampung and the old forest. `kit` lends the shared builders from props.js.

const cube = new THREE.BoxGeometry(1, 1, 1);
const pole = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const glass = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });

// Stepped, flat-shaded tile courses on a square (hip) roof
const hipRoof = (() => {
  const pts = [[0.01, -0.03]];
  const courses = 5;
  for (let i = 0; i < courses; i++) {
    const r = 1 - i / courses;
    pts.push([r + 0.03, i / courses - 0.03], [r + 0.03, i / courses + 0.03], [r - 1 / courses + 0.004, (i + 1) / courses + 0.02]);
  }
  const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * Math.SQRT2, y)), 4);
  geo.rotateY(Math.PI / 4);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  // Dark lip under each course so the tile rows read from the high camera
  const { position, normal } = flat.attributes;
  const tone = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 3) {
    const lip = Math.abs(normal.getY(i)) < 0.2 || normal.getY(i) < 0;
    for (let k = 0; k < 3; k++) {
      const y = position.getY(i + k) * courses;
      tone.fill(lip ? 0.62 : 0.88 + (y - Math.floor(y + 0.05)) * 0.2, (i + k) * 3, (i + k) * 3 + 3);
    }
  }
  flat.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  return flat;
})();
const plaster = shadeByHeight(new THREE.BoxGeometry(1, 1, 1, 1, 2, 1), 0.84, 1.03);

function gableRoof(g, w, d, h, color, y, tint) {
  const slope = Math.hypot(d / 2, h);
  const angle = Math.atan2(h, d / 2);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5;
      put(g, cube, tint(color, k % 2 ? 0.025 : -0.02), [0, y + h * t + 0.03, s * (d / 2) * (1 - t)],
        { rot: [s * (angle + 0.1), 0, 0], scale: [w, 0.09, (slope / 5) * 1.25], outline: k === 0 ? 1 : 0 });
    }
  }
  const gable = new THREE.CylinderGeometry(1, 1, w * 0.86, 3, 1);
  gable.rotateX(-Math.PI / 2).rotateZ(0).rotateY(Math.PI / 2);
  put(g, gable, tint(color, 0.16), [0, y + h / 3, 0], { scale: [1, h / 1.5, (d * 0.94) / Math.sqrt(3)] });
  put(g, cube, tint(color, 0.07), [0, y + h + 0.06, 0], { scale: [w + 0.08, 0.13, 0.2], outline: 1 });
}

const WALL_COLORS = [0xfff1d8, 0xffe0cc, 0xdff0e2, 0xe3ecf7, 0xfbe7ae, 0xf3dff0, 0xffffff];
const ROOF_COLORS = [0xd2644c, 0x4f8aa0, 0xd9923f, 0x5b9873, 0x8a6b99, 0xb8553f];
const ACCENTS = [0x4ea699, 0xe3a857, 0xd96b52, 0x5c80bc, 0x7aa874];

// Compact kampung house, finished on all four sides because footpaths run all around it
function buildKampungHouse(kit, rng, size, index) {
  const g = new THREE.Group();
  const { tinted } = kit;
  const wall = WALL_COLORS[index % WALL_COLORS.length];
  const roof = ROOF_COLORS[(index * 5 + 2) % ROOF_COLORS.length];
  const accent = ACCENTS[index % ACCENTS.length];
  const wood = 0x7b563c;
  const w = size - 0.24;
  const h = index % 4 === 1 ? 2.75 : 1.85 + rng() * 0.3;

  put(g, softBox(size, 0.5, size, 0.06), 0xb9b0a4, [0, 0.02, 0], { outline: 1 });
  put(g, plaster, wall, [0, 0.2 + h / 2, 0], { scale: [w, h, w], outline: 1 });
  put(g, cube, accent, [0, 0.4, 0], { scale: [w + 0.03, 0.34, w + 0.03], castShadow: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cube, tinted(wood, 0.1), [sx * w * 0.485, 0.2 + h / 2, sz * w * 0.485], { scale: [0.13, h, 0.13], castShadow: false });
  put(g, cube, tinted(wood, 0.1), [0, h + 0.13, 0], { scale: [w + 0.08, 0.13, w + 0.08], castShadow: false });

  const windowAt = (x, y, z, ry, box) => {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.y = ry;
    g.add(s);
    put(s, softBox(0.62, 0.66, 0.08, 0.03), wood, [0, 0, 0], { outline: 1 });
    put(s, cube, glass, [0, 0, 0.03], { scale: [0.46, 0.5, 0.05], castShadow: false });
    put(s, cube, wood, [0, 0, 0.06], { scale: [0.04, 0.5, 0.03], castShadow: false });
    put(s, cube, wood, [0, 0.02, 0.06], { scale: [0.46, 0.04, 0.03], castShadow: false });
    for (const k of [-1, 1]) put(s, cube, accent, [k * 0.42, 0, 0.03], { scale: [0.2, 0.64, 0.05], castShadow: false });
    if (!box) return;
    put(s, cube, 0xb86b4b, [0, -0.42, 0.12], { scale: [0.7, 0.16, 0.2], outline: 1 });
    for (let i = 0; i < 3; i++) kit.addFlower(s, [0xff7b89, 0xffd166, 0xff9fc0, 0xffffff][(i + index) % 4], [-0.2 + i * 0.2, -0.28, 0.13], 0.8, 1);
  };
  const face = w / 2 + 0.02;
  // Door side
  put(g, softBox(0.9, 0.16, 0.24, 0.04), 0xcfc6b8, [0, 0.2, face + 0.08], { outline: 1 });
  put(g, softBox(0.86, 1.36, 0.1, 0.03), tinted(wood, 0.12), [0, 0.92, face], { outline: 1 });
  put(g, softBox(0.66, 1.22, 0.12, 0.03), accent, [0, 0.88, face + 0.02]);
  put(g, cube, glass, [0, 1.24, face + 0.085], { scale: [0.4, 0.24, 0.02], castShadow: false });
  put(g, dot, 0xf5c84f, [0.22, 0.86, face + 0.11], { scale: 0.1, castShadow: false });
  for (let i = 0; i < 5; i++) put(g, cube, i % 2 ? 0xfff6e4 : accent, [-0.44 + i * 0.22, 1.76, face + 0.2], { scale: [0.22, 0.05, 0.46], rot: [0.4, 0, 0], castShadow: false });
  windowAt(face, 1.18, 0, Math.PI / 2, index % 2 === 0);
  windowAt(-face, 1.18, 0, -Math.PI / 2, index % 3 === 0);
  windowAt(0, 1.18, -face, Math.PI, index % 2 === 1);
  if (h > 2.5) for (const [x, z, r] of [[0, face, 0], [face, 0, Math.PI / 2], [-face, 0, -Math.PI / 2], [0, -face, Math.PI]]) windowAt(x, 2.28, z, r, false);

  const top = h + 0.18;
  const kind = index % 3;
  if (kind === 0) {
    put(g, hipRoof, roof, [0, top, 0], { scale: [size * 0.6, 1.25, size * 0.6], outline: 1 });
    put(g, ball, tinted(roof, 0.08), [0, top + 1.3, 0], { scale: 0.22, outline: 1 });
  } else if (kind === 1) {
    gableRoof(g, size * 1.12, size * 1.2, 1.1, roof, top, tinted);
    put(g, softBox(0.36, 0.9, 0.36, 0.03), 0xc67a60, [size * 0.28, top + 0.85, -size * 0.18], { outline: 1 });
    put(g, softBox(0.46, 0.1, 0.46, 0.03), 0xa96350, [size * 0.28, top + 1.32, -size * 0.18], { outline: 1 });
  } else {
    // Joglo: a steep crown rising out of a wide skirt
    put(g, hipRoof, roof, [0, top, 0], { scale: [size * 0.62, 0.62, size * 0.62], outline: 1 });
    put(g, cube, tinted(wood, 0.08), [0, top + 0.5, 0], { scale: [size * 0.56, 0.3, size * 0.56] });
    put(g, hipRoof, tinted(roof, 0.03), [0, top + 0.6, 0], { scale: [size * 0.36, 1.05, size * 0.36], outline: 1 });
  }
  return g;
}

function buildWaterTower(kit) {
  const g = new THREE.Group();
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.62, 0.62]) put(g, pole, 0x86614a, [sx, 1.1, sz], { scale: [0.16, 2.3, 0.16], outline: 1 });
  for (const s of [-1, 1]) {
    put(g, cube, 0x9b7152, [0, 1.0, s * 0.62], { scale: [1.75, 0.1, 0.08], rot: [0, 0, s * 0.7], castShadow: false });
    put(g, cube, 0x9b7152, [s * 0.62, 1.0, 0], { scale: [0.08, 0.1, 1.75], rot: [s * 0.7, 0, 0], castShadow: false });
  }
  put(g, softBox(1.8, 0.14, 1.8, 0.04), 0x9b7152, [0, 2.25, 0], { outline: 1 });
  put(g, shadeByHeight(lathe([[0.02, 0], [0.74, 0], [0.8, 0.5], [0.74, 1.05], [0.02, 1.05]], 16), 0.82, 1.05), 0xf08a4b, [0, 2.32, 0], { outline: 1 });
  for (const y of [2.5, 3.15]) put(g, lathe([[0.795, 0], [0.815, 0.04], [0.795, 0.08]], 16), 0xfff1d8, [0, y, 0], { castShadow: false });
  put(g, lathe([[0.02, 0], [0.86, 0], [0.02, 0.45]], 12), 0x4f8aa0, [0, 3.37, 0], { outline: 1 });
  for (const [x, z] of [[-0.5, 0.45], [0.5, 0.5], [0, -0.55]]) kit.addPottedPlant(g, x, 0, z, 1.2, 0xffd166);
  put(g, softBox(2.0, 0.24, 2.0, 0.05), 0xb9b0a4, [0, 0, 0], { outline: 1 });
  return g;
}

// Raised vegetable plot behind low bamboo rails, with a small fruit tree
function buildGardenPlot(kit, rng, size) {
  const g = new THREE.Group();
  put(g, softBox(size, 0.5, size, 0.08), 0x9a6c45, [0, 0.04, 0], { outline: 1 });
  put(g, softBox(size - 0.22, 0.1, size - 0.22, 0.03), 0x6f4a33, [0, 0.27, 0], { castShadow: false });
  const e = size / 2 - 0.08;
  for (const s of [-1, 1]) {
    for (const y of [0.62, 0.88]) {
      put(g, cube, 0xd8b66a, [0, y, s * e], { scale: [size, 0.07, 0.07], castShadow: false });
      put(g, cube, 0xd8b66a, [s * e, y, 0], { scale: [0.07, 0.07, size], castShadow: false });
    }
    for (const t of [-1, 0, 1]) {
      put(g, pole, 0xc79f55, [t * e, 0.62, s * e], { scale: [0.12, 0.85, 0.12], outline: 1 });
      if (t === 0) put(g, pole, 0xc79f55, [s * e, 0.62, 0], { scale: [0.12, 0.85, 0.12], outline: 1 });
    }
  }
  const tree = kit.buildCanopyTree(rng, ['green', 'autumn', 'blossom'][Math.floor(rng() * 3)]);
  tree.scale.setScalar(0.72);
  tree.position.y = 0.25;
  g.add(tree);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 0.76;
    const z = Math.sin(a) * 0.76;
    if (i % 2) put(g, lathe([[0.02, 0], [0.16, 0.04], [0.2, 0.14], [0.12, 0.24], [0.02, 0.26]], 8), i % 4 === 1 ? 0xf08a3c : 0x7cc05e, [x, 0.3, z], { outline: 1 });
    else kit.addFlower(g, 0xffd166, [x, 0.55, z], 1.3, 0);
  }
  return g;
}

function buildHayStack(kit) {
  const g = new THREE.Group();
  put(g, softBox(2.1, 0.22, 2.1, 0.04), 0xa87c52, [0, 0.02, 0], { outline: 1 });
  const straw = shadeByHeight(lathe([[0.02, 0], [0.98, 0], [1.02, 0.6], [0.88, 1.25], [0.5, 1.8], [0.08, 2.15], [0.01, 2.2]], 12), 0.8, 1.08);
  put(g, straw, 0xf0cc62, [0, 0.1, 0], { outline: 1 });
  for (const [r, y] of [[1.035, 0.62], [0.9, 1.3], [0.53, 1.84]]) put(g, lathe([[r - 0.02, 0], [r + 0.03, 0.05], [r - 0.03, 0.1]], 12), 0xc99a3c, [0, y, 0], { castShadow: false });
  put(g, pole, 0x86614a, [0, 1.35, 0], { scale: [0.1, 2.3, 0.1] });
  kit.addWoodenCrate(g, 0.72, 0.1, 0.78, 0.46, 0.3);
  return g;
}

function buildWell() {
  const g = new THREE.Group();
  put(g, shadeByHeight(lathe([[1.05, 0], [1.05, 0.7], [1.12, 0.74], [1.12, 0.86], [0.8, 0.86], [0.8, 0.3], [0.01, 0.3]], 18), 0.8, 1.05), 0xbfb6aa, [0, -0.05, 0], { outline: 1 });
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4;
    put(g, dot, i % 3 ? 0xa79e92 : 0xd3cbbf, [Math.cos(a) * 1.05, 0.12 + (i % 4) * 0.16, Math.sin(a) * 1.05], { scale: [0.34, 0.17, 0.34], castShadow: false });
  }
  put(g, new THREE.CylinderGeometry(0.8, 0.8, 0.04, 18), new THREE.MeshBasicMaterial({ color: 0x48b5c4 }), [0, 0.5, 0], { castShadow: false });
  for (const s of [-1, 1]) put(g, pole, 0x86614a, [s * 0.95, 1.3, 0], { scale: [0.15, 1.9, 0.15], outline: 1 });
  put(g, pole, 0xa87c52, [0, 1.85, 0], { scale: [0.13, 2.0, 0.13], rot: [0, 0, Math.PI / 2], outline: 1 });
  put(g, pole, 0xe8dcc0, [0.05, 1.3, 0], { scale: [0.035, 1.1, 0.035], castShadow: false });
  put(g, lathe([[0.02, 0], [0.16, 0], [0.21, 0.3], [0.18, 0.3]], 10), 0x9b7152, [0.05, 0.62, 0], { outline: 1 });
  put(g, hipRoof, 0xd2644c, [0, 2.2, 0], { scale: [1.4, 0.9, 1.0], outline: 1 });
  return g;
}

function buildAncientTree(kit) {
  const g = new THREE.Group();
  const bark = 0x7a5640;
  const trunk = shadeByHeight(lathe([[1.5, -0.4], [1.12, 0.1], [0.9, 0.8], [0.8, 2.0], [0.86, 3.2], [0.6, 4.2]], 16), 0.7, 1.06);
  put(g, trunk, bark, [0, 0, 0], { outline: 1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const reach = 1.9 + (i % 3) * 0.18;
    put(g, taper([[c * 0.7, 0.95, s * 0.7], [c * 1.2, 0.35, s * 1.2], [c * reach, -0.15, s * reach]], 0.36, 0.1, { segments: 6, sides: 7 }), kit.tinted(bark, (i % 2) * 0.03), [0, 0, 0], { outline: 1 });
  }
  // A small arched door for whoever lives inside
  put(g, softBox(0.86, 1.3, 0.2, 0.09), 0x5b3d2c, [0, 0.65, 0.93], { rot: [-0.12, 0, 0], outline: 1 });
  put(g, softBox(0.62, 1.08, 0.2, 0.08), 0xc9614a, [0, 0.6, 0.98], { rot: [-0.12, 0, 0] });
  put(g, dot, 0xf5c84f, [0.2, 0.6, 1.1], { scale: 0.11, castShadow: false });
  put(g, ball, glass, [0, 1.95, 0.74], { scale: [0.46, 0.5, 0.16], outline: 1, castShadow: false });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.5;
    put(g, taper([[0, 3.2, 0], [Math.cos(a) * 1.3, 4.3, Math.sin(a) * 1.3], [Math.cos(a) * 2.5, 5.0, Math.sin(a) * 2.5]], 0.4, 0.13, { segments: 6, sides: 7 }), bark);
  }
  const crown = [[0, 6.7, 0, 4.2], [2.3, 5.5, 0.6, 3.0], [-2.1, 5.6, 1.0, 3.1], [0.5, 5.5, -2.3, 3.0], [-1.5, 5.9, -1.6, 2.8], [0.8, 5.4, 2.3, 2.8]];
  crown.forEach(([x, y, z, s], i) => {
    const puff = kit.leafPuffs[i % 3];
    const color = kit.tinted(0x5fae58, (i % 3 - 1) * 0.03);
    put(g, puff.mass, color, [x, y, z], { scale: [s, s * 0.8, s], rot: [0, i, 0], outline: 1 });
    put(g, puff.leaves, kit.tinted(0x78c566, (i % 2) * 0.03), [x, y, z], { scale: [s, s * 0.8, s], rot: [0, i, 0], castShadow: false });
    put(g, puff.leaves, 0x8fd46f, [x, y + 0.03, z], { scale: [s * 1.01, s * 0.81, s * 1.01], rot: [0, i + 2, 0], castShadow: false });
  });
  // Hanging lanterns
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.2;
    const x = Math.cos(a) * 2.5;
    const z = Math.sin(a) * 2.5;
    const y = 2.7 + (i % 2) * 0.45;
    put(g, pole, 0x5b3d2c, [x, y + 1.0, z], { scale: [0.03, 1.7, 0.03], castShadow: false });
    put(g, ball, new THREE.MeshBasicMaterial({ color: 0xffe08a }), [x, y, z], { scale: [0.34, 0.4, 0.34], outline: 1, castShadow: false });
    put(g, lathe([[0.01, 0.16], [0.2, 0.05], [0.12, 0]], 8), 0x5b3d2c, [x, y + 0.14, z], { castShadow: false });
  }
  return g;
}

// Low bamboo fence closing the gap between two neighbours
function buildBambooFence(kit, length) {
  const g = new THREE.Group();
  const n = Math.max(3, Math.round(length / 0.2));
  for (let i = 0; i < n; i++) {
    const h = 1.0 + ((i * 7) % 5) * 0.06;
    put(g, pole, kit.tinted(0xd9bb70, ((i * 3) % 4 - 1.5) * 0.03), [-length / 2 + (i + 0.5) * (length / n), h / 2 - 0.12, 0], { scale: [0.15, h, 0.15], outline: 1 });
  }
  for (const y of [0.32, 0.72]) put(g, cube, 0xa87c46, [0, y, 0.09], { scale: [length, 0.08, 0.05], castShadow: false });
  return g;
}

function addLaundry(g, span) {
  for (const s of [-1, 1]) put(g, pole, 0x86614a, [(s * span) / 2, 0.95, 0], { scale: [0.07, 2.1, 0.07], outline: 1 });
  put(g, tube([[-span / 2, 1.92, 0], [0, 1.76, 0], [span / 2, 1.92, 0]], 0.014, { segments: 6, sides: 4 }), 0xf4ead8, [0, 0, 0], { castShadow: false });
  const colors = [0xffffff, 0x7fb8d6, 0xf2a65a, 0xf286b0];
  for (let i = 0; i < 3; i++) put(g, softBox(0.32, 0.4 + (i % 2) * 0.12, 0.03, 0.012), colors[(i + Math.round(span * 7)) % 4], [(i - 1) * span * 0.27, 1.58, 0], { outline: 1 });
}

function buildSignpost(kit, lines) {
  const g = new THREE.Group();
  put(g, pole, 0x7a5640, [0, 0.75, 0], { scale: [0.15, 1.8, 0.15], outline: 1 });
  put(g, softBox(1.5, 0.62, 0.1, 0.05), 0x7a5640, [0, 1.35, 0.1], { outline: 1 });
  const face = new THREE.MeshToonMaterial({ map: signTexture(lines, { w: 512, h: 196 }), gradientMap: getToonGradient() });
  put(g, new THREE.PlaneGeometry(1.36, 0.5), face, [0, 1.35, 0.156], { castShadow: false });
  kit.addFlower(g, 0xff9fc0, [0.3, 0.2, 0.15], 1.1, 1);
  return g;
}

// Drops circles of the wanted size into the free space beside the paths, never on them
function createPacker(area, rng, heartRadius) {
  const placed = [{ x: 0, z: 0, r: heartRadius }];
  const room = (x, z) => {
    let free = Math.min(area.nearestLane(x, z).d - area.laneHalf, area.edgeAt(x, z) + 0.8 - Math.hypot(x, z));
    for (const p of placed) free = Math.min(free, Math.hypot(x - p.x, z - p.z) - p.r);
    return free;
  };
  // `hug`: how far from the path's edge an item may stand (houses and big trees line the way)
  const pack = (tries, sizeOf, gap, hug, build) => {
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * area.radius * 1.1;
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      const r = sizeOf();
      if (room(x, z) < r + gap) continue;
      const near = area.nearestLane(x, z);
      if (near.d - area.laneHalf - r > hug) continue;
      placed.push({ x, z, r });
      build(x, z, r, Math.atan2(near.x - x, near.z - z));
    }
  };
  return { placed, pack };
}

export function buildDenseAreas(parent, kit, registerObstacle) {
  const rng = createRng(60417);
  const placer = (area) => (group, x, z, yaw = 0, lift = -0.06) => kit.placeOnPlanet(group, parent, area.toDir(x, z), { radiusOffset: lift, forwardHint: area.axisZ, yaw });
  const solid = (area, x, z, r, label) => registerObstacle(area.toDir(x, z), r, label);
  const signAt = (area, lines) => {
    // Beside the path of every way in, readable for someone arriving
    for (const node of area.nodes.filter((n) => n.entry)) {
      const len = Math.hypot(node.x, node.z);
      const ox = node.x / len;
      const oz = node.z / len;
      const x = node.x + ox * 1.2 + oz * 1.75;
      const z = node.z + oz * 1.2 - ox * 1.75;
      placer(area)(buildSignpost(kit, lines), x, z, Math.atan2(ox, oz));
      solid(area, x, z, 0.2, 'sign');
    }
  };

  // --- KAMPUNG SERIBU GANG: houses first, then whatever a kampung fills its corners with ---
  {
    const area = KAMPUNG;
    const place = placer(area);
    const { placed, pack } = createPacker(area, rng, 1.9);
    const houses = [];
    place(buildWell(), 0, 0, 0.4);
    solid(area, 0, 0, 1.15, 'well');
    pack(9000, () => (houses.length < 14 ? 1.55 : 1.24) + rng() * 0.12, 0.05, houses.length < 14 ? 0.5 : 4, (x, z, r, yaw) => {
      const size = r / 0.6;
      place(buildKampungHouse(kit, rng, size, houses.length), x, z, yaw + (rng() - 0.5) * 0.5, -0.1);
      solid(area, x, z, r, 'house');
      houses.push({ x, z, r });
    });
    let extra = 0;
    pack(1500, () => 0.95 + rng() * 0.2, 0.02, 4, (x, z, r, yaw) => {
      const kind = extra++ % 4;
      const g = kind === 0 ? buildWaterTower(kit) : kind === 1 ? buildHayStack(kit) : buildGardenPlot(kit, rng, 1.9);
      g.scale.setScalar(r / 1.2);
      place(g, x, z, yaw, -0.08);
      solid(area, x, z, r * 0.92, 'yard');
    });
    let trees = 0;
    pack(2600, () => 0.48 + rng() * 0.12, 0.0, 4, (x, z, r) => {
      const tree = kit.buildCanopyTree(rng, ['green', 'blossom', 'autumn', 'green'][trees++ % 4]);
      tree.scale.setScalar(0.62 + rng() * 0.2);
      place(tree, x, z, rng() * 6);
      solid(area, x, z, r * 0.8, 'tree');
    });
    pack(1600, () => 0.34 + rng() * 0.08, 0.02, 0.35, (x, z, r, yaw) => {
      const g = new THREE.Group();
      const pick = rng();
      if (pick < 0.3) kit.addWoodenCrate(g, 0, 0, 0, 0.5, 0);
      else kit.addPottedPlant(g, 0, 0, 0, 1.15 + rng() * 0.3, [0xff8fab, 0xffd166, 0xffffff, null][Math.floor(rng() * 4)]);
      place(g, x, z, yaw);
      solid(area, x, z, r * 0.85, 'clutter');
    });
    // Neighbours close the slit between their houses with bamboo, or hang the washing there
    houses.forEach((a, i) => {
      for (const b of houses.slice(i + 1)) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const gap = d - a.r - b.r;
        if (gap < 0.45 || gap > 2.6) continue;
        const mx = a.x + (dx / d) * (a.r + gap / 2);
        const mz = a.z + (dz / d) * (a.r + gap / 2);
        const clear = area.nearestLane(mx, mz).d > area.laneHalf + 0.25 + gap * 0.3
          && !placed.some((p) => p !== a && Math.hypot(p.x - mx, p.z - mz) < p.r + 0.25 && p.r < 1.29);
        if (!clear) continue;
        const g = buildBambooFence(kit, gap + 0.3);
        if (gap > 1.2) addLaundry(g, gap);
        place(g, mx, mz, Math.atan2(-dz, dx));
        for (let k = 0; k < 3; k++) solid(area, mx + (dx / d) * (k - 1) * gap * 0.33, mz + (dz / d) * (k - 1) * gap * 0.33, 0.2, 'fence');
      }
    });
    signAt(area, ['KAMPUNG', 'SERIBU GANG']);
  }

  // --- HUTAN PURBA: trunks and boulders shoulder to shoulder around an ancient tree ---
  {
    const area = PURBA;
    const place = placer(area);
    const { pack } = createPacker(area, rng, 2.3);
    place(buildAncientTree(kit), 0, 0, 0.6, -0.1);
    solid(area, 0, 0, 1.75, 'ancient_tree');
    let trees = 0;
    pack(9000, () => 0.64 + rng() * 0.26, -0.02, 5, (x, z, r) => {
      const broad = trees++ % 4 === 0;
      const tree = broad ? kit.buildCanopyTree(rng, trees % 8 === 1 ? 'autumn' : 'green') : kit.buildPineTree(rng);
      tree.scale.setScalar((broad ? 0.82 : 0.92) * (0.72 + r * 0.42));
      place(tree, x, z, rng() * 6);
      solid(area, x, z, r * 0.62, 'tree');
    });
    pack(3600, () => 0.42 + rng() * 0.2, -0.04, 1.6, (x, z, r) => {
      if (rng() < 0.4) {
        const { group, radius } = kit.buildBoulder(rng);
        group.scale.setScalar((r * 0.95) / radius);
        place(group, x, z, rng() * 6, -0.08);
      } else {
        const bush = kit.buildTrimmedBush(rng, rng() < 0.3);
        bush.scale.setScalar(r * 1.25);
        place(bush, x, z, rng() * 6, -0.04);
      }
      solid(area, x, z, r * 0.85, 'undergrowth');
    });
    pack(420, () => 0.24, 0, 0.25, (x, z) => {
      const m = kit.buildMushroom(rng);
      m.scale.setScalar(0.65 + rng() * 0.3);
      place(m, x, z, rng() * 6, 0);
    });
    signAt(area, ['HUTAN', 'PURBA']);
  }
}
