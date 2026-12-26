import * as THREE from 'three';
import {
  createCanvasTexture,
  getToonGradient,
  shadeByHeight,
  bakeStaticMeshes,
} from './utils.js?v=20';
import { ball, smallBall, lathe, tube, taper, plate, put } from './shapes.js?v=20';

const INK = 0x2a2230;
const cube3 = new THREE.BoxGeometry(1, 1, 1);

// --- WINGS: painted at 512px, cut out by alpha. Canvas left edge = hinge, canvas top = forward. ---

function wingSurface(length, chord, curve = 0.07) {
  const geo = new THREE.PlaneGeometry(1, 1, 8, 2);
  geo.translate(0.5, 0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, -Math.sin(pos.getX(i) * Math.PI) * curve);
  geo.rotateX(Math.PI / 2);
  geo.scale(length, 1, chord);
  geo.computeVertexNormals();
  return geo;
}

// Fill, veins, border and margin decoration all clipped to the wing silhouette
function paintWing(ctx, d, { inner, mid, outer, border, borderWidth, veins, veinColor, hinge, decorate }) {
  const path = new Path2D(d);
  ctx.save();
  ctx.clip(path);
  const g = ctx.createRadialGradient(hinge[0], hinge[1], 10, hinge[0], hinge[1], 500);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = veinColor;
  ctx.lineCap = 'round';
  for (const [x, y] of veins) {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(...hinge);
    ctx.quadraticCurveTo((hinge[0] + x) / 2, (hinge[1] + y) / 2 - 18, x, y);
    ctx.stroke();
  }
  ctx.strokeStyle = border;
  ctx.lineWidth = borderWidth * 2;
  ctx.stroke(path);
  if (decorate) decorate(ctx);
  ctx.restore();
  ctx.strokeStyle = '#2a2230';
  ctx.lineWidth = 7;
  ctx.stroke(path);
}

const dots = (ctx, color, list) => {
  ctx.fillStyle = color;
  for (const [x, y, r] of list) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
};

function eyespot(ctx, x, y, r, rings) {
  rings.forEach((c, i) => dots(ctx, c, [[x, y, r * (1 - i / rings.length)]]));
}

function solidWingMaterial(paint) {
  const map = createCanvasTexture(512, 512, paint);
  return new THREE.MeshToonMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
    gradientMap: getToonGradient(),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });
}

const lazy = (make) => {
  let value = null;
  return () => (value ??= make());
};

const morphoWing = lazy(() => solidWingMaterial((ctx) => {
  paintWing(ctx, 'M4 262 C120 262 330 262 392 326 C424 404 352 500 246 488 C140 470 44 350 4 280 Z', {
    inner: '#1c62c4', mid: '#3aa5f0', outer: '#8fe0ff', border: '#1b1f3a', borderWidth: 26,
    veins: [[380, 330], [370, 420], [290, 480], [190, 450]], veinColor: 'rgba(18,48,110,.55)', hinge: [4, 266],
    decorate: (c) => dots(c, '#ffffff', [[372, 352, 7], [376, 398, 7], [350, 442, 7], [306, 470, 7], [250, 472, 7]]),
  });
  paintWing(ctx, 'M4 244 C54 110 280 14 476 18 C512 40 492 178 398 248 C300 300 110 290 4 266 Z', {
    inner: '#1450b4', mid: '#2f9bf2', outer: '#7fdcff', border: '#1b1f3a', borderWidth: 32,
    veins: [[470, 40], [470, 120], [430, 200], [350, 262], [220, 276]], veinColor: 'rgba(18,48,110,.6)', hinge: [4, 252],
    decorate: (c) => {
      dots(c, '#ffffff', [[446, 52, 10], [466, 96, 8], [456, 140, 8], [430, 184, 8], [392, 222, 7], [416, 60, 6]]);
      c.fillStyle = 'rgba(255,255,255,.28)';
      c.beginPath();
      c.ellipse(230, 140, 130, 26, -0.45, 0, Math.PI * 2);
      c.fill();
    },
  });
}));

const lunaWing = lazy(() => solidWingMaterial((ctx) => {
  paintWing(ctx, 'M4 214 C100 214 250 214 288 262 C304 312 252 338 244 372 C236 424 292 462 270 500 C240 516 188 470 172 398 C160 340 60 290 4 232 Z', {
    inner: '#fff3b8', mid: '#a5f3d6', outer: '#5fdcc0', border: '#e9a81c', borderWidth: 9,
    veins: [[270, 260], [236, 340], [210, 430], [130, 320]], veinColor: 'rgba(50,150,125,.45)', hinge: [4, 220],
    decorate: (c) => eyespot(c, 196, 276, 26, ['#8a4a1d', '#ffd34d', '#2a2230', '#ffffff']),
  });
  paintWing(ctx, 'M4 198 C44 84 250 4 494 34 C512 60 420 90 390 150 C360 214 140 240 4 220 Z', {
    inner: '#fff6cf', mid: '#ffd75a', outer: '#f7b928', border: '#b4631c', borderWidth: 10,
    veins: [[480, 44], [400, 120], [360, 190], [220, 218]], veinColor: 'rgba(170,95,20,.45)', hinge: [4, 206],
    decorate: (c) => {
      eyespot(c, 262, 122, 32, ['#8a4a1d', '#fff3b8', '#2a2230', '#ffffff']);
      c.strokeStyle = '#d2562f';
      c.lineWidth = 16;
      c.beginPath();
      c.moveTo(4, 192);
      c.bezierCurveTo(48, 84, 252, 8, 490, 36);
      c.stroke();
    },
  });
}));

// Clear, veined membrane shared by dragonfly and firefly
const membraneMaterial = lazy(() => new THREE.MeshBasicMaterial({
  map: createCanvasTexture(512, 160, (ctx) => {
    const path = new Path2D('M4 92 C90 34 340 4 470 26 C516 42 508 96 456 122 C340 158 110 142 4 102 Z');
    const g = ctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, 'rgba(150,236,240,.72)');
    g.addColorStop(0.6, 'rgba(214,250,255,.5)');
    g.addColorStop(1, 'rgba(240,255,255,.66)');
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = 'rgba(30,96,110,.8)';
    ctx.lineWidth = 2.4;
    for (const y of [42, 64, 88, 112]) {
      ctx.beginPath();
      ctx.moveTo(4, 97);
      ctx.bezierCurveTo(120, y, 340, y - 8, 505, y + 4);
      ctx.stroke();
    }
    ctx.lineWidth = 1.6;
    for (let x = 44; x < 500; x += 21) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + ((x / 21) % 2 ? 11 : -9), 80);
      ctx.lineTo(x + 5, 160);
      ctx.stroke();
    }
    ctx.fillStyle = '#23505c';
    ctx.fillRect(408, 14, 44, 20);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.ellipse(250, 62, 130, 9, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#234f5b';
    ctx.lineWidth = 6;
    ctx.stroke(path);
  }),
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
}));

const glowMap = lazy(() => createCanvasTexture(128, 128, (ctx) => {
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.62)');
  g.addColorStop(0.6, 'rgba(255,255,255,.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
}));

function addGlow(parent, color, pos) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap(), color, transparent: true, opacity: 0.4, depthWrite: false,
  }));
  sprite.position.set(...pos);
  sprite.userData.dynamic = true;
  parent.add(sprite);
  return sprite;
}

function addWing(parent, parts, side, material, geo, hinge, yaw = 0, castShadow = true) {
  const pivot = new THREE.Group();
  pivot.userData.dynamic = true;
  pivot.position.set(side * hinge[0], hinge[1], hinge[2]);
  const holder = new THREE.Group();
  holder.scale.x = side;
  holder.rotation.y = -side * yaw;
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = castShadow;
  holder.add(mesh);
  pivot.add(holder);
  parent.add(pivot);
  (side < 0 ? parts.wingsL : parts.wingsR).push(pivot);
}

// --- SMALL BODY PARTS ---

const outward = new THREE.Vector3();
// Flattened marking seated on an ellipsoid (radii a,b,c) at a given direction
function addSpot(parent, [a, b, c], center, yaw, pitch, size, color, stretch = 1) {
  const x = Math.sin(yaw) * Math.cos(pitch);
  const y = Math.sin(pitch);
  const z = Math.cos(yaw) * Math.cos(pitch);
  const m = put(parent, smallBall, color, [center[0] + x * a * 0.985, center[1] + y * b * 0.985, center[2] + z * c * 0.985], { castShadow: false });
  outward.set(x / a, y / b, z / c).normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
  m.scale.set(size, size * stretch, size * 0.22);
}

function addEyes(parent, x, y, z, r, { iris = INK, white = 0 } = {}) {
  for (const s of [-1, 1]) {
    if (white) put(parent, ball, 0xffffff, [s * x, y, z], { scale: white * 2, castShadow: false });
    const ox = white ? s * white * 0.28 : 0;
    const oz = white ? white * 0.62 : 0;
    put(parent, ball, iris, [s * x + ox, y, z + oz], { scale: r * 2, castShadow: false });
    put(parent, smallBall, new THREE.MeshBasicMaterial({ color: 0xffffff }), [s * x + ox + s * r * 0.25, y + r * 0.5, z + oz + r * 0.72], { scale: r * 0.6, castShadow: false });
  }
}

function addAntennae(parent, from, mid, to, r = 0.009, club = 0.03, color = INK) {
  for (const s of [-1, 1]) {
    const f = (p) => [p[0] * s, p[1], p[2]];
    put(parent, tube([f(from), f(mid), f(to)], r, { segments: 8, sides: 5 }), color, [0, 0, 0], { castShadow: false });
    if (club) put(parent, smallBall, color, f(to), { scale: club, castShadow: false });
  }
}

function addLegs(parent, rows, color, r = 0.014) {
  for (const { z, hip, knee, foot, dz = 0 } of rows) {
    for (const s of [-1, 1]) {
      put(parent, tube([[s * hip[0], hip[1], z], [s * knee[0], knee[1], z + dz * 0.5], [s * foot[0], foot[1], z + dz]], r, { segments: 6, sides: 5 }), color);
    }
  }
}

const furry = (r, h) => lathe([[0.001, -h], [r * 0.6, -h * 0.86], [r * 0.9, -h * 0.4], [r, 0.1 * h], [r * 0.82, h * 0.62], [r * 0.45, h * 0.94], [0.001, h]], 16);

// --- SPECIES ---

const BUILDERS = {
  morpho(g, parts) {
    put(g, furry(0.055, 0.17), 0x33406e, [0, 0, 0.03], { rot: [Math.PI / 2, 0, 0], outline: 1 });
    put(g, furry(0.04, 0.17), 0x26294a, [0, -0.01, -0.2], { rot: [Math.PI / 2, 0, 0], outline: 1 });
    put(g, ball, 0x33406e, [0, 0.015, 0.2], { scale: 0.11, outline: 1 });
    addEyes(g, 0.04, 0.03, 0.225, 0.026);
    addAntennae(g, [0.02, 0.05, 0.23], [0.07, 0.14, 0.33], [0.14, 0.17, 0.43], 0.007, 0.03);
    put(g, tube([[0, -0.01, 0.25], [0, -0.05, 0.3], [0, -0.03, 0.33], [0, -0.01, 0.3]], 0.006), INK, [0, 0, 0], { castShadow: false });
    const geo = wingSurface(0.62, 0.7);
    for (const s of [-1, 1]) addWing(g, parts, s, morphoWing(), geo, [0.03, 0.02, 0.02]);
  },

  luna_moth(g, parts) {
    put(g, furry(0.085, 0.17), 0xfff3cf, [0, 0, 0.04], { rot: [Math.PI / 2, 0, 0], outline: 1 });
    for (let i = 0; i < 4; i++) {
      const r = 0.13 - i * 0.022;
      put(g, ball, i % 2 ? 0xf2c35a : 0xfff3cf, [0, -0.012, -0.13 - i * 0.07], { scale: [r, r * 0.9, 0.1], outline: 1 });
    }
    put(g, ball, 0xfff8e4, [0, 0.02, 0.23], { scale: 0.13, outline: 1 });
    addEyes(g, 0.048, 0.03, 0.262, 0.03);
    // Feathery comb antennae
    for (const s of [-1, 1]) {
      put(g, tube([[s * 0.03, 0.06, 0.26], [s * 0.1, 0.13, 0.36], [s * 0.2, 0.14, 0.42]], 0.009, { sides: 5 }), 0xd98a2b, [0, 0, 0], { castShadow: false });
      for (let i = 1; i < 7; i++) {
        const t = i / 7;
        put(g, smallBall, 0xe9a43c, [s * (0.03 + t * 0.17), 0.065 + Math.sin(t * 1.9) * 0.08, 0.26 + t * 0.16], { scale: [0.018, 0.012, 0.1 * (1.15 - t)], rot: [0, s * 0.9, 0], castShadow: false });
      }
    }
    const geo = wingSurface(0.82, 0.98);
    for (const s of [-1, 1]) addWing(g, parts, s, lunaWing(), geo, [0.04, 0.025, -0.05]);
    parts.glow = addGlow(g, 0xffe27a, [0, 0, 0]);
    parts.glowSize = 1.9;
  },

  ladybug(g) {
    const R = [0.25, 0.2, 0.28];
    const C = [0, 0.0, -0.03];
    const dome = shadeByHeight(new THREE.SphereGeometry(0.5, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), 0.84, 1.06);
    put(g, dome, 0xee3f38, C, { scale: R.map((r) => r * 2), outline: 1 });
    put(g, ball, INK, [0, -0.045, -0.03], { scale: [0.46, 0.13, 0.52] });
    // Wing-case seam following the shell
    put(g, tube(Array.from({ length: 9 }, (_, i) => {
      const a = 0.12 + (i / 8) * (Math.PI - 0.24);
      return [0, Math.sin(a) * 0.2, -0.03 + Math.cos(a) * 0.28];
    }), 0.008, { segments: 20, sides: 5 }), INK, [0, 0, 0], { castShadow: false });
    // The famous seven spots
    addSpot(g, R, C, 0, 0.72, 0.1, INK, 0.8);
    for (const s of [-1, 1]) {
      addSpot(g, R, C, s * 0.95, 0.62, 0.105, INK);
      addSpot(g, R, C, s * 1.75, 0.42, 0.11, INK);
      addSpot(g, R, C, s * 2.45, 0.66, 0.095, INK);
    }
    // Black shield and head with white cheeks
    put(g, ball, INK, [0, 0.025, 0.2], { scale: [0.33, 0.22, 0.2], outline: 1 });
    put(g, ball, INK, [0, 0.01, 0.3], { scale: [0.21, 0.17, 0.16], outline: 1 });
    for (const s of [-1, 1]) put(g, ball, 0xfff6e8, [s * 0.115, 0.06, 0.232], { scale: [0.09, 0.09, 0.09], castShadow: false });
    addEyes(g, 0.062, 0.045, 0.355, 0.019, { white: 0.036 });
    addAntennae(g, [0.04, 0.08, 0.35], [0.075, 0.15, 0.4], [0.13, 0.17, 0.44], 0.008, 0.035);
    addLegs(g, [
      { z: 0.13, hip: [0.14, -0.05], knee: [0.27, -0.02], foot: [0.32, -0.15], dz: 0.06 },
      { z: -0.02, hip: [0.18, -0.05], knee: [0.3, -0.02], foot: [0.36, -0.15] },
      { z: -0.17, hip: [0.14, -0.05], knee: [0.27, -0.02], foot: [0.32, -0.15], dz: -0.06 },
    ], INK, 0.016);
  },

  dragonfly(g, parts) {
    put(g, ball, 0x22b5ad, [0, 0.01, 0.06], { scale: [0.15, 0.16, 0.26], outline: 1 });
    for (const s of [-1, 1]) put(g, ball, 0xd9ff7a, [s * 0.055, 0.045, 0.07], { scale: [0.045, 0.05, 0.16], rot: [0, s * 0.25, 0], castShadow: false });
    // Long segmented tail with bright bands
    for (let i = 0; i < 9; i++) {
      const r = 0.085 - i * 0.004 + (i === 8 ? 0.018 : 0);
      put(g, ball, i % 2 ? 0x178a94 : 0x2fd3c4, [0, 0.004 - i * i * 0.0012, -0.1 - i * 0.075], { scale: [r, r, 0.105], outline: 1 });
      if (i < 8) put(g, smallBall, 0xe6ff9a, [0, 0.036 - i * i * 0.0012, -0.1 - i * 0.075], { scale: [0.022, 0.018, 0.045], castShadow: false });
    }
    for (const s of [-1, 1]) put(g, tube([[s * 0.012, -0.08, -0.74], [s * 0.035, -0.085, -0.8]], 0.008), 0x178a94);
    // Head is nearly all eye
    put(g, ball, 0x2fd3c4, [0, 0.01, 0.225], { scale: [0.13, 0.12, 0.11], outline: 1 });
    for (const s of [-1, 1]) {
      put(g, ball, 0x2b6fd6, [s * 0.062, 0.03, 0.245], { scale: [0.125, 0.135, 0.13], outline: 1 });
      put(g, ball, 0x67b4ff, [s * 0.07, 0.056, 0.26], { scale: [0.085, 0.08, 0.09], castShadow: false });
      put(g, smallBall, new THREE.MeshBasicMaterial({ color: 0xffffff }), [s * 0.08, 0.085, 0.29], { scale: 0.028, castShadow: false });
    }
    addLegs(g, [
      { z: 0.14, hip: [0.04, -0.06], knee: [0.1, -0.1], foot: [0.07, -0.18], dz: 0.07 },
      { z: 0.07, hip: [0.04, -0.07], knee: [0.11, -0.11], foot: [0.08, -0.2] },
    ], INK, 0.008);
    const geo = wingSurface(0.66, 0.2, 0.02);
    for (const s of [-1, 1]) {
      addWing(g, parts, s, membraneMaterial(), geo, [0.04, 0.075, 0.11], -0.14, false);
      addWing(g, parts, s, membraneMaterial(), geo, [0.04, 0.07, -0.02], 0.16, false);
    }
  },

  grasshopper(g) {
    const green = 0x67c653;
    const dark = 0x3f9440;
    const lime = 0xb8ec6e;
    put(g, taper([[0, 0.1, 0.16], [0, 0.1, -0.08], [0, 0.05, -0.36]], 0.105, 0.035, { sides: 14 }), green, [0, 0, 0], { outline: 1 });
    for (let i = 0; i < 5; i++) put(g, new THREE.TorusGeometry(0.094 - i * 0.012, 0.007, 5, 18), dark, [0, 0.096 - i * 0.007, -0.05 - i * 0.055], { castShadow: false });
    // Saddle-shaped shield and folded leaf wings
    put(g, ball, 0x7ad661, [0, 0.13, 0.12], { scale: [0.235, 0.22, 0.24], outline: 1 });
    const wing = plate((s) => {
      s.moveTo(0.1, 0.02);
      s.quadraticCurveTo(-0.12, 0.13, -0.46, 0.04);
      s.quadraticCurveTo(-0.3, -0.07, 0.1, -0.06);
    }, 0.018, 10);
    for (const s of [-1, 1]) {
      put(g, wing, 0x52b04b, [s * 0.082, 0.16, 0.05], { rot: [0, Math.PI / 2 + s * 0.06, 0], scale: [-1, 1, 1], outline: 1 });
      put(g, tube([[s * 0.1, 0.17, 0.0], [s * 0.1, 0.175, -0.2], [s * 0.1, 0.19, -0.36]], 0.005), lime, [0, 0, 0], { castShadow: false });
    }
    // Long face, big eyes
    put(g, ball, 0x7ad661, [0, 0.16, 0.28], { scale: [0.17, 0.23, 0.17], rot: [0.25, 0, 0], outline: 1 });
    put(g, ball, lime, [0, 0.085, 0.325], { scale: [0.11, 0.09, 0.09], castShadow: false });
    addEyes(g, 0.075, 0.205, 0.315, 0.034, { white: 0 });
    addAntennae(g, [0.03, 0.26, 0.33], [0.09, 0.42, 0.4], [0.2, 0.5, 0.3], 0.007, 0.018, dark);
    // Spring-loaded hind legs
    for (const s of [-1, 1]) {
      put(g, taper([[s * 0.11, 0.1, 0.02], [s * 0.17, 0.27, -0.12], [s * 0.18, 0.36, -0.24]], 0.062, 0.026, { sides: 10 }), 0x55b548, [0, 0, 0], { outline: 1 });
      put(g, ball, dark, [s * 0.18, 0.36, -0.24], { scale: 0.065, outline: 1 });
      put(g, taper([[s * 0.18, 0.36, -0.24], [s * 0.19, 0.08, -0.3], [s * 0.2, -0.17, -0.36]], 0.021, 0.013), dark, [0, 0, 0], { outline: 1 });
      put(g, taper([[s * 0.2, -0.17, -0.36], [s * 0.21, -0.19, -0.26]], 0.014, 0.008), dark);
      for (let i = 0; i < 4; i++) put(g, cube3, lime, [s * (0.152 + i * 0.008), 0.18 + i * 0.045, -0.055 - i * 0.045], { scale: [0.05, 0.012, 0.05], rot: [-0.9, 0, 0], castShadow: false });
    }
    addLegs(g, [
      { z: 0.17, hip: [0.08, 0.06], knee: [0.18, 0.09], foot: [0.2, -0.17], dz: 0.09 },
      { z: 0.07, hip: [0.08, 0.05], knee: [0.19, 0.08], foot: [0.22, -0.17], dz: -0.02 },
    ], dark, 0.014);
  },

  firefly(g, parts) {
    put(g, ball, 0x4a3c58, [0, 0.0, 0.03], { scale: [0.17, 0.14, 0.24], outline: 1 });
    // Glowing lantern: three luminous segments
    for (let i = 0; i < 3; i++) {
      const r = 0.2 - i * 0.035;
      put(g, ball, new THREE.MeshBasicMaterial({ color: [0xffe14a, 0xfff07c, 0xfff9c4][i] }), [0, -0.012, -0.12 - i * 0.07], { scale: [r, r * 0.9, 0.12], outline: 1, castShadow: false });
    }
    // Red-orange collar and head
    put(g, ball, 0xf0764a, [0, 0.02, 0.14], { scale: [0.19, 0.13, 0.13], outline: 1 });
    put(g, ball, INK, [0, 0.01, 0.215], { scale: [0.12, 0.11, 0.1], outline: 1 });
    addEyes(g, 0.04, 0.03, 0.245, 0.016, { white: 0.028 });
    addAntennae(g, [0.03, 0.05, 0.25], [0.08, 0.13, 0.31], [0.16, 0.14, 0.35], 0.007, 0.022);
    // Raised wing cases with a golden edge
    for (const s of [-1, 1]) {
      put(g, ball, 0x3a3046, [s * 0.12, 0.13, 0.02], { scale: [0.12, 0.035, 0.32], rot: [0.35, s * 0.65, s * 0.75], outline: 1 });
      put(g, ball, 0xf7c64c, [s * 0.128, 0.122, 0.02], { scale: [0.132, 0.02, 0.334], rot: [0.35, s * 0.65, s * 0.75], castShadow: false });
    }
    addLegs(g, [
      { z: 0.1, hip: [0.05, -0.05], knee: [0.12, -0.07], foot: [0.12, -0.15], dz: 0.04 },
      { z: 0.0, hip: [0.05, -0.05], knee: [0.13, -0.07], foot: [0.13, -0.15], dz: -0.04 },
    ], INK, 0.009);
    const geo = wingSurface(0.4, 0.17, 0.02);
    for (const s of [-1, 1]) addWing(g, parts, s, membraneMaterial(), geo, [0.04, 0.08, 0.05], 0.3, false);
    parts.glow = addGlow(g, 0xffe04a, [0, -0.01, -0.19]);
    parts.glowSize = 1.35;
  },

  rhino_beetle(g) {
    const shellCol = 0x8a4a28;
    const deep = 0x54290f;
    const dome = shadeByHeight(new THREE.SphereGeometry(0.5, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), 0.72, 1.14);
    put(g, dome, shellCol, [0, 0, -0.1], { scale: [0.44, 0.4, 0.56], outline: 1 });
    put(g, ball, 0x3a1c0c, [0, -0.05, -0.08], { scale: [0.41, 0.16, 0.52] });
    // Seam, shell grooves and a glossy highlight
    const arc = (x, r = 0.007) => put(g, tube(Array.from({ length: 7 }, (_, i) => {
      const a = 0.5 + (i / 6) * (Math.PI - 0.75);
      const k = Math.sqrt(Math.max(0, 1 - (x / 0.22) ** 2));
      return [x, Math.sin(a) * 0.2 * k + 0.001, -0.1 + Math.cos(a) * 0.28 * k];
    }), r, { segments: 14, sides: 5 }), deep, [0, 0, 0], { castShadow: false });
    arc(0, 0.01);
    for (const x of [-0.13, -0.07, 0.07, 0.13]) arc(x, 0.005);
    for (const s of [-1, 1]) addSpot(g, [0.22, 0.2, 0.28], [0, 0, -0.1], s * 1.1, 0.95, 0.05, 0xe2a070, 2.1);
    // Thorax shield with its own short horn
    put(g, ball, 0x74391c, [0, 0.03, 0.17], { scale: [0.4, 0.33, 0.27], outline: 1 });
    put(g, taper([[0, 0.17, 0.15], [0, 0.26, 0.22], [0, 0.28, 0.31]], 0.05, 0.014, { sides: 10 }), deep, [0, 0, 0], { outline: 1 });
    // Head and the great forked horn
    put(g, ball, deep, [0, -0.01, 0.32], { scale: [0.23, 0.18, 0.19], outline: 1 });
    put(g, taper([[0, 0.02, 0.37], [0, 0.1, 0.5], [0, 0.27, 0.56], [0, 0.4, 0.49]], 0.052, 0.027, { segments: 14, sides: 10 }), deep, [0, 0, 0], { outline: 1 });
    for (const s of [-1, 1]) put(g, taper([[0, 0.38, 0.505], [s * 0.05, 0.46, 0.46], [s * 0.1, 0.49, 0.4]], 0.028, 0.008), deep, [0, 0, 0], { outline: 1 });
    addEyes(g, 0.09, 0.025, 0.37, 0.018, { white: 0.034 });
    addAntennae(g, [0.07, -0.03, 0.39], [0.13, -0.02, 0.45], [0.17, 0.02, 0.47], 0.009, 0.04, deep);
    addLegs(g, [
      { z: 0.16, hip: [0.14, -0.05], knee: [0.3, 0.0], foot: [0.36, -0.2], dz: 0.1 },
      { z: -0.02, hip: [0.18, -0.06], knee: [0.34, 0.0], foot: [0.42, -0.2] },
      { z: -0.2, hip: [0.15, -0.06], knee: [0.31, 0.0], foot: [0.38, -0.2], dz: -0.12 },
    ], deep, 0.022);
  },

  orchid_mantis(g) {
    const pink = 0xff9dc0;
    const pale = 0xfff0f5;
    const rose = 0xee5f95;
    // Petal-striped abdomen curling upward
    for (let i = 0; i < 5; i++) {
      const r = 0.24 - i * 0.034;
      put(g, ball, i % 2 ? pale : 0xffb7d0, [0, 0.07 + i * i * 0.009, -0.06 - i * 0.062], { scale: [r, r * 0.72, 0.12], outline: 1 });
    }
    // Folded petal wings
    const petal = plate((s) => {
      s.moveTo(0, 0);
      s.bezierCurveTo(0.13, 0.04, 0.17, 0.26, 0, 0.42);
      s.bezierCurveTo(-0.17, 0.26, -0.13, 0.04, 0, 0);
    }, 0.02, 12);
    for (const s of [-1, 1]) {
      put(g, petal, pale, [s * 0.05, 0.17, 0.0], { rot: [-1.35, 0, s * 0.24], scale: 0.95, outline: 1 });
      put(g, petal, pink, [s * 0.055, 0.186, -0.02], { rot: [-1.35, 0, s * 0.24], scale: [0.5, 0.72, 1], castShadow: false });
    }
    put(g, taper([[0, 0.1, 0.02], [0, 0.22, 0.09], [0, 0.35, 0.13]], 0.06, 0.036, { sides: 12 }), pale, [0, 0, 0], { outline: 1 });
    put(g, ball, 0x8fd07a, [0, 0.27, 0.135], { scale: [0.1, 0.035, 0.05], castShadow: false });
    // Heart-shaped head with big wide-set eyes
    put(g, ball, 0xffc6da, [0, 0.405, 0.16], { scale: [0.2, 0.15, 0.13], outline: 1 });
    put(g, ball, 0xffc6da, [0, 0.355, 0.18], { scale: [0.1, 0.12, 0.09], castShadow: false });
    for (const s of [-1, 1]) {
      put(g, ball, 0xb04e86, [s * 0.09, 0.435, 0.175], { scale: [0.085, 0.105, 0.09], rot: [0, 0, -s * 0.4], outline: 1 });
      put(g, smallBall, INK, [s * 0.1, 0.435, 0.212], { scale: 0.034, castShadow: false });
      put(g, smallBall, new THREE.MeshBasicMaterial({ color: 0xffffff }), [s * 0.108, 0.457, 0.213], { scale: 0.022, castShadow: false });
    }
    addAntennae(g, [0.025, 0.465, 0.19], [0.05, 0.56, 0.25], [0.12, 0.63, 0.25], 0.006, 0, rose);
    // Raptorial forelegs folded in "prayer"
    for (const s of [-1, 1]) {
      put(g, taper([[s * 0.05, 0.25, 0.12], [s * 0.14, 0.2, 0.2], [s * 0.13, 0.13, 0.29]], 0.032, 0.036, { sides: 9 }), pink, [0, 0, 0], { outline: 1 });
      put(g, taper([[s * 0.13, 0.13, 0.29], [s * 0.1, 0.25, 0.33], [s * 0.07, 0.32, 0.29]], 0.036, 0.009, { sides: 9 }), rose, [0, 0, 0], { outline: 1 });
      for (let i = 0; i < 3; i++) put(g, smallBall, pale, [s * (0.12 - i * 0.012), 0.18 + i * 0.04, 0.345 - i * 0.004], { scale: [0.012, 0.012, 0.035], castShadow: false });
      // Walking legs with petal lobes
      for (const [z, dz] of [[0.02, 0.14], [-0.08, -0.12]]) {
        put(g, taper([[s * 0.06, 0.1, z], [s * 0.2, 0.17, z + dz * 0.5], [s * 0.27, -0.1, z + dz], [s * 0.29, -0.27, z + dz * 1.2]], 0.021, 0.01), 0xffb7d0, [0, 0, 0], { outline: 1 });
        put(g, petal, pink, [s * 0.15, 0.1, z + dz * 0.4], { rot: [0.2, s * 0.6, -s * 1.1], scale: [0.62, 0.42, 1], outline: 1 });
      }
    }
  },
};

// Display scale: bigger than life so each species reads clearly from the trailing camera
const MODEL_SCALE = {
  morpho: 1.05, luna_moth: 1.05, ladybug: 0.95, dragonfly: 1.05,
  grasshopper: 1.05, firefly: 1.1, rhino_beetle: 1.05, orchid_mantis: 1.05,
};

export function buildInsectBody(speciesId, parts) {
  const body = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(MODEL_SCALE[speciesId] || 1);
  body.add(inner);
  BUILDERS[speciesId](inner, parts);
  bakeStaticMeshes(inner);
  return body;
}

// Render each finished 3D model once as a transparent specimen portrait for Buku Serangga
export function renderSpeciesPortraits(speciesIds, size = 256) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b4a4, 2.1));
  const sun = new THREE.DirectionalLight(0xfff3dc, 1.8);
  sun.position.set(-1.5, 3, 2.2);
  scene.add(sun);
  const portraits = {};
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();
  for (const id of speciesIds) {
    const parts = { wingsL: [], wingsR: [], glow: null };
    const model = buildInsectBody(id, parts);
    if (parts.glow) parts.glow.removeFromParent();
    for (const w of parts.wingsL) w.rotation.z = -0.3;
    for (const w of parts.wingsR) w.rotation.z = 0.3;
    scene.add(model);
    model.updateMatrixWorld(true);
    box.setFromObject(model).getBoundingSphere(sphere);
    const winged = parts.wingsL.length > 0;
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
    cam.position.set(winged ? 0.32 : 0.75, winged ? 1.15 : 0.55, 0.85).normalize()
      .multiplyScalar((sphere.radius * (winged ? 0.74 : 0.78)) / Math.sin(THREE.MathUtils.degToRad(12))).add(sphere.center);
    cam.lookAt(sphere.center);
    renderer.render(scene, cam);
    portraits[id] = canvas.toDataURL('image/png');
    scene.remove(model);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}
