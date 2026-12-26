import * as THREE from 'three';
import {
  createRng,
  latLonToDir,
  sphericalAngle,
  orientObjectOnSphere,
  createToonMaterial,
  getToonGradient,
  noise3D,
  shadeByHeight,
  bakeStaticMeshes,
} from './utils.js?v=20';
import { ball, smallBall, dot, softBox, lathe, tube, taper, plate, put, signTexture } from './shapes.js?v=20';
import {
  LANDMARKS,
  BRIDGES,
  BRIDGE_INFO,
  STREAM_SAMPLES,
  WATER_RADIUS,
  PLANET_RADIUS,
  getTerrainRadius,
  getWalkableRadius,
  getBiomeInfo,
  isOnBridge,
  isNearBridgeApproach,
} from './planet.js?v=20';
import { getAreaWeight } from './denseAreas.js?v=20';
import { buildDenseAreas } from './denseProps.js?v=20';

export function placeOnPlanet(group, parent, dir, {
  radiusOffset = 0,
  forwardHint = null,
  yaw = 0,
  scale = 1,
} = {}) {
  const unitDir = dir.clone().normalize();
  const r = getTerrainRadius(unitDir) + radiusOffset;
  group.position.copy(unitDir).multiplyScalar(r);
  orientObjectOnSphere(group, unitDir, forwardHint);
  if (yaw !== 0) group.rotateY(yaw);
  if (scale !== 1) group.scale.setScalar(scale);
  parent.add(group);
  return { dir: unitDir, radius: r };
}

// Fine decoration (tile tints, leaf angles...) draws from its own stream so it never
// shifts the main layout rng that decides where trees, rocks and paths go.
const detail = createRng(31337);

const matCache = new Map();
function toon(color) {
  const hex = new THREE.Color(color).getHex();
  if (!matCache.has(hex)) matCache.set(hex, createToonMaterial(hex));
  return matCache.get(hex);
}
function tinted(color, dl, dh = 0) {
  return toon(new THREE.Color(color).offsetHSL(dh, 0, dl));
}

const post = shadeByHeight(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), 0.82, 1.06);
const log12 = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const cube = new THREE.BoxGeometry(1, 1, 1);

// --- FOLIAGE GEOMETRY (built once, reused by every tree) ---

// Appends one folded, two-sided leaf/petal lying along `forward`, facing `up`
function pushLeaf(out, base, forward, up, length, width, tone, fold = 0.18, twoSided = true) {
  const side = new THREE.Vector3().crossVectors(up, forward).normalize();
  const mid = base.clone().addScaledVector(forward, length * 0.52);
  const tip = base.clone().addScaledVector(forward, length);
  const l = mid.clone().addScaledVector(side, width * 0.5).addScaledVector(up, width * fold);
  const r = mid.clone().addScaledVector(side, -width * 0.5).addScaledVector(up, width * fold);
  const start = out.pos.length / 3;
  for (const p of [base, l, tip, r]) {
    out.pos.push(p.x, p.y, p.z);
    out.nor.push(up.x, up.y, up.z);
  }
  out.col.push(tone * 0.84, tone * 0.84, tone * 0.84);
  for (let i = 0; i < 3; i++) out.col.push(tone, tone, tone);
  out.idx.push(start, start + 2, start + 1, start, start + 3, start + 2); // seen from `up`
  if (twoSided) out.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
}
const newLeafBuffer = () => ({ pos: [], nor: [], col: [], idx: [] });
function toLeafGeometry(out) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  geo.setIndex(out.idx);
  return geo;
}

// Lumpy leaf mass (keeps the sphere's normals for soft painted shading) + leaves breaking its surface
const leafPuffs = [0, 1, 2].map((variant) => {
  const geo = new THREE.SphereGeometry(0.5, 13, 9);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  const lump = (v) => 1 + noise3D(v.x * 6 + variant * 9.1, v.y * 6, v.z * 6) * 0.11;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.multiplyScalar(lump(p));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  shadeByHeight(geo, 0.66, 1.12);

  const out = newLeafBuffer();
  for (let i = 0; i < 58; i++) {
    const y = 1 - ((i + 0.5) / 58) * 1.75;
    const a = i * 2.39996 + variant;
    const ring = Math.sqrt(1 - y * y);
    const n = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
    const down = new THREE.Vector3(detail() - 0.5, -0.8, detail() - 0.5);
    down.addScaledVector(n, -down.dot(n)).normalize().addScaledVector(n, 0.3).normalize();
    const base = n.clone().multiplyScalar(0.5 * lump(n.clone().multiplyScalar(0.5)) - 0.004);
    pushLeaf(out, base, down, n, 0.13 + detail() * 0.05, 0.075, 0.86 + y * 0.26 + detail() * 0.16, 0.18, false);
  }
  return { mass: geo, leaves: toLeafGeometry(out) };
});

// One pine tier: a drooping skirt with a zig-zag needle hem and a closed underside
const pineTiers = [0, 1].map((variant) => {
  const teeth = 13;
  const seg = teeth * 2;
  const pos = [];
  const col = [];
  const idx = [];
  const rings = [
    [0.02, 0.5, 1.16], [0.34, 0.12, 1.0], [0.7, -0.24, 0.88], [1.0, -0.5, 0.78], [0.5, -0.36, 0.5],
  ];
  rings.forEach(([r, y, tone], k) => {
    for (let i = 0; i <= seg; i++) {
      const s = i % seg;
      const tooth = s % 2 === 0;
      const jitter = 1 + Math.sin(s * 2.3 + variant * 4) * 0.05;
      const hem = k === 3 ? (tooth ? 1.05 : 0.8) : (k === 2 && !tooth ? 0.94 : 1);
      const a = (s / seg) * Math.PI * 2 + k * 0.03;
      pos.push(Math.cos(a) * r * hem * jitter, y + (k === 3 ? (tooth ? -0.05 : 0.06) : 0), Math.sin(a) * r * hem * jitter);
      const t = tone * (k === 3 && tooth ? 1.3 : 1);
      col.push(t, t, t);
    }
  });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < seg; i++) {
      const a = k * (seg + 1) + i;
      const b = a + seg + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
});

const trunkGeo = shadeByHeight(lathe([[0.62, -0.5], [0.44, -0.4], [0.36, -0.2], [0.31, 0.2], [0.28, 0.5]], 14), 0.74, 1.05);

const flowerGeos = [[8, 0.16, 0.085, 0.1], [5, 0.17, 0.16, 0.25], [6, 0.18, 0.12, 0.5]].map(([n, len, wid, lift]) => {
  const out = newLeafBuffer();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const fwd = new THREE.Vector3(Math.cos(a), lift, Math.sin(a)).normalize();
    const up = new THREE.Vector3(-Math.cos(a) * lift, 1, -Math.sin(a) * lift).normalize();
    pushLeaf(out, fwd.clone().multiplyScalar(0.015), fwd, up, len, wid, 1.02 + (i % 2) * 0.1, 0.1);
  }
  return toLeafGeometry(out);
});
const stemLeafGeo = (() => {
  const out = newLeafBuffer();
  for (const s of [-1, 1]) {
    const fwd = new THREE.Vector3(s, 0.9, s * 0.4).normalize();
    pushLeaf(out, new THREE.Vector3(0, 0.04, 0), fwd, new THREE.Vector3(-s * 0.9, 1, 0).normalize(), 0.2, 0.07, 1);
  }
  return toLeafGeometry(out);
})();

function addFlower(parent, petal, [x, y, z], scale = 1, type = 0) {
  put(parent, flowerGeos[type], petal, [x, y, z], { scale, rot: [0.16, detail() * 6, 0], castShadow: false });
  put(parent, dot, 0xffd84d, [x, y + 0.025 * scale, z], { scale: [0.085 * scale, 0.06 * scale, 0.085 * scale], castShadow: false });
}

function addPottedPlant(parent, x, y, z, s = 1, bloom = null) {
  put(parent, lathe([[0.1, 0], [0.13, 0.02], [0.18, 0.24], [0.21, 0.24], [0.21, 0.31], [0.16, 0.31], [0.15, 0.26]], 14), 0xc96f4e, [x, y, z], { scale: s, outline: 1 });
  const puff = leafPuffs[Math.floor(detail() * 3)];
  put(parent, puff.mass, 0x57a858, [x, y + 0.46 * s, z], { scale: 0.48 * s, outline: 1 });
  put(parent, puff.leaves, 0x74c265, [x, y + 0.46 * s, z], { scale: 0.48 * s, castShadow: false });
  if (bloom) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + 0.4;
      addFlower(parent, bloom, [x + Math.cos(a) * 0.17 * s, y + (0.62 + (i % 2) * 0.06) * s, z + Math.sin(a) * 0.17 * s], 0.75 * s, 1);
    }
  }
}

// --- ROOFS ---
// Tiles are only ever seen from outside: drop the faces hidden against the roof
function dropHiddenFaces(geo) {
  const { position, normal } = geo.attributes;
  const keep = [];
  for (let i = 0; i < position.count; i += 3) {
    if (normal.getZ(i) > -0.5 && normal.getY(i) < 0.9) keep.push(i, i + 1, i + 2);
  }
  geo.setIndex(keep);
  return geo;
}
const tileGeo = shadeByHeight(dropHiddenFaces(plate((s) => {
  s.moveTo(-0.5, 0.62);
  s.lineTo(-0.5, -0.2);
  s.quadraticCurveTo(-0.46, -0.5, 0, -0.52);
  s.quadraticCurveTo(0.46, -0.5, 0.5, -0.2);
  s.lineTo(0.5, 0.62);
}, 0.16, 2)), 1.1, 0.72);

// Four-sided roof laid with overlapping rounded clay tiles and ridge caps on the hips
function buildTiledRoof(parent, halfW, halfD, height, color, y) {
  const shell = new THREE.ConeGeometry(Math.SQRT2, height, 4, 1);
  shell.rotateY(Math.PI / 4);
  put(parent, shell, tinted(color, -0.09), [0, y + height / 2, 0], { scale: [halfW, 1, halfD], outline: 1 });
  const rows = 7;
  for (let sideIdx = 0; sideIdx < 4; sideIdx++) {
    const alongX = sideIdx % 2 === 0;
    const run = alongX ? halfD : halfW;
    const span = alongX ? halfW : halfD;
    const slope = Math.hypot(run, height);
    const rowLen = slope / rows;
    const face = new THREE.Group();
    face.position.y = y;
    face.rotation.y = (sideIdx * Math.PI) / 2;
    parent.add(face);
    for (let k = 0; k < rows; k++) {
      const t = (k + 0.45) / rows;
      const half = span * (1 - t);
      const n = Math.max(1, Math.round((half * 2) / 0.34));
      const w = (half * 2) / n;
      for (let i = 0; i < n; i++) {
        put(face, tileGeo, tinted(color, (detail() - 0.45) * 0.09, (detail() - 0.5) * 0.014),
          [-half + w * (i + 0.5), height * t + 0.035, run * (1 - t) + 0.035],
          { rot: [-Math.atan2(run, height) - 0.1, 0, 0], scale: [w * 0.97, rowLen * 1.1, 0.34], castShadow: false });
      }
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      put(parent, taper([[sx * halfW * 1.02, y - 0.01, sz * halfD * 1.02], [sx * halfW * 0.5, y + height * 0.5 + 0.04, sz * halfD * 0.5], [0, y + height + 0.05, 0]], 0.085, 0.07, { segments: 7, sides: 7 }),
        tinted(color, 0.03), [0, 0, 0], { castShadow: false });
    }
  }
  put(parent, ball, tinted(color, 0.05), [0, y + height + 0.08, 0], { scale: 0.28, outline: 1 });
}

// Round roof in stepped shingle courses
function steppedCone(radius, height, courses, sides) {
  const pts = [[0.02, 0], [radius * 0.96, 0]];
  for (let i = 0; i < courses; i++) {
    const r0 = radius * (1 - i / courses);
    const r1 = radius * (1 - (i + 1) / courses);
    pts.push([r0 + 0.05, height * (i / courses) - 0.02], [r1 + 0.03, height * ((i + 0.96) / courses)]);
  }
  pts.push([0.001, height]);
  return shadeByHeight(lathe(pts, sides), 0.86, 1.08);
}

// Cozy stylized houses (single-story cottages, 2-story townhouses & terrace houses)
const glassMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
const glassGeo = shadeByHeight(new THREE.BoxGeometry(0.42, 0.46, 0.06), 0.86, 1.04);
const glassShineMat = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });

function buildHouse(style) {
  const g = new THREE.Group();
  const {
    w = 2.4, h = 2.0, d = 2.2,
    stories = 1,
    wallColor = 0xfef3e2,
    roofColor = 0xd96b52,
    trimColor = 0x7b563c,
    awningColor = 0x5ca4a9,
    hasChimney = true,
    isMuseum = false,
    flatRoof = false,
  } = style;

  const totalH = stories === 2 ? h * 1.62 : h;
  const wallTop = totalH + 0.35;
  const front = d * 0.5;
  const trim = toon(trimColor);
  const trimLight = tinted(trimColor, 0.12);

  // Fieldstone plinth so houses sit snugly on the curved ground
  put(g, softBox(w + 0.28, 0.78, d + 0.28, 0.07), 0xb9b0a4, [0, 0.04, 0], { outline: 1 });
  for (let i = 0; i < 18; i++) {
    const onX = i % 2 === 0;
    const s = i % 4 < 2 ? 1 : -1;
    const u = detail() - 0.5;
    const size = 0.2 + detail() * 0.16;
    const pos = onX ? [u * w, 0.16 + detail() * 0.18, s * (d * 0.5 + 0.13)] : [s * (w * 0.5 + 0.13), 0.16 + detail() * 0.18, u * d];
    put(g, smallBall, tinted(0xb9b0a4, (detail() - 0.6) * 0.14), pos, { scale: onX ? [size, size * 0.62, 0.09] : [0.09, size * 0.62, size], castShadow: false });
  }

  // Walls with a soft bottom shade, timber corners and beams
  put(g, shadeByHeight(new THREE.BoxGeometry(w, totalH, d), 0.86, 1.02), wallColor, [0, totalH * 0.5 + 0.35, 0], { outline: 1 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      put(g, softBox(0.15, totalH, 0.15, 0.03), trimLight, [sx * (w * 0.5 - 0.03), totalH * 0.5 + 0.35, sz * (d * 0.5 - 0.03)], { castShadow: false });
    }
  }
  const beams = stories === 2 ? [wallTop - 0.1, 0.35 + h * 0.98] : [wallTop - 0.1];
  for (const y of beams) {
    put(g, softBox(w + 0.1, 0.14, d + 0.1, 0.03), trimLight, [0, y, 0], { castShadow: false });
  }
  // A few exposed bricks where the plaster has worn away
  for (const [bx, by, sx] of [[0.34, 0.62, 1], [0.42, 0.72, 1], [-0.38, wallTop - 0.42, -1], [-0.3, wallTop - 0.52, -1]]) {
    put(g, softBox(0.2, 0.09, 0.04, 0.02), 0xd59a78, [bx * w, by + 0.02, front + 0.005], { castShadow: false });
    put(g, softBox(0.04, 0.09, 0.2, 0.02), 0xd59a78, [sx * (w * 0.5 + 0.005), by, bx * d * 0.8], { castShadow: false });
  }

  if (flatRoof) {
    // Terraced roof garden behind a coped parapet
    const top = wallTop + 0.22;
    put(g, softBox(w + 0.2, 0.3, d + 0.2, 0.05), roofColor, [0, wallTop + 0.1, 0], { outline: 1 });
    put(g, softBox(w + 0.3, 0.09, d + 0.3, 0.035), tinted(roofColor, 0.09), [0, top + 0.05, 0], { outline: 1 });
    put(g, softBox(w - 0.12, 0.04, d - 0.12, 0.01), 0xdac7a6, [0, top + 0.1, 0], { castShadow: false });
    addPottedPlant(g, w * 0.28, top + 0.1, d * 0.24, 1.1, 0xff8fab);
    addPottedPlant(g, w * 0.04, top + 0.1, d * 0.3, 0.8);
    addPottedPlant(g, -w * 0.32, top + 0.1, -d * 0.26, 1.2, 0xffd166);
    // Laundry line
    for (const sx of [-1, 1]) put(g, post, trim, [sx * w * 0.36, top + 0.5, -d * 0.02], { scale: [0.05, 0.85, 0.05] });
    put(g, tube([[-w * 0.36, top + 0.86, 0], [0, top + 0.78, 0], [w * 0.36, top + 0.86, 0]], 0.012, { sides: 4 }), 0xf4ead8, [0, 0, -d * 0.02], { castShadow: false });
    [0xf7f3ea, 0x7fb8d6, 0xf2a65a].forEach((c, i) => put(g, softBox(0.3, 0.36, 0.03, 0.02), c, [(i - 1) * 0.4, top + 0.6, -d * 0.02], { outline: 1 }));
  } else {
    const roofH = stories === 2 ? 1.35 : 1.42;
    buildTiledRoof(g, w * 0.63, d * 0.63, roofH, roofColor, wallTop - 0.05);
  }

  // Front steps, panelled door in a frame, brass knob
  put(g, softBox(1.1, 0.16, 0.42, 0.04), 0xcfc6b8, [0, 0.2, front + 0.32], { outline: 1 });
  put(g, softBox(0.9, 0.16, 0.26, 0.04), 0xdad2c5, [0, 0.33, front + 0.24], { outline: 1 });
  put(g, softBox(0.84, 1.3, 0.1, 0.04), trimLight, [0, 1.0, front + 0.02], { outline: 1 });
  put(g, softBox(0.64, 1.16, 0.12, 0.03), trim, [0, 0.96, front + 0.04]);
  for (const px of [-0.15, 0.15]) {
    put(g, softBox(0.22, 0.42, 0.04, 0.02), tinted(trimColor, 0.06), [px, 0.7, front + 0.1], { castShadow: false });
    put(g, softBox(0.22, 0.3, 0.04, 0.02), glassMat, [px, 1.24, front + 0.1], { castShadow: false });
  }
  put(g, smallBall, 0xf5c84f, [0.24, 0.96, front + 0.13], { scale: 0.09, castShadow: false });

  // Striped cloth awning with a scalloped edge
  const awn = new THREE.Group();
  awn.position.set(0, 1.78, front + 0.02);
  awn.rotation.x = 0.42;
  g.add(awn);
  for (let i = 0; i < 6; i++) {
    const c = i % 2 === 0 ? awningColor : 0xfff6e4;
    const x = -0.5 + i * 0.2;
    put(awn, softBox(0.2, 0.05, 0.62, 0.02), c, [x, 0, 0.31]);
    put(awn, log12, c, [x, -0.03, 0.61], { rot: [Math.PI / 2, 0, 0], scale: [0.2, 0.035, 0.2], castShadow: false });
  }

  // Windows: frame, glowing panes, cross bars, sill and coloured shutters
  const addWindow = (x, y, z, rotY = 0, shutters = true) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    g.add(wg);
    put(wg, softBox(0.56, 0.6, 0.08, 0.03), trim, [0, 0, 0], { outline: 1 });
    put(wg, glassGeo, glassMat, [0, 0, 0.025], { castShadow: false });
    put(wg, cube, glassShineMat, [-0.1, 0.1, 0.06], { scale: [0.035, 0.2, 0.004], rot: [0, 0, -0.5], castShadow: false });
    put(wg, cube, trim, [0, 0, 0.055], { scale: [0.035, 0.48, 0.03], castShadow: false });
    put(wg, cube, trim, [0, 0.02, 0.055], { scale: [0.44, 0.035, 0.03], castShadow: false });
    put(wg, softBox(0.68, 0.07, 0.16, 0.02), trimLight, [0, -0.33, 0.05], { castShadow: false });
    if (shutters) {
      for (const s of [-1, 1]) {
        put(wg, softBox(0.17, 0.58, 0.05, 0.02), awningColor, [s * 0.375, 0, 0.03], { castShadow: false });
        for (let k = 0; k < 4; k++) put(wg, cube, tinted(awningColor, -0.07), [s * 0.375, -0.19 + k * 0.125, 0.058], { scale: [0.11, 0.025, 0.012], castShadow: false });
      }
    }
  };
  const wx = w * 0.5 - 0.42;
  addWindow(-wx - 0.02, 1.4, front + 0.02, 0, false);
  addWindow(wx + 0.02, 1.4, front + 0.02, 0, false);
  addWindow(w * 0.5 + 0.02, 1.4, 0, Math.PI / 2);
  addWindow(-w * 0.5 - 0.02, 1.4, 0, -Math.PI / 2);
  addWindow(0, 1.4, -front - 0.02, Math.PI);

  if (stories === 2) {
    addWindow(-w * 0.24, 2.92, front + 0.02);
    addWindow(w * 0.24, 2.92, front + 0.02);
    addWindow(w * 0.5 + 0.02, 2.8, 0, Math.PI / 2);
    addWindow(-w * 0.5 - 0.02, 2.8, 0, -Math.PI / 2);
    addWindow(0, 2.8, -front - 0.02, Math.PI);
    // Balcony with turned balusters
    const bw = w * 0.86;
    put(g, softBox(bw, 0.1, 0.5, 0.03), trim, [0, 2.26, front + 0.24], { outline: 1 });
    put(g, softBox(bw, 0.07, 0.08, 0.02), trimLight, [0, 2.58, front + 0.45], { outline: 1 });
    for (let i = 0; i <= 8; i++) put(g, post, trimLight, [-bw * 0.47 + (i / 8) * bw * 0.94, 2.43, front + 0.45], { scale: [0.045, 0.26, 0.045], castShadow: false });
  }

  // Window boxes spilling over with flowers
  for (const s of [-1, 1]) {
    const x = s * (wx + 0.02);
    put(g, softBox(0.58, 0.16, 0.2, 0.03), 0xb86b4b, [x, 1.0, front + 0.16], { outline: 1 });
    for (let i = 0; i < 4; i++) {
      const fx = x - 0.21 + i * 0.14;
      put(g, stemLeafGeo, 0x5fae56, [fx, 1.05, front + 0.17], { scale: 0.7, rot: [0, i * 1.7, 0], castShadow: false });
      addFlower(g, [0xff7b89, 0xffd166, 0xfff1e6, 0xff9fc0][(i + (s > 0 ? 2 : 0)) % 4], [fx, 1.16 + (i % 2) * 0.05, front + 0.18], 0.68, 1);
    }
  }

  if (hasChimney && !flatRoof) {
    const cx = w * 0.26;
    const cz = -d * 0.15;
    const base = totalH + 0.55;
    put(g, softBox(0.4, 1.1, 0.4, 0.03), 0xc67a60, [cx, base + 0.45, cz], { outline: 1 });
    for (let k = 0; k < 4; k++) {
      put(g, cube, 0xe0a88c, [cx, base + 0.28 + k * 0.2, cz], { scale: [0.412, 0.018, 0.412], castShadow: false });
    }
    put(g, softBox(0.52, 0.1, 0.52, 0.03), 0xa96350, [cx, base + 1.02, cz], { outline: 1 });
    put(g, post, 0x7d4a3e, [cx, base + 1.12, cz], { scale: [0.24, 0.16, 0.24] });
  }

  if (isMuseum) {
    const sign = new THREE.Group();
    sign.position.set(0, wallTop + 0.14, front + 0.62);
    g.add(sign);
    put(sign, softBox(1.9, 0.72, 0.1, 0.05), trim, [0, 0, 0], { outline: 1 });
    const face = new THREE.MeshToonMaterial({ map: signTexture(['MUSEUM', 'SERANGGA'], { h: 190 }), gradientMap: getToonGradient() });
    put(sign, new THREE.PlaneGeometry(1.76, 0.6), face, [0, 0, 0.056], { castShadow: false });
    for (const sx of [-0.7, 0.7]) put(sign, cube, trim, [sx, 0, -0.24], { scale: [0.07, 0.07, 0.5] });
  }

  return g;
}

// Market vendor stall (Kios Pedagang Buah / Kios Bunga)
function buildMarketStall(type = 'fruit') {
  const g = new THREE.Group();
  const isFruit = type === 'fruit';
  const wood = 0x8c5e3c;
  const lightWood = 0xc99a66;

  put(g, softBox(2.1, 0.8, 0.98, 0.04), wood, [0, 0.42, 0], { outline: 1 });
  for (let i = 0; i < 8; i++) {
    put(g, softBox(0.235, 0.74, 0.05, 0.02), tinted(wood, 0.03 + (i % 3) * 0.025), [-0.9 + i * 0.257, 0.43, 0.5], { castShadow: false });
  }
  put(g, softBox(2.34, 0.12, 1.24, 0.04), lightWood, [0, 0.92, 0], { outline: 1 });

  for (const sx of [-0.98, 0.98]) {
    for (const sz of [-0.46, 0.46]) {
      put(g, post, wood, [sx, 1.22, sz], { scale: [0.11, 2.45, 0.11], outline: 1 });
    }
  }

  // Striped canopy with a scalloped valance
  const colA = isFruit ? 0xe2513f : 0x4fa889;
  const canopy = new THREE.Group();
  canopy.position.set(0, 2.44, 0.08);
  canopy.rotation.x = 0.16;
  g.add(canopy);
  for (let i = 0; i < 9; i++) {
    const c = i % 2 === 0 ? colA : 0xfff8e8;
    const x = -1.12 + i * 0.28;
    put(canopy, softBox(0.28, 0.07, 1.7, 0.02), c, [x, 0, 0], { outline: 1 });
    put(canopy, log12, c, [x, -0.05, 0.85], { rot: [Math.PI / 2, 0, 0], scale: [0.28, 0.04, 0.3], castShadow: false });
  }

  const sign = new THREE.MeshToonMaterial({
    map: signTexture([isFruit ? 'BUAH & SAYUR' : 'KIOS BUNGA'], { w: 512, h: 120, bg: isFruit ? '#fff0c9' : '#ffeaf1' }),
    gradientMap: getToonGradient(),
  });
  put(g, softBox(1.5, 0.38, 0.06, 0.03), wood, [0, 0.46, 0.56], { outline: 1 });
  put(g, new THREE.PlaneGeometry(1.42, 0.32), sign, [0, 0.46, 0.594], { castShadow: false });

  const addCrate = (x, y, z, s = 1) => {
    put(g, softBox(0.52 * s, 0.05, 0.52 * s, 0.01), tinted(lightWood, -0.1), [x, y + 0.03, z], { castShadow: false });
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        put(g, softBox(0.58 * s, 0.09, 0.04, 0.015), tinted(lightWood, k * 0.03), [x, y + 0.07 + k * 0.11, z + side * 0.27 * s], { outline: 1 });
        put(g, softBox(0.04, 0.09, 0.58 * s, 0.015), tinted(lightWood, k * 0.03), [x + side * 0.27 * s, y + 0.07 + k * 0.11, z], { castShadow: false });
      }
    }
  };

  if (isFruit) {
    [[-0.7, 0xff9a2e, 1], [0, 0xe23f3f, 0.94], [0.7, 0x5fb84f, 1.12]].forEach(([cx, color, squash]) => {
      addCrate(cx, 0.98, 0.12);
      for (let k = 0; k < 13; k++) {
        const top = k >= 9;
        const fx = top ? ((k - 9) % 2) * 0.17 - 0.085 : ((k % 3) - 1) * 0.165;
        const fz = top ? Math.floor((k - 9) / 2) * 0.17 - 0.085 : (Math.floor(k / 3) - 1) * 0.165;
        const y = top ? 1.3 : 1.19;
        put(g, ball, tinted(color, (detail() - 0.5) * 0.08), [cx + fx, y, 0.12 + fz], { scale: [0.18, 0.18 * squash, 0.18], castShadow: false });
        put(g, cube, 0x55703a, [cx + fx, y + 0.095, 0.12 + fz], { scale: [0.014, 0.04, 0.014], rot: [0, 0, 0.3], castShadow: false });
      }
    });
    addCrate(1.42, 0, 0.15);
    for (let k = 0; k < 5; k++) {
      // Carrots poking out of the floor crate
      put(g, taper([[0, 0, 0], [0.02, 0.2, 0], [0, 0.36, 0]], 0.02, 0.07), 0xf5862f, [1.28 + k * 0.07, 0.06, 0.1 + (k % 2) * 0.12], { rot: [0, 0, (k - 2) * -0.12], castShadow: false });
      put(g, stemLeafGeo, 0x5fae56, [1.27 + k * 0.08, 0.4, 0.1 + (k % 2) * 0.12], { rot: [0, k, 0], castShadow: false });
    }
  } else {
    [0xff6f93, 0xffd04a, 0xa97bff, 0x5fb6f5, 0xff935a].forEach((c, i) => {
      const x = -0.84 + i * 0.42;
      const z = 0.16 + (i % 2) * 0.12;
      put(g, lathe([[0.09, 0], [0.12, 0.02], [0.155, 0.22], [0.175, 0.22], [0.175, 0.27], [0.13, 0.27]], 14), i % 2 ? 0xe8dcc6 : 0xc97355, [x, 0.98, z], { outline: 1 });
      const puff = leafPuffs[i % 3];
      put(g, puff.mass, 0x57a858, [x, 1.32, z], { scale: 0.3, castShadow: false });
      for (let k = 0; k < 7; k++) {
        const a = k * 0.898;
        const r = k === 6 ? 0 : 0.13;
        addFlower(g, c, [x + Math.cos(a) * r, 1.45 + (k === 6 ? 0.07 : 0), z + Math.sin(a) * r], 0.78, i % 3);
      }
    });
    addPottedPlant(g, 1.42, 0, 0.1, 1.3, 0xff8fab);
    addPottedPlant(g, -1.42, 0, 0.3, 1.0, 0xb892ff);
  }

  addLantern(g, -0.92, 1.98, 0.68, 0.72);
  return g;
}

// Glazed lantern: cap, glowing glass and cage. Returns the glowing part.
const lampGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe07a });
function addLantern(parent, x, y, z, s = 1, frame = 0x3f3c4e) {
  const bulb = put(parent, lathe([[0.09, -0.14], [0.13, -0.1], [0.15, 0.08], [0.1, 0.14]], 8), lampGlassMat, [x, y, z], { scale: s, castShadow: false });
  put(parent, lathe([[0.2, 0], [0.19, 0.03], [0.07, 0.13], [0.03, 0.17], [0.001, 0.2]], 8), frame, [x, y + 0.13 * s, z], { scale: s, outline: 1 });
  put(parent, post, frame, [x, y - 0.16 * s, z], { scale: [0.22 * s, 0.05 * s, 0.22 * s], castShadow: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    put(parent, cube, frame, [x + Math.cos(a) * 0.145 * s, y, z + Math.sin(a) * 0.145 * s], { scale: [0.022 * s, 0.3 * s, 0.022 * s], castShadow: false });
  }
  return bulb;
}

function buildParkBench() {
  const g = new THREE.Group();
  const wood = 0xb27d50;
  for (let i = 0; i < 4; i++) put(g, softBox(1.65, 0.07, 0.125, 0.025), tinted(wood, (i % 2) * 0.035), [0, 0.5, -0.2 + i * 0.145], { outline: 1 });
  for (let i = 0; i < 3; i++) put(g, softBox(1.65, 0.12, 0.06, 0.025), tinted(wood, (i % 2) * 0.035), [0, 0.68 + i * 0.155, -0.27 - i * 0.03], { rot: [-0.16, 0, 0], outline: 1 });
  for (const sx of [-0.68, 0.68]) {
    put(g, tube([[sx, 0, 0.28], [sx, 0.3, 0.2], [sx, 0.45, 0.24]], 0.035), 0x3d4152, [0, 0, 0], { outline: 1 });
    put(g, tube([[sx, 0, -0.32], [sx, 0.35, -0.24], [sx, 0.62, -0.29], [sx, 1.04, -0.38]], 0.035), 0x3d4152, [0, 0, 0], { outline: 1 });
    put(g, tube([[sx, 0.7, -0.3], [sx, 0.76, 0.02], [sx, 0.7, 0.24], [sx, 0.48, 0.25]], 0.03), 0x3d4152, [0, 0, 0], { outline: 1 });
  }
  return g;
}

// Garden gazebo for Taman Kenanga
function buildParkGazebo() {
  const g = new THREE.Group();
  put(g, lathe([[0.01, 0.32], [1.76, 0.32], [1.8, 0.28], [1.8, 0.16], [1.98, 0.14], [2.0, 0.08], [2.0, -0.12]].reverse(), 32), 0xe6dcc8, [0, 0, 0], { outline: 1 });
  put(g, log12, 0xd8b58c, [0, 0.325, 0], { scale: [3.1, 0.03, 3.1], castShadow: false });
  for (let i = -5; i <= 5; i++) {
    put(g, cube, 0xbd946a, [i * 0.27, 0.342, 0], { scale: [0.02, 0.008, Math.sqrt(1.5 ** 2 - (i * 0.27) ** 2) * 2], castShadow: false });
  }
  const white = 0xfffaf0;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 1.45;
    const z = Math.sin(a) * 1.45;
    put(g, lathe([[0.14, 0], [0.14, 0.1], [0.085, 0.16], [0.075, 1.1], [0.085, 1.95], [0.14, 2.04], [0.14, 2.14]], 12), white, [x, 0.32, z], { outline: 1 });
    // Railing between posts, leaving one side open as the entrance
    if (i !== 1) {
      const b = a + Math.PI / 3;
      const rail = new THREE.Group();
      rail.position.set((x + Math.cos(b) * 1.45) / 2, 0, (z + Math.sin(b) * 1.45) / 2);
      rail.rotation.y = -(a + Math.PI / 6) + Math.PI / 2;
      g.add(rail);
      put(rail, softBox(1.32, 0.07, 0.08, 0.02), white, [0, 0.98, 0], { outline: 1 });
      put(rail, softBox(1.32, 0.05, 0.06, 0.02), white, [0, 0.5, 0], { castShadow: false });
      for (let k = -3; k <= 3; k++) put(rail, post, white, [k * 0.18, 0.74, 0], { scale: [0.045, 0.46, 0.045], castShadow: false });
    }
  }
  put(g, steppedCone(2.2, 1.25, 7, 32), 0x4f9f7f, [0, 2.46, 0], { outline: 1 });
  put(g, lathe([[0.14, 0], [0.18, 0.08], [0.07, 0.16], [0.13, 0.28], [0.001, 0.46]], 14), 0xf3c550, [0, 3.66, 0], { outline: 1 });

  // Climbing blossoms along the eaves
  const blooms = [0xff8fae, 0xffdf6b, 0xffffff, 0xffa9c4];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const y = 2.4 + Math.sin(i * 2.1) * 0.08;
    const p = [Math.cos(a) * 2.06, y, Math.sin(a) * 2.06];
    put(g, leafPuffs[i % 3].mass, 0x61ad5b, p, { scale: 0.34 + (i % 3) * 0.05, castShadow: false });
    addFlower(g, blooms[i % 4], [p[0] * 1.06, y + 0.12, p[2] * 1.06], 1.2, 1);
  }
  return g;
}

// Jalan Tikus archway with festive bunting overhead
function buildAlleyBuntingArch() {
  const g = new THREE.Group();
  const wood = 0x7c573c;
  for (const sx of [-1.22, 1.22]) {
    put(g, post, wood, [sx, 1.28, 0], { scale: [0.15, 2.65, 0.15], outline: 1 });
    put(g, ball, 0xf3c550, [sx, 2.66, 0], { scale: 0.2, outline: 1 });
    put(g, log12, 0xb9b0a4, [sx, 0.06, 0], { scale: [0.34, 0.22, 0.34], outline: 1 });
  }
  const colors = [0xf2604f, 0xffce54, 0x5fc477, 0x55b2d1, 0xf286b0, 0xffffff, 0x9d85e0];
  const sag = (x) => 2.5 - (1 - (x / 1.22) ** 2) * 0.3;
  put(g, tube([-1.22, -0.6, 0, 0.6, 1.22].map((x) => [x, sag(x), 0]), 0.014, { segments: 14, sides: 5 }), 0xf6ecd8, [0, 0, 0], { castShadow: false });
  const flag = plate((s) => { s.moveTo(-0.13, 0); s.lineTo(0.13, 0); s.lineTo(0, -0.32); }, 0.02, 1);
  for (let i = 0; i < 7; i++) {
    const x = -0.96 + i * 0.32;
    put(g, flag, colors[i], [x, sag(x), 0], { rot: [0.12 * (i % 2 ? 1 : -1), 0, -x * 0.22], outline: 1 });
  }
  return g;
}

const picketGeo = plate((s) => { s.moveTo(-0.055, 0); s.lineTo(-0.055, 0.68); s.lineTo(0, 0.78); s.lineTo(0.055, 0.68); s.lineTo(0.055, 0); }, 0.05, 1);
function buildPicketFence(segments = 4) {
  const g = new THREE.Group();
  const white = 0xfffaf0;
  const totalW = segments * 0.45;
  for (const y of [0.55, 0.25]) put(g, softBox(totalW + 0.1, 0.07, 0.05, 0.015), white, [0, y, -0.04], { castShadow: false });
  const n = segments * 2;
  for (let i = 0; i <= n; i++) put(g, picketGeo, white, [-totalW * 0.5 + (i / n) * totalW, 0, 0], { outline: 1 });
  return g;
}

function addWoodenCrate(g, x, y, z, s, yaw = 0) {
  const crate = new THREE.Group();
  crate.position.set(x, y, z);
  crate.rotation.y = yaw;
  g.add(crate);
  put(crate, softBox(s, s * 0.92, s, 0.02), 0xc18d59, [0, s * 0.46, 0], { outline: 1 });
  for (const [rx, ry] of [[0, 0], [0, Math.PI / 2], [0, Math.PI], [0, -Math.PI / 2]]) {
    const face = new THREE.Group();
    face.rotation.set(rx, ry, 0);
    crate.add(face);
    for (const ly of [0.08, 0.84]) put(face, cube, 0xa06f42, [0, s * ly, s * 0.5], { scale: [s * 0.98, s * 0.13, 0.03], castShadow: false });
    put(face, cube, 0xa06f42, [0, s * 0.46, s * 0.5], { scale: [s * 0.95, s * 0.11, 0.025], rot: [0, 0, 0.66], castShadow: false });
  }
}

function buildAlleyClutter(rng) {
  const g = new THREE.Group();
  addWoodenCrate(g, 0, 0, 0, 0.54);
  if (rng() > 0.4) addPottedPlant(g, 0.5, 0, 0.1, 1, 0xff8fab);
  else addWoodenCrate(g, 0.04, 0.5, 0, 0.38, 0.4);
  return g;
}

function buildTrimmedBush(rng, flowering = false) {
  const g = new THREE.Group();
  const s = 0.65 + rng() * 0.45;
  const col = rng() > 0.5 ? 0x5cb05c : 0x4b9c57;
  const lobes = [[0, 0.4, 0, 1.15], [0.38, 0.3, 0.1, 0.8], [-0.36, 0.28, 0.06, 0.78]];
  lobes.forEach(([x, y, z, k], i) => {
    const puff = leafPuffs[i];
    put(g, puff.mass, tinted(col, (i - 1) * 0.015), [x * s, y * s, z * s], { scale: s * k, outline: 1 });
    put(g, puff.leaves, tinted(col, 0.07), [x * s, y * s, z * s], { scale: s * k, castShadow: false });
  });
  if (flowering) {
    const fCol = rng() > 0.5 ? 0xff8fae : 0xffdb4f;
    for (let i = 0; i < 4; i++) rng(); // keep the layout stream aligned
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 0.16 + (i % 3) * 0.17;
      addFlower(g, fCol, [Math.cos(a) * s * r, s * (1.0 - r * 0.62), Math.sin(a) * s * r], 0.95, 1);
    }
  }
  return g;
}

// Layered pine tree for Hutan Rindang
function buildPineTree(rng) {
  const g = new THREE.Group();
  const hScale = 0.82 + rng() * 0.78;
  const trunkH = 1.65 * hScale;
  put(g, trunkGeo, 0x80583f, [0, trunkH * 0.5 - 0.12, 0], { scale: [0.82, trunkH, 0.82], outline: 1 });

  const greens = [0x2f7d5c, 0x3a8a60, 0x2b6e53, 0x479a60];
  const baseGreen = greens[Math.floor(rng() * greens.length)];
  const tiers = [];
  for (let i = 0; i < 3; i++) tiers.push([0.86 + rng() * 0.24, rng() * Math.PI]);
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const [wide, yaw] = tiers[i % 3];
    const rad = (1.62 - t * 0.92) * wide;
    const ch = (1.5 - t * 0.28) * hScale;
    put(g, pineTiers[i % 2], tinted(baseGreen, t * 0.06), [0, trunkH * 0.72 + i * 0.68 * hScale, 0],
      { scale: [rad, ch, rad], rot: [0, yaw + i, 0], outline: 1 });
  }
  return g;
}

// Fluffy canopy tree (green, autumn gold, or soft pink blossom for Taman Kenanga)
function buildCanopyTree(rng, mode = 'green') {
  const g = new THREE.Group();
  const hScale = 0.85 + rng() * 0.5;
  const trunkH = 1.95 * hScale;
  put(g, trunkGeo, 0x86614a, [0, trunkH * 0.5 - 0.12, 0], { scale: [0.9, trunkH, 0.9], outline: 1 });
  for (const [bx, bz] of [[0.6, 0.3], [-0.58, 0.26], [0.15, -0.6]]) {
    put(g, taper([[0, trunkH * 0.6, 0], [bx * 0.5, trunkH * 0.85, bz * 0.5], [bx, trunkH * 1.08, bz]], 0.12, 0.06, { segments: 5, sides: 7 }), 0x86614a, [0, 0, 0], { castShadow: false });
  }

  const palettes = {
    green: [0x5aa857, 0x6fbd5c, 0x4a9856, 0x7fcb66],
    autumn: [0xefa53e, 0xe87a43, 0xe3bd42],
    blossom: [0xffadc7, 0xffc0d4, 0xf994b5],
  };
  const palette = palettes[mode] || palettes.green;
  const mainCol = palette[Math.floor(rng() * palette.length)];

  const puffs = [
    [0, trunkH + 0.55, 0, 1.32],
    [0.72, trunkH + 0.15, 0.38, 0.94],
    [-0.70, trunkH + 0.2, 0.34, 0.90],
    [0.2, trunkH + 0.24, -0.74, 0.96],
    [-0.32, trunkH + 0.88, -0.22, 0.84],
  ];
  puffs.forEach(([x, y, z, s], idx) => {
    const size = s * 1.88 * (0.88 + rng() * 0.2);
    const puff = leafPuffs[idx % 3];
    const yaw = idx * 1.3;
    put(g, puff.mass, tinted(mainCol, (idx % 3 - 1) * 0.02), [x, y, z], { scale: size, rot: [0, yaw, 0], outline: 1 });
    put(g, puff.leaves, tinted(mainCol, mode === 'blossom' ? 0.05 : 0.06), [x, y, z], { scale: size, rot: [0, yaw, 0], castShadow: false });
  });
  return g;
}

// Timber lookout deck, brass telescope and pennant on Bukit Pandang
function buildLookoutPavilion() {
  const g = new THREE.Group();
  const wood = 0xab7a4e;
  const darkWood = 0x744e32;
  const brass = 0xecbc48;

  put(g, log12, darkWood, [0, 0.08, 0], { scale: [3.76, 0.3, 3.76], outline: 1 });
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.28;
    const len = Math.sqrt(1.82 ** 2 - x ** 2) * 2;
    put(g, softBox(0.265, 0.09, 1, 0.02), tinted(wood, ((i + 6) % 3) * 0.03 - 0.02), [x, 0.27, 0], { scale: [1, 1, len], outline: 1 });
  }

  // Low balustrade around the back half, front left open to walk on
  const at = (i, y) => {
    const a = Math.PI * 1.04 + (i / 6) * Math.PI * 0.92;
    return [Math.cos(a) * 1.66, y, Math.sin(a) * 1.66];
  };
  for (let i = 0; i <= 6; i++) {
    put(g, post, darkWood, at(i, 0.68), { scale: [0.13, 0.82, 0.13], outline: 1 });
    put(g, ball, brass, at(i, 1.12), { scale: 0.15, castShadow: false });
  }
  for (const y of [1.0, 0.7]) {
    put(g, tube([0, 1, 2, 3, 4, 5, 6].map((i) => at(i, y)), 0.035, { segments: 30 }), wood, [0, 0, 0], { outline: 1 });
  }

  put(g, post, darkWood, [-1.15, 1.92, -0.65], { scale: [0.13, 3.3, 0.13], outline: 1 });
  put(g, ball, brass, [-1.15, 3.62, -0.65], { scale: 0.2, outline: 1 });

  const pennantPivot = new THREE.Group();
  pennantPivot.userData.dynamic = true;
  pennantPivot.position.set(-1.15, 3.25, -0.65);
  put(pennantPivot, plate((s) => {
    s.moveTo(0, 0.28);
    s.quadraticCurveTo(0.5, 0.34, 1.15, 0);
    s.quadraticCurveTo(0.5, -0.2, 0, -0.26);
  }, 0.03), 0xea6149, [0.05, 0, 0], { outline: 1 });
  put(pennantPivot, plate((s) => { s.absarc(0, 0, 0.1, 0, Math.PI * 2); }, 0.045), 0xfff3d6, [0.3, 0.03, 0], { castShadow: false });
  g.add(pennantPivot);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    put(g, taper([[0.82, 1.24, -0.42], [0.82 + Math.cos(a) * 0.3, 0.32, -0.42 + Math.sin(a) * 0.3]], 0.03, 0.04), darkWood, [0, 0, 0], { outline: 1 });
  }
  const scope = new THREE.Group();
  scope.position.set(0.82, 1.36, -0.42);
  scope.rotation.x = Math.PI / 2 - 0.16;
  g.add(scope);
  put(scope, lathe([[0.001, -0.42], [0.06, -0.42], [0.06, -0.3], [0.075, -0.3], [0.075, 0], [0.095, 0], [0.095, 0.3], [0.13, 0.32], [0.13, 0.42], [0.11, 0.42]], 18), brass, [0, 0, 0], { outline: 1 });
  put(scope, log12, 0x9fdcf0, [0, 0.4, 0], { scale: [0.21, 0.02, 0.21], castShadow: false });
  put(scope, log12, darkWood, [0, -0.12, 0], { scale: [0.165, 0.12, 0.165], castShadow: false });

  const bench = buildParkBench();
  bench.scale.setScalar(0.86);
  bench.position.set(-0.22, 0.3, -1.02);
  g.add(bench);
  return { group: g, pennantPivot };
}

function buildWindmill() {
  const g = new THREE.Group();
  const cream = 0xfff4de;
  const wood = 0x7a5138;
  put(g, lathe([[2.12, -0.3], [1.98, 0.3], [1.84, 0.74], [1.7, 0.8], [0.01, 0.8]], 32), 0xb9b0a4, [0, 0, 0], { outline: 1 });
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996;
    const y = 0.02 + (i / 46) * 0.62;
    const r = 2.05 - y * 0.24;
    put(g, smallBall, tinted(0xb9b0a4, (detail() - 0.6) * 0.14), [Math.cos(a) * r, y, Math.sin(a) * r],
      { scale: [0.4, 0.24, 0.12], rot: [0, Math.PI / 2 - a, 0], castShadow: false });
  }
  put(g, shadeByHeight(lathe([[1.66, 0.7], [1.4, 2.6], [1.18, 4.4], [1.08, 5.1]], 32), 0.88, 1.03), cream, [0, 0, 0], { outline: 1 });
  for (const [r, y] of [[1.43, 2.45], [1.11, 5.0]]) {
    put(g, new THREE.TorusGeometry(r, 0.07, 8, 32), wood, [0, y, 0], { rot: [Math.PI / 2, 0, 0], outline: 1 });
  }
  put(g, steppedCone(1.42, 1.6, 6, 28), 0xdb6149, [0, 5.05, 0], { outline: 1 });
  put(g, ball, 0xf3c550, [0, 6.7, 0], { scale: 0.26, outline: 1 });

  put(g, softBox(0.98, 1.5, 0.3, 0.06), 0xcfc6b8, [0, 1.42, 1.5], { rot: [-0.1, 0, 0], outline: 1 });
  put(g, softBox(0.74, 1.32, 0.3, 0.04), wood, [0, 1.36, 1.56], { rot: [-0.1, 0, 0] });
  for (const x of [-0.18, 0, 0.18]) put(g, cube, tinted(wood, -0.07), [x, 1.36, 1.712], { scale: [0.02, 1.2, 0.02], rot: [-0.1, 0, 0], castShadow: false });
  put(g, smallBall, 0xf5c84f, [0.26, 1.36, 1.74], { scale: 0.1, castShadow: false });
  for (const [y, a] of [[3.3, 0.9], [3.3, -0.9], [2.0, Math.PI], [3.9, Math.PI]]) {
    const r = 1.62 - (y - 0.7) * 0.135;
    const win = new THREE.Group();
    win.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    win.rotation.y = a;
    g.add(win);
    put(win, softBox(0.56, 0.66, 0.14, 0.04), wood, [0, 0, 0], { outline: 1 });
    put(win, glassGeo, glassMat, [0, 0, 0.06], { castShadow: false });
    put(win, cube, wood, [0, 0, 0.1], { scale: [0.035, 0.48, 0.03], castShadow: false });
    put(win, cube, wood, [0, 0, 0.1], { scale: [0.44, 0.035, 0.03], castShadow: false });
  }

  const rotor = new THREE.Group();
  rotor.userData.dynamic = true;
  rotor.position.set(0, 4.55, 1.42);
  put(g, log12, wood, [0, 4.55, 1.1], { rot: [Math.PI / 2, 0, 0], scale: [0.26, 0.8, 0.26] });
  put(rotor, log12, wood, [0, 0, 0], { rot: [Math.PI / 2, 0, 0], scale: [0.5, 0.34, 0.5], outline: 1 });
  put(rotor, ball, 0xf3c550, [0, 0, 0.18], { scale: 0.3, outline: 1 });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    rotor.add(arm);
    put(arm, softBox(0.13, 2.9, 0.1, 0.02), wood, [0, 1.45, 0], { outline: 1 });
    put(arm, softBox(0.66, 2.05, 0.03, 0.01), i % 2 ? 0xfffaf0 : 0xffd9c4, [0.4, 1.76, -0.01], { outline: 1 });
    // Lattice frame over the cloth
    for (let k = 0; k <= 5; k++) put(arm, cube, wood, [0.4, 0.76 + k * 0.4, 0.025], { scale: [0.7, 0.04, 0.03], castShadow: false });
    for (const x of [0.4, 0.73]) put(arm, cube, wood, [x, 1.76, 0.025], { scale: [0.04, 2.05, 0.03], castShadow: false });
  }
  g.add(rotor);
  bakeStaticMeshes(rotor);
  return { group: g, rotor };
}

function buildLanternPost(isForest = false) {
  const g = new THREE.Group();
  const col = isForest ? 0x6b4e38 : 0x43415a;
  put(g, lathe([[0.17, -0.15], [0.17, 0.06], [0.12, 0.12], [0.075, 0.2], [0.055, 1.1], [0.05, 2.1], [0.075, 2.12], [0.075, 2.18], [0.001, 2.26]], 14), col, [0, 0, 0], { outline: 1 });
  put(g, tube([[0, 1.72, 0], [0.14, 2.02, 0], [0.34, 2.12, 0], [0.46, 2.04, 0]], 0.03), col, [0, 0, 0], { outline: 1 });
  const lamp = new THREE.Group();
  lamp.position.set(0.46, 1.76, 0);
  g.add(lamp);
  const bulb = addLantern(lamp, 0, 0, 0, 1, col);
  bulb.userData.dynamic = true;
  return { group: g, bulb };
}

const mushroomCapGeo = shadeByHeight(lathe([[0.1, 0.02], [0.34, -0.03], [0.48, -0.02], [0.5, 0.05], [0.44, 0.2], [0.3, 0.33], [0.14, 0.4], [0.001, 0.42]], 20), 0.84, 1.1);
function buildMushroom(rng) {
  const g = new THREE.Group();
  const s = 0.55 + rng() * 0.72;
  const capColors = [0xe04a3f, 0xf0973a, 0xb75fb0];
  const color = capColors[Math.floor(rng() * capColors.length)];
  for (let i = 0; i < 4; i++) rng(); // keep the layout stream aligned
  const one = (x, z, k, lean) => {
    const m = new THREE.Group();
    m.position.set(x, 0, z);
    m.rotation.z = lean;
    m.scale.setScalar(k);
    g.add(m);
    put(m, lathe([[0.2, -0.08], [0.17, 0.06], [0.12, 0.26], [0.13, 0.5]], 14), 0xfff3dc, [0, 0, 0], { outline: 1 });
    put(m, lathe([[0.13, 0.3], [0.21, 0.27], [0.13, 0.36]], 14), 0xf3e2c0, [0, 0, 0], { castShadow: false });
    put(m, mushroomCapGeo, color, [0, 0.45, 0], { outline: 1 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = i === 0 ? 0 : 0.17 + (i % 3) * 0.12;
      const y = 0.45 + 0.425 * Math.sqrt(Math.max(0, 1 - (r / 0.5) ** 2.3));
      put(m, smallBall, 0xfffaee, [Math.cos(a) * r, y - 0.012, Math.sin(a) * r], { scale: [0.11 - (i % 3) * 0.02, 0.045, 0.11 - (i % 3) * 0.02], rot: [Math.sin(a) * r * 1.9, 0, -Math.cos(a) * r * 1.9], castShadow: false });
    }
  };
  one(0, 0, 1, 0.05);
  one(0.46, 0.2, 0.52, -0.2);
  if (detail() > 0.4) one(-0.36, 0.34, 0.38, 0.22);
  g.scale.setScalar(s);
  return g;
}

const rockGeos = [0, 1, 2].map((v) => {
  // Chiselled stone: a noisy sphere flattened against a few random planes
  const geo = new THREE.SphereGeometry(0.5, 18, 13);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  const planes = Array.from({ length: 11 }, () => [new THREE.Vector3(detail() - 0.5, detail() - 0.4, detail() - 0.5).normalize(), 0.36 + detail() * 0.07]);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.multiplyScalar(1 + noise3D(p.x * 4 + v * 7, p.y * 4, p.z * 4) * 0.12);
    for (const [n, dist] of planes) {
      const over = p.dot(n) - dist;
      if (over > 0) p.addScaledVector(n, -over * 0.88);
    }
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return shadeByHeight(geo, 0.74, 1.1);
});

function buildBoulder(rng) {
  const g = new THREE.Group();
  const s = 0.6 + rng() * 0.9;
  rng();
  const yaw = rng() * Math.PI;
  rng();
  put(g, rockGeos[0], 0x9aa2a4, [0, s * 0.24, 0], { scale: [s * 1.5, s * 1.1, s * 1.3], rot: [0, yaw, 0], outline: 1 });
  put(g, rockGeos[1], 0x8b9396, [s * 0.66, s * 0.1, s * 0.3], { scale: s * 0.62, rot: [0, yaw * 2, 0], outline: 1 });
  put(g, leafPuffs[1].mass, 0x6fb35c, [-s * 0.06, s * 0.66, -s * 0.04], { scale: [s * 0.92, s * 0.3, s * 0.8], castShadow: false });
  put(g, leafPuffs[1].leaves, 0x86c96c, [-s * 0.06, s * 0.66, -s * 0.04], { scale: [s * 0.92, s * 0.3, s * 0.8], castShadow: false });
  return { group: g, radius: s * 0.7 };
}

function buildFallenLog(rng) {
  const g = new THREE.Group();
  const len = 2.4 + rng() * 1.2;
  const bark = 0x785238;
  put(g, new THREE.CylinderGeometry(0.33, 0.38, len, 18), bark, [0, 0.24, 0], { rot: [0, 0, Math.PI / 2], outline: 1 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const l = len * (0.3 + detail() * 0.35);
    put(g, cube, tinted(bark, i % 2 ? 0.05 : -0.06), [(detail() - 0.5) * (len - l), 0.24 + Math.sin(a) * 0.355, Math.cos(a) * 0.355], { scale: [l, 0.035, 0.035], rot: [-a, 0, 0], castShadow: false });
  }
  // Cut ends with growth rings
  for (const [sx, r] of [[-1, 0.33], [1, 0.38]]) {
    [[1, 0xe3be8c], [0.74, 0xc99a66], [0.62, 0xe3be8c], [0.36, 0xc99a66], [0.24, 0xe9c999]].forEach(([k, c], i) => {
      put(g, log12, c, [sx * (len / 2 + 0.004 + i * 0.004), 0.24, 0], { rot: [0, 0, Math.PI / 2], scale: [r * 1.8 * k, 0.01, r * 1.8 * k], castShadow: false });
    });
  }
  put(g, taper([[0, 0, 0], [0.05, 0.3, 0.1], [0.16, 0.5, 0.16]], 0.1, 0.06), bark, [-len * 0.2, 0.46, 0], { outline: 1 });
  put(g, stemLeafGeo, 0x6fb35c, [-len * 0.2 + 0.16, 0.94, 0.16], { scale: 1.1, castShadow: false });
  put(g, leafPuffs[0].mass, 0x6fb35c, [0.25, 0.54, 0], { scale: [1.0, 0.2, 0.5], castShadow: false });
  put(g, leafPuffs[0].leaves, 0x86c96c, [0.25, 0.54, 0], { scale: [1.0, 0.2, 0.5], castShadow: false });
  put(g, mushroomCapGeo, 0xf0973a, [len * 0.32, 0.5, 0.2], { scale: 0.36, rot: [0.4, 0, 0], outline: 1 });
  return g;
}

function buildTownCenterpiece() {
  const g = new THREE.Group();
  const stone = 0xdcd4c7;
  put(g, lathe([[1.78, -0.2], [1.78, 0.08], [1.62, 0.12], [1.56, 0.42], [1.68, 0.46], [1.68, 0.58], [1.36, 0.58], [1.32, 0.3]], 40), stone, [0, 0, 0], { outline: 1 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    put(g, cube, tinted(stone, -0.16), [Math.cos(a) * 1.595, 0.27, Math.sin(a) * 1.595], { scale: [0.022, 0.3, 0.02], rot: [0, -a + Math.PI / 2, 0], castShadow: false });
  }
  const water = new THREE.MeshBasicMaterial({ color: 0x63cfdf });
  const foam = new THREE.MeshBasicMaterial({ color: 0xe9fbff });
  put(g, new THREE.CircleGeometry(1.36, 36), water, [0, 0.47, 0], { rot: [-Math.PI / 2, 0, 0], castShadow: false });
  for (const [r, wdt] of [[0.52, 0.03], [0.86, 0.02], [1.3, 0.035]]) {
    put(g, new THREE.RingGeometry(r, r + wdt, 40), foam, [0, 0.476, 0], { rot: [-Math.PI / 2, 0, 0], castShadow: false });
  }
  put(g, lathe([[0.42, 0.3], [0.4, 0.55], [0.2, 0.68], [0.17, 1.05], [0.3, 1.16], [0.7, 1.28], [0.74, 1.36], [0.62, 1.36], [0.2, 1.3]], 28), stone, [0, 0, 0], { outline: 1 });
  put(g, new THREE.CircleGeometry(0.64, 28), water, [0, 1.335, 0], { rot: [-Math.PI / 2, 0, 0], castShadow: false });
  put(g, lathe([[0.12, 1.3], [0.1, 1.5], [0.17, 1.56], [0.001, 1.62]], 16), stone, [0, 0, 0], { outline: 1 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    put(g, taper([[c * 0.68, 1.36, s * 0.68], [c * 0.86, 1.32, s * 0.86], [c * 0.96, 0.95, s * 0.96], [c * 1.0, 0.47, s * 1.0]], 0.035, 0.05), foam, [0, 0, 0], { castShadow: false });
  }

  // Golden butterfly statue
  const statue = new THREE.Group();
  statue.userData.dynamic = true;
  statue.position.y = 1.92;
  const gold = 0xf7c545;
  const wing = plate((s) => {
    s.moveTo(0.02, 0.02);
    s.bezierCurveTo(0.12, 0.4, 0.52, 0.5, 0.52, 0.26);
    s.bezierCurveTo(0.52, 0.08, 0.34, 0.02, 0.2, 0.0);
    s.bezierCurveTo(0.42, -0.04, 0.44, -0.3, 0.26, -0.32);
    s.bezierCurveTo(0.12, -0.32, 0.04, -0.14, 0.02, -0.04);
  }, 0.05);
  put(statue, wing, gold, [0.02, 0, 0], { rot: [0, -0.4, 0], outline: 1 });
  put(statue, wing, gold, [-0.02, 0, 0], { rot: [0, Math.PI + 0.4, 0], outline: 1 });
  put(statue, new THREE.CapsuleGeometry(0.045, 0.32, 6, 12), 0xd99a2b, [0, 0, 0], { outline: 1 });
  for (const s of [-1, 1]) put(statue, tube([[0, 0.18, 0], [s * 0.06, 0.32, 0.02], [s * 0.14, 0.4, 0.04]], 0.012), 0xd99a2b, [0, 0, 0], { castShadow: false });
  bakeStaticMeshes(statue);
  g.add(statue);
  return { group: g, statue };
}

// All 3 arched bridges: individual boards that follow the arc, with continuous curved handrails
function buildAllBridges(parent) {
  for (const br of BRIDGES) {
    const g = new THREE.Group();
    const isStone = br.style === 'stone';
    const deckColor = isStone ? 0xddd5c7 : (br.style === 'rustic' ? 0x9a6c45 : 0xb8854f);
    const railColor = isStone ? 0xc3bbad : 0x7d5437;
    const width = br.halfWidth * 2 * 26.5;
    const edge = width * 0.46;
    const boards = Math.round((br.halfLength * 2 * 28) / (isStone ? 0.56 : 0.4));

    const at = (t, lift = 0, sideways = 0) => {
      const dir = br.center.clone().addScaledVector(br.tangent, t * br.halfLength).normalize();
      return dir.multiplyScalar(getWalkableRadius(dir) + lift).addScaledVector(br.side, sideways);
    };
    const basis = new THREE.Matrix4();
    const frameAt = (t) => {
      const fwd = at(Math.min(1, t + 0.02)).sub(at(Math.max(-1, t - 0.02))).normalize();
      const up = new THREE.Vector3().crossVectors(fwd, br.side).normalize();
      if (up.dot(br.center) < 0) up.negate();
      const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(right, up, fwd));
    };
    const step = (br.halfLength * 2 * 28) / boards;
    const board = softBox(width, 0.12, step * 0.93, 0.03);

    for (let i = 0; i < boards; i++) {
      const t = ((i + 0.5) / boards) * 2 - 1;
      const m = put(g, board, tinted(deckColor, (detail() - 0.5) * 0.09), at(t, -0.06).toArray(), { outline: 1 });
      m.quaternion.copy(frameAt(t));
      if (!isStone) {
        for (const sx of [-edge * 0.86, edge * 0.86]) put(m, dot, 0x4d3526, [sx, 0.06, 0], { scale: [0.05, 0.02, 0.05], castShadow: false });
      }
    }

    const span = [];
    for (let i = 0; i <= 24; i++) span.push(-0.94 + (i / 24) * 1.88);
    for (const sx of [-edge, edge]) {
      put(g, tube(span.map((t) => at(t, -0.2, sx).toArray()), isStone ? 0.13 : 0.09, { segments: 40, sides: 8 }), tinted(railColor, -0.05), [0, 0, 0], { outline: 1 });
      put(g, tube(span.map((t) => at(t, isStone ? 0.62 : 0.74, sx).toArray()), isStone ? 0.1 : 0.05, { segments: 40, sides: 8 }), railColor, [0, 0, 0], { outline: 1 });
      if (!isStone) put(g, tube(span.map((t) => at(t, 0.42, sx).toArray()), 0.028, { segments: 40, sides: 6 }), railColor, [0, 0, 0]);
      const posts = Math.round((br.halfLength * 56) / (isStone ? 0.55 : 1.3));
      for (let i = 0; i <= posts; i++) {
        const t = -0.94 + (i / posts) * 1.88;
        const end = i === 0 || i === posts;
        const holder = new THREE.Group();
        holder.position.copy(at(t, 0, sx));
        holder.quaternion.copy(frameAt(t));
        g.add(holder);
        if (isStone && !end) {
          put(holder, lathe([[0.07, 0], [0.1, 0.18], [0.05, 0.34], [0.07, 0.56]], 10), 0xe8e1d5, [0, 0, 0], { outline: 1 });
        } else {
          const s = isStone ? 0.3 : (end ? 0.18 : 0.13);
          put(holder, isStone ? softBox(1, 1, 1, 0.06) : post, railColor, [0, 0.38, 0], { scale: [s, end ? 1.1 : 0.88, s], outline: 1 });
          if (end) put(holder, ball, isStone ? 0xe8e1d5 : 0xecbc48, [0, 1.0, 0], { scale: s * 1.25, outline: 1 });
        }
      }
    }
    parent.add(g);
  }
}

// Folded white paper boat drifting along the little stream
function buildPaperBoat() {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  const tri = (faces) => {
    const pos = [];
    for (const [a, b, c] of faces) pos.push(...a, ...b, ...c, ...a, ...c, ...b);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const bow = [0, 0.26, 0.5];
  const stern = [0, 0.26, -0.5];
  const kf = [0, -0.05, 0.24];
  const kb = [0, -0.05, -0.24];
  const hull = [];
  for (const s of [-1, 1]) {
    const rim = [s * 0.2, 0.15, 0];
    hull.push([bow, kf, rim], [kf, kb, rim], [kb, stern, rim]);
  }
  put(g, tri(hull), 0xffffff, [0, 0, 0], { castShadow: false });
  put(g, tri([[[0, 0.48, 0], [0.03, 0.06, 0.26], [0.03, 0.06, -0.26]], [[0, 0.48, 0], [-0.03, 0.06, 0.26], [-0.03, 0.06, -0.26]]]), 0xf3ecdc, [0, 0, 0], { castShadow: false });
  put(g, tri([[[0.034, 0.34, 0.1], [0.034, 0.16, 0.18], [0.034, 0.16, 0]]]), 0xf2604f, [0, 0, 0], { castShadow: false });
  return g;
}

// Wildflowers across Padang Bunga, Taman Kenanga, Desa & forest clearings
function buildFoliageAccents(parent, rng) {
  const flowerColors = [0xff6f82, 0xffce4a, 0xa87dff, 0xffffff, 0x5fb6f5, 0xff9355];
  let placed = 0;
  let attempts = 0;
  while (placed < 230 && attempts < 2400) {
    attempts++;
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.path > 0.32 || b.waterW > 0.35 || getAreaWeight(dir, 1) > 0.02) continue;

    const chance = b.meadowW * 0.98 + b.parkW * 0.88 + b.hillW * 0.55 + b.gladeW * 0.65 + b.townW * 0.42 + b.forestW * 0.16;
    if (rng() > chance) continue;

    const cluster = new THREE.Group();
    const color = flowerColors[Math.floor(rng() * flowerColors.length)];
    const type = Math.floor(rng() * flowerGeos.length);
    const count = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < count; k++) {
      const x = (rng() - 0.5) * 0.85;
      const z = (rng() - 0.5) * 0.85;
      const h = 0.24 + rng() * 0.22;
      const lean = (rng() - 0.5) * 0.12;
      put(cluster, tube([[x, -0.04, z], [x + lean * 0.4, h * 0.5, z], [x + lean, h, z]], 0.014, { segments: 3, sides: 4 }), 0x58a34e, [0, 0, 0], { castShadow: false });
      put(cluster, stemLeafGeo, 0x6bb85a, [x, 0, z], { rot: [0, rng() * 6, 0], castShadow: false });
      addFlower(cluster, color, [x + lean, h, z], 0.72 + rng() * 0.3, type);
    }
    placeOnPlanet(cluster, parent, dir, { radiusOffset: -0.01, yaw: rng() * Math.PI * 2 });
    placed++;
  }
}

// Thousands of swaying grass blades in one draw call
function buildGrass(parent, houseDirs, density) {
  const rng = createRng(5150);
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const r = 0.02 + (i / 7) * 0.13;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.42 - r * 1.1;
    const lean = 0.06 + r * 0.9;
    const w = 0.026;
    const sx = -Math.sin(a) * w;
    const sz = Math.cos(a) * w;
    const o = pos.length / 3;
    pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz);
    pos.push(x - sx * 0.8 + Math.cos(a) * lean * 0.35, h * 0.55, z - sz * 0.8 + Math.sin(a) * lean * 0.35);
    pos.push(x + sx * 0.8 + Math.cos(a) * lean * 0.35, h * 0.55, z + sz * 0.8 + Math.sin(a) * lean * 0.35);
    pos.push(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    for (const t of [0.72, 0.72, 1.0, 1.0, 1.3]) { col.push(t, t, t); nor.push(0, 1, 0); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);

  const uniforms = { uTime: { value: 0 } };
  const mat = createToonMaterial(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 root = instanceMatrix[3].xyz;
          float sway = sin(uTime * 1.9 + dot(root, vec3(0.7, 0.9, 0.6))) + 0.5 * sin(uTime * 3.7 + dot(root, vec3(2.1, 1.3, 1.7)));
          transformed.xz += vec2(0.09, 0.05) * sway * transformed.y;
        }`);
    // Light both sides of a blade like the ground beneath it (no flipped back-face normal)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'
    );
  };

  const target = Math.round(8200 * density);
  const inst = new THREE.InstancedMesh(geo, mat, target);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cForest = new THREE.Color(0x4f9f55);
  const cMeadow = new THREE.Color(0x9ed657);
  const cTown = new THREE.Color(0x80cb62);
  const c = new THREE.Color();
  let placed = 0;
  // Grass grows in patches: each accepted seed spot gets a handful of tufts around it
  for (let tries = 0; placed < target && tries < 9000; tries++) {
    const seed = latLonToDir(Math.asin(rng() * 2 - 1), rng() * Math.PI * 2);
    const b = getBiomeInfo(seed);
    if (b.path > 0.22 || b.waterW > 0.24) continue;
    if (houseDirs.some((h) => sphericalAngle(seed, h) < 0.075)) continue;
    c.copy(b.forestW > 0.5 ? cForest : (b.meadowW > 0.45 || b.lookoutW > 0.45 || b.hillW > 0.45 ? cMeadow : cTown));
    const clump = 3 + Math.floor(rng() * 5);
    for (let k = 0; k < clump && placed < target; k++) {
      const dir = seed.clone().add(dummy.position.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.045)).normalize();
      dummy.position.copy(dir).multiplyScalar(getTerrainRadius(dir) - 0.03);
      orientObjectOnSphere(dummy, dir);
      dummy.rotateY(rng() * Math.PI * 2);
      const s = 0.7 + rng() * 0.7;
      dummy.scale.set(s * 1.15, s, s * 1.15);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      inst.setColorAt(placed, c.clone().offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.07));
      placed++;
    }
  }
  inst.count = placed;
  inst.userData.dynamic = true;
  parent.add(inst);
  return uniforms.uTime;
}

export function populateWorldProps(planet, { grassDensity = 1 } = {}) {
  const propsGroup = new THREE.Group();
  propsGroup.name = 'WorldProps';
  planet.planetGroup.add(propsGroup);

  const rng = createRng(202612);
  const obstacles = planet.obstacles;
  const registerObstacle = (dir, radius, label = 'prop') => {
    obstacles.push({ dir: dir.clone().normalize(), radius, label });
  };

  // 1. Town Centerpiece Fountain at exact North Pole
  const { group: fountain, statue: fountainStatue } = buildTownCenterpiece();
  placeOnPlanet(fountain, propsGroup, LANDMARKS.townCenter, { radiusOffset: -0.05 });
  registerObstacle(LANDMARKS.townCenter, 1.82, 'fountain');

  // 2. DENSE MESSENGER-STYLE PERUMAHAN (16 Varied Houses forming cozy blocks & narrow Jalan Tikus!)
  const houseConfigs = [
    // Inner Ring around Alun-Alun Desa Rimba
    { lat: 1.29, lon: 0.28, wallColor: 0xfff3de, roofColor: 0xd96b52, awningColor: 0x4ea699, w: 2.9, d: 2.5, isMuseum: true },
    { lat: 1.31, lon: 1.32, wallColor: 0xfbe5c8, roofColor: 0x52899b, awningColor: 0xe3a857, w: 2.3, d: 2.1, stories: 2 },
    { lat: 1.29, lon: 2.42, wallColor: 0xeaf4e3, roofColor: 0xc9735b, awningColor: 0x7aa874, w: 2.4, d: 2.2 },
    { lat: 1.31, lon: -2.86, wallColor: 0xfdf0d5, roofColor: 0x7d6b91, awningColor: 0xe69f66, w: 2.3, d: 2.1, flatRoof: true },
    { lat: 1.28, lon: -1.62, wallColor: 0xffe8dc, roofColor: 0x4f8a6e, awningColor: 0xd96b52, w: 2.4, d: 2.1 },
    { lat: 1.30, lon: -0.44, wallColor: 0xf4f1de, roofColor: 0xd88c4a, awningColor: 0x5c80bc, w: 2.2, d: 2.0 },

    // Outer Residential Quarter (Perumahan padat dengan gang sempit / jalan tikus di antaranya!)
    { lat: 1.07, lon: 0.42, wallColor: 0xfff0d4, roofColor: 0x4a8299, awningColor: 0xe67e5e, w: 2.3, d: 2.1, stories: 2 },
    { lat: 1.09, lon: 1.08, wallColor: 0xfae0d4, roofColor: 0xc8644f, awningColor: 0x5aa188, w: 2.2, d: 2.0 },
    { lat: 1.06, lon: 1.66, wallColor: 0xe9f3df, roofColor: 0xd99b43, awningColor: 0x52899b, w: 2.4, d: 2.2, flatRoof: true },
    { lat: 1.08, lon: 2.32, wallColor: 0xfcf2de, roofColor: 0x6f7ea3, awningColor: 0xd96b52, w: 2.2, d: 2.0, stories: 2 },
    { lat: 1.05, lon: 2.94, wallColor: 0xffe9cc, roofColor: 0x528f6c, awningColor: 0xe08d58, w: 2.3, d: 2.1 },
    { lat: 1.07, lon: -2.68, wallColor: 0xf0e9f7, roofColor: 0xc96b59, awningColor: 0x63a69f, w: 2.2, d: 2.0 },
    { lat: 1.06, lon: -1.96, wallColor: 0xfff6e0, roofColor: 0x4f85a6, awningColor: 0xe3a857, w: 2.3, d: 2.1, stories: 2 },
    { lat: 1.09, lon: -0.26, wallColor: 0xffe4d6, roofColor: 0x559472, awningColor: 0xd97d48, w: 2.2, d: 2.0, flatRoof: true },
    { lat: 0.92, lon: 0.56, wallColor: 0xf8f0dc, roofColor: 0xd16d56, awningColor: 0x4ea699, w: 2.2, d: 2.0 },
    { lat: 0.90, lon: 1.44, wallColor: 0xe8f2e8, roofColor: 0x7b6d94, awningColor: 0xe5a94c, w: 2.3, d: 2.1 },
  ];

  const houseDirs = [];
  for (const hc of houseConfigs) {
    const dir = latLonToDir(hc.lat, hc.lon);
    const toTown = LANDMARKS.townCenter.clone().sub(dir);
    const house = buildHouse(hc);
    placeOnPlanet(house, propsGroup, dir, { radiusOffset: -0.18, forwardHint: toTown });
    registerObstacle(dir, Math.max(hc.w, hc.d) * 0.56, 'house');
    houseDirs.push(dir);

    // Add cute picket fence beside selected houses
    if (rng() > 0.45) {
      const fenceDir = latLonToDir(hc.lat - 0.04, hc.lon + 0.14);
      const b = getBiomeInfo(fenceDir);
      if (b.path < 0.3 && !b.isWater) {
        const fence = buildPicketFence(3);
        placeOnPlanet(fence, propsGroup, fenceDir, { radiusOffset: -0.02, forwardHint: toTown });
      }
    }
  }

  // 3. JALAN TIKUS ARCHWAYS (Bunting Flags overhead + Back-Alley Crates & Potted Plants!)
  const alleyArchCoords = [
    [1.18, 0.68],
    [1.18, 2.02],
    [1.18, -2.52],
    [1.18, -0.14],
    [0.98, 0.72],
  ];
  for (const [lat, lon] of alleyArchCoords) {
    const dir = latLonToDir(lat, lon);
    const arch = buildAlleyBuntingArch();
    const toTown = LANDMARKS.townCenter.clone().sub(dir);
    placeOnPlanet(arch, propsGroup, dir, { radiusOffset: -0.04, forwardHint: toTown });
  }

  const clutterCoords = [
    [1.22, 0.55], [1.14, 0.82], [1.20, 1.88], [1.13, 2.15],
    [1.17, -2.38], [1.22, -0.04], [1.02, 0.18], [0.99, -0.45],
  ];
  for (const [lat, lon] of clutterCoords) {
    const dir = latLonToDir(lat, lon);
    const b = getBiomeInfo(dir);
    if (b.path > 0.45 || b.isWater) continue;
    const clutter = buildAlleyClutter(rng);
    placeOnPlanet(clutter, propsGroup, dir, { radiusOffset: -0.02, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, 0.42, 'clutter');
  }

  // 4. KIOS PEDAGANG (2 Lively Market Stalls!)
  // Stall 1: Warung Buah & Sayur Bang Udin on the main busy street!
  const fruitStallDir = latLonToDir(1.13, -0.58);
  const fruitStall = buildMarketStall('fruit');
  const fruitForward = LANDMARKS.townCenter.clone().sub(fruitStallDir);
  placeOnPlanet(fruitStall, propsGroup, fruitStallDir, { radiusOffset: -0.05, forwardHint: fruitForward });
  registerObstacle(fruitStallDir, 1.15, 'stall_fruit');

  // Stall 2: Kios Bunga Ibu Tini right beside Taman Kenanga entrance!
  const flowerStallDir = latLonToDir(1.00, -1.06);
  const flowerStall = buildMarketStall('flower');
  const flowerForward = LANDMARKS.parkCenter.clone().sub(flowerStallDir);
  placeOnPlanet(flowerStall, propsGroup, flowerStallDir, { radiusOffset: -0.05, forwardHint: flowerForward });
  registerObstacle(flowerStallDir, 1.12, 'stall_flower');

  // 5. TAMAN KENANGA (Cozy Park with Gazebo, Benches, Sakura Trees, Flowering Bushes & Lamps!)
  const gazebo = buildParkGazebo();
  placeOnPlanet(gazebo, propsGroup, LANDMARKS.parkCenter, { radiusOffset: -0.06 });
  registerObstacle(LANDMARKS.parkCenter, 1.65, 'gazebo');

  // 3 Park Benches circling Taman Kenanga — Bench #0 is where Nenek Sari sits!
  const parkBenches = [];
  const benchOffsets = [
    { lat: 0.91, lon: -1.44 }, // Nenek Sari's cozy bench facing the gazebo!
    { lat: 0.77, lon: -1.19 },
    { lat: 0.75, lon: -1.46 },
  ];
  for (const bo of benchOffsets) {
    const dir = latLonToDir(bo.lat, bo.lon);
    const toCenter = LANDMARKS.parkCenter.clone().sub(dir);
    const bench = buildParkBench();
    placeOnPlanet(bench, propsGroup, dir, { radiusOffset: -0.02, forwardHint: toCenter });
    registerObstacle(dir, 0.72, 'bench');
    parkBenches.push({ dir, facing: toCenter.clone().normalize() });
  }

  // Ornamental Blossom & Shade Trees framing Taman Kenanga
  const parkTreeCoords = [
    [0.98, -1.52, 'blossom'],
    [0.86, -1.60, 'blossom'],
    [0.68, -1.36, 'green'],
    [0.72, -1.08, 'blossom'],
    [0.94, -1.24, 'green'],
  ];
  for (const [lat, lon, mode] of parkTreeCoords) {
    const dir = latLonToDir(lat, lon);
    const tree = buildCanopyTree(rng, mode);
    placeOnPlanet(tree, propsGroup, dir, { radiusOffset: -0.06, yaw: rng() * Math.PI * 2, scale: 0.88 });
    registerObstacle(dir, 0.5, 'park_tree');
  }

  // Flowering Park & Village Bushes (strictly clear of bridge entrances!)
  for (let i = 0; i < 36; i++) {
    const lat = 0.65 + rng() * 0.75;
    const lon = rng() * Math.PI * 2;
    const dir = latLonToDir(lat, lon);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.waterW > 0.28 || b.path > 0.3 || isNearBridgeApproach(dir) || b.angles.aTown < 0.17) continue;
    let nearHouse = false;
    for (const hd of houseDirs) {
      if (sphericalAngle(dir, hd) < 0.11) { nearHouse = true; break; }
    }
    if (nearHouse) continue;
    const bush = buildTrimmedBush(rng, b.parkW > 0.3 || rng() > 0.55);
    placeOnPlanet(bush, propsGroup, dir, { radiusOffset: -0.03, yaw: rng() * Math.PI * 2 });
  }

  // 6. Street & Park & Forest Lantern Posts
  const lanternCoords = [
    [1.37, 0.92, false],
    [1.37, -0.78, false],
    [1.37, -2.02, false],
    [1.14, -0.88, false],
    [0.96, -1.36, false],
    [0.78, -1.30, false],
    [1.06, 0.78, false],
    [-0.14, 0.90, true],
    [-0.28, 1.06, true],
    [-0.24, 0.80, true],
  ];
  const lanterns = [];
  for (const [lat, lon, isForest] of lanternCoords) {
    const dir = latLonToDir(lat, lon);
    const l = buildLanternPost(isForest);
    placeOnPlanet(l.group, propsGroup, dir, { radiusOffset: -0.04, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, 0.28, 'lantern');
    lanterns.push(l);
  }

  // 7. ALL 3 BRIDGES + SUNGAI KECIL & KOLAM TENANG DETAILS!
  buildAllBridges(propsGroup);

  // Smooth river pebbles & reeds along Sungai Kecil banks
  for (let i = 0; i < STREAM_SAMPLES.length; i += 2) {
    const sDir = STREAM_SAMPLES[i];
    const nextDir = STREAM_SAMPLES[Math.min(i + 1, STREAM_SAMPLES.length - 1)];
    const tang = nextDir.clone().sub(sDir);
    if (tang.lengthSq() < 1e-6) continue;
    tang.normalize();
    const side = new THREE.Vector3().crossVectors(sDir, tang).normalize();

    for (const sgn of [-1, 1]) {
      const bankDir = sDir.clone().addScaledVector(side, sgn * (0.048 + rng() * 0.022)).normalize();
      if (isOnBridge(bankDir) || isNearBridgeApproach(bankDir, 0.05, 0.04)) continue;
      if (rng() > 0.35) {
        const pebble = new THREE.Group();
        const ps = 0.28 + rng() * 0.35;
        put(pebble, rockGeos[i % 3], 0xaeb0ae, [0, 0.02, 0], { scale: [ps * 1.5, ps * 0.85, ps * 1.2], outline: 1 });
        put(pebble, rockGeos[(i + 1) % 3], 0x9da3a5, [ps * 0.8, 0, ps * 0.3], { scale: [ps * 0.75, ps * 0.5, ps * 0.65], outline: 1 });
        placeOnPlanet(pebble, propsGroup, bankDir, { radiusOffset: -0.02, yaw: rng() * Math.PI });
      }
      if (rng() > 0.45) {
        const reeds = new THREE.Group();
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const h = 0.65 + rng() * 0.35;
          const x = (rng() - 0.5) * 0.3;
          const z = (rng() - 0.5) * 0.3;
          const lean = (rng() - 0.5) * 0.25;
          put(reeds, taper([[x, -0.05, z], [x + lean * 0.3, h * 0.6, z], [x + lean, h * 1.15, z]], 0.024, 0.012, { segments: 5, sides: 5 }), 0x559a57, [0, 0, 0], { castShadow: false });
          put(reeds, new THREE.CapsuleGeometry(0.042, 0.16, 4, 8), 0x8a5a38, [x + lean, h * 1.12, z], { rot: [0, 0, -lean], outline: 1, castShadow: false });
          put(reeds, taper([[x, 0, z], [x - lean, h * 0.5, z + 0.08], [x - lean * 2.4, h * 0.85, z + 0.2]], 0.026, 0.004, { segments: 5, sides: 4 }), 0x72b866, [0, 0, 0], { castShadow: false });
        }
        placeOnPlanet(reeds, propsGroup, bankDir, { radiusOffset: -0.02 });
      }
    }
  }

  // Lily pads on Kolam Tenang
  const padGeo = plate((sh) => {
    sh.moveTo(0, 0);
    sh.absarc(0, 0, 0.44, 0.22, Math.PI * 2 - 0.22);
  }, 0.04, 26);
  padGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 15; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.03 + rng() * 0.11;
    const dir = LANDMARKS.pondCenter.clone()
      .addScaledVector(BRIDGE_INFO.tangent, Math.cos(ang) * rad)
      .addScaledVector(BRIDGE_INFO.side, Math.sin(ang) * rad)
      .normalize();
    if (isOnBridge(dir)) continue;

    const pad = new THREE.Group();
    put(pad, padGeo, tinted(0x55ad62, (detail() - 0.5) * 0.06), [0, 0, 0], { outline: 1, castShadow: false });
    for (let k = 1; k < 8; k++) {
      const a = 0.22 + (k / 8) * (Math.PI * 2 - 0.44);
      put(pad, cube, 0x83cd84, [Math.cos(a) * 0.2, 0.021, -Math.sin(a) * 0.2], { scale: [0.36, 0.006, 0.014], rot: [0, a, 0], castShadow: false });
    }
    if (rng() > 0.52) {
      put(pad, flowerGeos[2], 0xffa3c0, [0.06, 0.05, 0.02], { scale: 1.7, castShadow: false });
      put(pad, flowerGeos[2], 0xffc9da, [0.06, 0.08, 0.02], { scale: 1.2, rot: [0, 0.5, 0], castShadow: false });
      put(pad, smallBall, 0xffd84d, [0.06, 0.12, 0.02], { scale: 0.12, castShadow: false });
    }
    pad.position.copy(dir).multiplyScalar(WATER_RADIUS + 0.03);
    orientObjectOnSphere(pad, dir);
    pad.rotateY(rng() * Math.PI * 2);
    propsGroup.add(pad);
  }

  // Animated Paper Boat drifting slowly along Sungai Kecil!
  const paperBoat = buildPaperBoat();
  propsGroup.add(paperBoat);

  // 8. Spinning Windmill on Puncak Kincir + Scenic Lookout Pavilion on NEW Bukit Pandang!
  const windmill = buildWindmill();
  const millFacing = LANDMARKS.townCenter.clone().sub(LANDMARKS.windmillHill);
  placeOnPlanet(windmill.group, propsGroup, LANDMARKS.windmillHill, { radiusOffset: -0.25, forwardHint: millFacing });
  registerObstacle(LANDMARKS.windmillHill, 2.0, 'windmill');

  const lookout = buildLookoutPavilion();
  const lookoutFacing = LANDMARKS.townCenter.clone().sub(LANDMARKS.lookoutHill);
  placeOnPlanet(lookout.group, propsGroup, LANDMARKS.lookoutHill, { radiusOffset: -0.1, forwardHint: lookoutFacing });
  // Small collision only on the back bench/mast side so Shaheen can walk right up onto the deck!
  const lookoutBackDir = LANDMARKS.lookoutHill.clone()
    .addScaledVector(lookoutFacing.clone().normalize(), -0.045)
    .normalize();
  registerObstacle(lookoutBackDir, 0.85, 'lookout_back');

  // 9. LUSH DENSE FOREST (~165 Trees across Hutan Rindang + Village/Meadow Accents!)
  const treeDirs = [];
  const canPlaceTree = (dir, minSepRad) => {
    const b = getBiomeInfo(dir);
    if (b.isWater || b.waterW > 0.22 || b.path > 0.24) return false;
    if (isNearBridgeApproach(dir)) return false;
    if (getAreaWeight(dir, 1) > 0.02) return false; // Kampung & old forest plant their own
    if (b.angles.aTown < 0.48) return false; // Keep dense neighborhood blocks crisp
    if (b.angles.aPark < 0.24) return false; // Park has its own curated blossom trees
    if (b.angles.aHill < 0.15) return false;
    if (b.angles.aLookout < 0.16) return false; // Keep Bukit Pandang summit view wide open!
    if (b.angles.aGlade < 0.10) return false;
    for (const hDir of houseDirs) {
      if (sphericalAngle(dir, hDir) < 0.14) return false;
    }
    for (const tDir of treeDirs) {
      if (sphericalAngle(dir, tDir) < minSepRad) return false;
    }
    return true;
  };

  let forestTrees = 0;
  let attempts = 0;
  while (forestTrees < 165 && attempts < 3400) {
    attempts++;
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);

    const density = b.forestW * 0.98 + b.gladeW * 0.48 + b.townW * 0.18 + b.meadowW * 0.16 + b.hillW * 0.24;
    if (rng() > density) continue;

    const minSep = b.forestW > 0.5 ? 0.098 : 0.16;
    if (!canPlaceTree(dir, minSep)) continue;

    const usePine = b.forestW > 0.5 ? rng() < 0.65 : rng() < 0.3;
    const mode = !usePine && (b.meadowW > 0.3 || b.hillW > 0.3) && rng() < 0.35 ? 'autumn' : 'green';
    const tree = usePine ? buildPineTree(rng) : buildCanopyTree(rng, mode);
    const scale = 0.82 + rng() * 0.48;
    placeOnPlanet(tree, propsGroup, dir, { radiusOffset: -0.06, yaw: rng() * Math.PI * 2, scale });
    registerObstacle(dir, 0.48 * scale, 'tree');
    treeDirs.push(dir);
    forestTrees++;
  }

  // 10. Forest Floor Details: Spotted Mushrooms, Mossy Boulders, Fallen Logs & Instanced 3D Grass!
  const logDirs = [];
  for (let i = 0; i < 54; i++) {
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.path > 0.3 || b.waterW > 0.28) continue;
    if (b.forestW < 0.32 && b.gladeW < 0.28) continue;
    if (getAreaWeight(dir, 1) > 0.02) continue;
    const mush = buildMushroom(rng);
    placeOnPlanet(mush, propsGroup, dir, { radiusOffset: 0.05, yaw: rng() * Math.PI * 2 });
  }

  for (let i = 0; i < 32; i++) {
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.waterW > 0.25 || b.path > 0.25 || getAreaWeight(dir, 1) > 0.02 || isNearBridgeApproach(dir) || b.angles.aTown < 0.46 || b.angles.aPark < 0.22 || b.angles.aHill < 0.14 || b.angles.aLookout < 0.16) continue;
    const { group: rock, radius } = buildBoulder(rng);
    placeOnPlanet(rock, propsGroup, dir, { radiusOffset: -0.08, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, radius, 'boulder');
  }

  for (let i = 0; i < 14; i++) {
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.forestW < 0.48 || b.isWater || b.waterW > 0.22 || b.path > 0.25 || getAreaWeight(dir, 1) > 0.02 || isNearBridgeApproach(dir)) continue;
    const log = buildFallenLog(rng);
    placeOnPlanet(log, propsGroup, dir, { radiusOffset: -0.05, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, 0.85, 'log');
    logDirs.push(dir);
  }

  // 11. DENSE CORNERS: Kampung Seribu Gang & Hutan Purba, easy to get lost in
  buildDenseAreas(propsGroup, {
    placeOnPlanet, tinted, leafPuffs, addFlower, addPottedPlant, addWoodenCrate,
    buildCanopyTree, buildPineTree, buildMushroom, buildBoulder, buildTrimmedBush,
  }, registerObstacle);

  const grassTime = buildGrass(propsGroup, houseDirs, grassDensity);

  // Wildflowers
  buildFoliageAccents(propsGroup, rng);

  // Merge everything that never moves into per-region meshes (thousands of draw calls -> dozens)
  const REGIONS = 48;
  const regionDirs = Array.from({ length: REGIONS }, (_, i) => {
    const y = 1 - ((i + 0.5) / REGIONS) * 2;
    const ring = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(i * 2.39996) * ring, y, Math.sin(i * 2.39996) * ring);
  });
  const nearestRegion = (pos) => {
    let best = 0;
    for (let i = 1; i < REGIONS; i++) if (pos.dot(regionDirs[i]) > pos.dot(regionDirs[best])) best = i;
    return best;
  };
  const bakedMeshes = bakeStaticMeshes(propsGroup, nearestRegion);
  // Angular reach of each region's contents, for the horizon test below
  const regionReach = new Float32Array(REGIONS);
  const vertex = new THREE.Vector3();
  for (const mesh of bakedMeshes) {
    const pos = mesh.geometry.attributes.position;
    const { region } = mesh.userData;
    for (let i = 0; i < pos.count; i += 3) {
      vertex.fromBufferAttribute(pos, i).normalize();
      regionReach[region] = Math.max(regionReach[region], sphericalAngle(vertex, regionDirs[region]));
    }
  }
  const camDir = new THREE.Vector3();

  return {
    propsGroup,
    treeDirs,
    logDirs,
    parkBenches,
    stalls: {
      fruit: { dir: fruitStallDir, forward: fruitForward.clone().normalize() },
      flower: { dir: flowerStallDir, forward: flowerForward.clone().normalize() },
    },
    // Skip regions hidden behind the planet's horizon
    updateVisibility(cameraPos) {
      camDir.copy(cameraPos).normalize();
      const ground = PLANET_RADIUS - 1;
      const tallest = PLANET_RADIUS + 9;
      const horizon = Math.acos(Math.min(1, ground / cameraPos.length())) + Math.acos(ground / tallest);
      for (const mesh of bakedMeshes) {
        const { region } = mesh.userData;
        mesh.visible = sphericalAngle(camDir, regionDirs[region]) < horizon + regionReach[region];
      }
    },
    update(dt, elapsed) {
      grassTime.value = elapsed;
      windmill.rotor.rotation.z -= dt * 0.95;
      fountainStatue.rotation.y += dt * 0.7;
      lookout.pennantPivot.rotation.y = Math.sin(elapsed * 3.4) * 0.22;

      // Gently drift origami paper boat along Sungai Kecil!
      const tStream = (elapsed * 0.045) % 1;
      const fIdx = tStream * (STREAM_SAMPLES.length - 2);
      const i0 = Math.floor(fIdx);
      const frac = fIdx - i0;
      const bDir = STREAM_SAMPLES[i0].clone().lerp(STREAM_SAMPLES[i0 + 1], frac).normalize();
      const bFwd = STREAM_SAMPLES[i0 + 1].clone().sub(STREAM_SAMPLES[i0]).normalize();
      paperBoat.position.copy(bDir).multiplyScalar(WATER_RADIUS + 0.06 + Math.sin(elapsed * 4) * 0.025);
      orientObjectOnSphere(paperBoat, bDir, bFwd);
      paperBoat.rotateZ(Math.sin(elapsed * 3.1) * 0.08);

      for (let i = 0; i < lanterns.length; i++) {
        const s = 1 + Math.sin(elapsed * 3.5 + i * 1.7) * 0.08;
        lanterns[i].bulb.scale.setScalar(s);
      }
    },
  };
}
