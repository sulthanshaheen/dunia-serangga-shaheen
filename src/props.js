import * as THREE from 'three';
import {
  createRng,
  latLonToDir,
  sphericalAngle,
  orientObjectOnSphere,
  makeStylizedMesh,
  createToonMaterial,
} from './utils.js?v=3';
import {
  LANDMARKS,
  BRIDGES,
  BRIDGE_INFO,
  STREAM_SAMPLES,
  WATER_RADIUS,
  getTerrainRadius,
  getWalkableRadius,
  getBiomeInfo,
  isOnBridge,
  isNearBridgeApproach,
} from './planet.js?v=3';

const geoCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const geoSphere = new THREE.IcosahedronGeometry(0.5, 2);
const geoLowSphere = new THREE.IcosahedronGeometry(0.5, 1);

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

// Cozy stylized houses (supports single-story cottages, 2-story townhouses & terrace houses!)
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

  // Stone plinth foundation so houses sit snugly on the curved sphere
  const plinth = makeStylizedMesh(
    new THREE.BoxGeometry(w + 0.28, 0.78, d + 0.28),
    0xb8b1a7,
    { outline: 0.03 }
  );
  plinth.position.y = 0.04;
  g.add(plinth);

  // Main facade
  const body = makeStylizedMesh(
    new THREE.BoxGeometry(w, totalH, d),
    wallColor,
    { outline: 0.035 }
  );
  body.position.y = totalH * 0.5 + 0.35;
  g.add(body);

  if (flatRoof) {
    // Cozy Messenger-style terraced roof with low parapet + potted rooftop plant!
    const rim = makeStylizedMesh(new THREE.BoxGeometry(w + 0.2, 0.28, d + 0.2), roofColor, { outline: 0.035 });
    rim.position.y = totalH + 0.45;
    g.add(rim);
    const pot = makeStylizedMesh(new THREE.CylinderGeometry(0.24, 0.18, 0.28, 7), 0xc76b4c, { outline: 0.05 });
    pot.position.set(w * 0.24, totalH + 0.72, d * 0.2);
    g.add(pot);
    const bush = makeStylizedMesh(geoLowSphere, 0x5ca65e, { outline: 0.05 });
    bush.scale.setScalar(0.55);
    bush.position.set(w * 0.24, totalH + 0.96, d * 0.2);
    g.add(bush);
  } else {
    const roofH = stories === 2 ? 1.35 : 1.42;
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.82, roofH, 4);
    const roof = makeStylizedMesh(roofGeo, roofColor, { outline: 0.035 });
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((w / Math.max(w, d)) * 1.08, 1, (d / Math.max(w, d)) * 1.08);
    roof.position.y = totalH + 0.35 + roofH * 0.46;
    g.add(roof);
  }

  // Front door + brass knob + striped awning
  const door = makeStylizedMesh(new THREE.BoxGeometry(0.64, 1.12, 0.14), trimColor, { outline: 0.04 });
  door.position.set(0, 0.91, d * 0.5 + 0.02);
  g.add(door);

  const knob = makeStylizedMesh(geoSphere, 0xf2c14e, { castShadow: false });
  knob.scale.setScalar(0.11);
  knob.position.set(0.19, 0.88, d * 0.5 + 0.11);
  g.add(knob);

  const awning = makeStylizedMesh(new THREE.BoxGeometry(1.12, 0.13, 0.62), awningColor, { outline: 0.04 });
  awning.position.set(0, 1.58, d * 0.5 + 0.24);
  awning.rotation.x = 0.28;
  g.add(awning);

  // Warm windows (ground + optional 2nd floor + tiny balcony!)
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
  const frameMat = createToonMaterial(trimColor);
  const addWindow = (x, y, z, rotY = 0) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.1), frameMat);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.12), winMat);
    wg.add(frame, glass);
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    g.add(wg);
  };

  addWindow(-w * 0.29, 1.35, d * 0.5 + 0.02, 0);
  addWindow(w * 0.29, 1.35, d * 0.5 + 0.02, 0);
  addWindow(w * 0.5 + 0.02, 1.35, 0, Math.PI / 2);
  addWindow(-w * 0.5 - 0.02, 1.35, 0, Math.PI / 2);

  if (stories === 2) {
    addWindow(-w * 0.24, 2.65, d * 0.5 + 0.02, 0);
    addWindow(w * 0.24, 2.65, d * 0.5 + 0.02, 0);
    // Cute wooden balcony ledge
    const balc = makeStylizedMesh(new THREE.BoxGeometry(w * 0.68, 0.12, 0.45), trimColor, { outline: 0.045 });
    balc.position.set(0, 2.25, d * 0.5 + 0.22);
    g.add(balc);
    const rail = makeStylizedMesh(new THREE.BoxGeometry(w * 0.68, 0.28, 0.06), trimColor, { castShadow: false });
    rail.position.set(0, 2.44, d * 0.5 + 0.42);
    g.add(rail);
  }

  // Cute front flower box under window
  const box = makeStylizedMesh(new THREE.BoxGeometry(0.62, 0.16, 0.22), 0xb86b4b, { castShadow: false });
  box.position.set(-w * 0.29, 0.96, d * 0.5 + 0.14);
  g.add(box);
  const f1 = makeStylizedMesh(geoLowSphere, 0xff7b89, { castShadow: false });
  f1.scale.setScalar(0.18);
  f1.position.set(-w * 0.36, 1.1, d * 0.5 + 0.14);
  const f2 = makeStylizedMesh(geoLowSphere, 0xffd166, { castShadow: false });
  f2.scale.setScalar(0.18);
  f2.position.set(-w * 0.22, 1.1, d * 0.5 + 0.14);
  g.add(f1, f2);

  if (hasChimney) {
    const chim = makeStylizedMesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), 0xc77d63, { outline: 0.045 });
    chim.position.set(w * 0.26, totalH + 0.98, -d * 0.15);
    g.add(chim);
  }

  if (isMuseum) {
    const signBoard = makeStylizedMesh(new THREE.BoxGeometry(1.15, 0.55, 0.12), 0xf6dfaa, { outline: 0.05 });
    signBoard.position.set(0, totalH + 0.1, d * 0.5 + 0.14);
    g.add(signBoard);
    const emblem = makeStylizedMesh(geoSphere, 0x3b8c6e, { castShadow: false });
    emblem.scale.set(0.34, 0.22, 0.18);
    emblem.position.set(0, totalH + 0.1, d * 0.5 + 0.23);
    g.add(emblem);
  }

  return g;
}

// Build a vibrant market vendor stall (Kios Pedagang Buah / Kios Bunga!)
function buildMarketStall(type = 'fruit') {
  const g = new THREE.Group();
  const woodMat = createToonMaterial(0x8c5e3c);
  const lightWood = createToonMaterial(0xc4925e);

  // Base counter
  const counter = makeStylizedMesh(new THREE.BoxGeometry(2.15, 0.88, 1.05), woodMat, { outline: 0.04 });
  counter.position.y = 0.44;
  g.add(counter);

  const tabletop = makeStylizedMesh(new THREE.BoxGeometry(2.3, 0.12, 1.2), lightWood, { outline: 0.04 });
  tabletop.position.y = 0.92;
  g.add(tabletop);

  // 4 corner poles (raised slightly so vendors are always super visible under the striped canopy!)
  for (const sx of [-0.98, 0.98]) {
    for (const sz of [-0.46, 0.46]) {
      const pole = makeStylizedMesh(new THREE.CylinderGeometry(0.06, 0.06, 2.45, 6), woodMat, { outline: 0.05 });
      pole.position.set(sx, 1.22, sz);
      g.add(pole);
    }
  }

  // Striped colorful awning roof (5 alternating fabric panels!)
  const colA = type === 'fruit' ? 0xe05a47 : 0x56a88c;
  const colB = 0xfff6e0;
  for (let i = 0; i < 5; i++) {
    const strip = makeStylizedMesh(
      new THREE.BoxGeometry(0.48, 0.08, 1.65),
      i % 2 === 0 ? colA : colB,
      { outline: 0.035 }
    );
    strip.position.set(-0.96 + i * 0.48, 2.42, 0.08);
    strip.rotation.x = 0.16;
    g.add(strip);
  }

  // Goods displayed on counter!
  if (type === 'fruit') {
    const crates = [
      [-0.68, 0xff9f43], // oranges
      [0.0, 0xe84a4a],   // apples
      [0.68, 0x62b856],  // melons / veggies
    ];
    for (const [cx, itemCol] of crates) {
      const crate = makeStylizedMesh(new THREE.BoxGeometry(0.56, 0.22, 0.56), lightWood, { outline: 0.04 });
      crate.position.set(cx, 1.08, 0.12);
      g.add(crate);
      for (let k = 0; k < 4; k++) {
        const fruit = makeStylizedMesh(geoLowSphere, itemCol, { castShadow: false });
        fruit.scale.setScalar(0.18);
        fruit.position.set(
          cx + (k % 2 === 0 ? -0.11 : 0.11),
          1.22 + (k === 3 ? 0.08 : 0),
          0.12 + (k < 2 ? -0.1 : 0.1)
        );
        g.add(fruit);
      }
    }
    // Side crate on ground
    const floorCrate = makeStylizedMesh(new THREE.BoxGeometry(0.55, 0.46, 0.55), lightWood, { outline: 0.05 });
    floorCrate.position.set(1.38, 0.23, 0.15);
    g.add(floorCrate);
  } else {
    // Flower vendor stall with colorful potted bouquets!
    const flowerCols = [0xff7b9c, 0xffd166, 0xb892ff, 0x73c2fb, 0xff9f68];
    for (let i = 0; i < 5; i++) {
      const x = -0.82 + i * 0.41;
      const pot = makeStylizedMesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 7), 0xc97355, { castShadow: false });
      pot.position.set(x, 1.1, 0.14);
      g.add(pot);
      const bloom = makeStylizedMesh(geoLowSphere, flowerCols[i], { outline: 0.05, castShadow: false });
      bloom.scale.setScalar(0.28);
      bloom.position.set(x, 1.32, 0.14);
      g.add(bloom);
    }
  }

  // Warm hanging stall lantern
  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15, 0),
    new THREE.MeshBasicMaterial({ color: 0xffeb99 })
  );
  lantern.position.set(-0.92, 1.92, 0.62);
  g.add(lantern);

  return g;
}

// Cozy Park Wooden Bench (used in Taman Kenanga!)
function buildParkBench() {
  const g = new THREE.Group();
  const wood = createToonMaterial(0xa8754c);
  const iron = createToonMaterial(0x3f4252);

  const seat = makeStylizedMesh(new THREE.BoxGeometry(1.65, 0.12, 0.55), wood, { outline: 0.04 });
  seat.position.set(0, 0.48, 0);
  g.add(seat);

  const back = makeStylizedMesh(new THREE.BoxGeometry(1.65, 0.44, 0.1), wood, { outline: 0.04 });
  back.position.set(0, 0.78, -0.24);
  back.rotation.x = -0.14;
  g.add(back);

  for (const sx of [-0.66, 0.66]) {
    const leg = makeStylizedMesh(new THREE.BoxGeometry(0.12, 0.48, 0.5), iron, { outline: 0.05 });
    leg.position.set(sx, 0.24, 0);
    g.add(leg);
  }
  return g;
}

// Cozy Park Gazebo / Flower Pergola for Taman Kenanga
function buildParkGazebo() {
  const g = new THREE.Group();
  const floor = makeStylizedMesh(new THREE.CylinderGeometry(1.75, 1.92, 0.36, 8), 0xe6dcc8, { outline: 0.035 });
  floor.position.y = 0.14;
  g.add(floor);

  const postMat = createToonMaterial(0xf7efe0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = makeStylizedMesh(new THREE.CylinderGeometry(0.09, 0.1, 2.35, 6), postMat, { outline: 0.045 });
    post.position.set(Math.cos(a) * 1.45, 1.45, Math.sin(a) * 1.45);
    g.add(post);
  }

  const roof = makeStylizedMesh(new THREE.ConeGeometry(2.25, 1.25, 8), 0x5c9e82, { outline: 0.035 });
  roof.position.y = 3.15;
  g.add(roof);

  // Cute climbing flower clusters around gazebo roof rim
  const bloomCols = [0xff9eb5, 0xffe07d, 0xffb3c6];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const b = makeStylizedMesh(geoLowSphere, bloomCols[i % bloomCols.length], { castShadow: false });
    b.scale.setScalar(0.32);
    b.position.set(Math.cos(a) * 1.65, 2.52, Math.sin(a) * 1.65);
    g.add(b);
  }
  return g;
}

// Narrow Jalan Tikus Archway with festive pastel bunting flags overhead!
function buildAlleyBuntingArch() {
  const g = new THREE.Group();
  const poleMat = createToonMaterial(0x7c573c);
  for (const sx of [-1.22, 1.22]) {
    const post = makeStylizedMesh(new THREE.CylinderGeometry(0.07, 0.09, 2.65, 6), poleMat, { outline: 0.05 });
    post.position.set(sx, 1.28, 0);
    g.add(post);
  }
  const beam = makeStylizedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.56, 6), poleMat, { castShadow: false });
  beam.rotation.z = Math.PI / 2;
  beam.position.set(0, 2.55, 0);
  g.add(beam);

  const flagCols = [0xf26b5b, 0xffd166, 0x6ac47e, 0x62b6cb, 0xf28eb2];
  for (let i = 0; i < 5; i++) {
    const x = -0.84 + i * 0.42;
    const sag = Math.cos((x / 1.1) * Math.PI * 0.5) * 0.18;
    const flag = makeStylizedMesh(new THREE.ConeGeometry(0.16, 0.32, 3), flagCols[i], { castShadow: false });
    flag.rotation.x = Math.PI;
    flag.position.set(x, 2.38 - sag, 0);
    g.add(flag);
  }
  return g;
}

// Small neighborhood details: Picket fence, Stacked crates, Potted plants, Mailbox
function buildPicketFence(segments = 4) {
  const g = new THREE.Group();
  const mat = createToonMaterial(0xf7efe0);
  const totalW = segments * 0.45;
  const rail1 = makeStylizedMesh(new THREE.BoxGeometry(totalW, 0.08, 0.07), mat, { castShadow: false });
  rail1.position.y = 0.55;
  const rail2 = makeStylizedMesh(new THREE.BoxGeometry(totalW, 0.08, 0.07), mat, { castShadow: false });
  rail2.position.y = 0.25;
  g.add(rail1, rail2);

  for (let i = 0; i <= segments; i++) {
    const x = -totalW * 0.5 + i * 0.45;
    const picket = makeStylizedMesh(new THREE.BoxGeometry(0.11, 0.78, 0.08), mat, { outline: 0.04 });
    picket.position.set(x, 0.39, 0);
    g.add(picket);
  }
  return g;
}

function buildAlleyClutter(rng) {
  const g = new THREE.Group();
  const crateMat = createToonMaterial(0xb98553);
  const c1 = makeStylizedMesh(new THREE.BoxGeometry(0.52, 0.48, 0.52), crateMat, { outline: 0.05 });
  c1.position.set(0, 0.24, 0);
  g.add(c1);

  if (rng() > 0.4) {
    const pot = makeStylizedMesh(new THREE.CylinderGeometry(0.18, 0.14, 0.26, 7), 0xc96b4c, { outline: 0.05 });
    pot.position.set(0.42, 0.13, 0.08);
    g.add(pot);
    const leaf = makeStylizedMesh(geoLowSphere, 0x5ca65c, { castShadow: false });
    leaf.scale.setScalar(0.36);
    leaf.position.set(0.42, 0.36, 0.08);
    g.add(leaf);
  } else {
    const c2 = makeStylizedMesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), 0xd4a46e, { outline: 0.05 });
    c2.position.set(0.05, 0.65, 0);
    c2.rotation.y = 0.4;
    g.add(c2);
  }
  return g;
}

function buildTrimmedBush(rng, flowering = false) {
  const g = new THREE.Group();
  const s = 0.65 + rng() * 0.45;
  const col = rng() > 0.5 ? 0x59a65e : 0x4c9159;
  const b1 = makeStylizedMesh(geoSphere, col, { outline: 0.045 });
  b1.scale.set(s * 1.25, s * 0.9, s * 1.15);
  b1.position.y = s * 0.38;
  g.add(b1);

  if (flowering) {
    const fCol = rng() > 0.5 ? 0xff9eb5 : 0xffe066;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rng();
      const fl = makeStylizedMesh(geoLowSphere, fCol, { castShadow: false });
      fl.scale.setScalar(0.16);
      fl.position.set(Math.cos(a) * s * 0.45, s * 0.52, Math.sin(a) * s * 0.45);
      g.add(fl);
    }
  }
  return g;
}

// Layered stylized pine tree for Hutan Rindang
function buildPineTree(rng) {
  const g = new THREE.Group();
  const hScale = 0.82 + rng() * 0.78;
  const trunkH = 1.65 * hScale;

  const trunk = makeStylizedMesh(new THREE.CylinderGeometry(0.19, 0.34, trunkH, 7), 0x78533b, { outline: 0.045 });
  trunk.position.y = trunkH * 0.5 - 0.18;
  g.add(trunk);

  const greens = [0x2e6f56, 0x387d5c, 0x2a614d, 0x458b5c];
  const baseGreen = greens[Math.floor(rng() * greens.length)];

  for (let i = 0; i < 3; i++) {
    const t = i / 2;
    const rad = (1.52 - t * 0.6) * (0.86 + rng() * 0.24);
    const ch = (1.62 - t * 0.24) * hScale;
    const cone = makeStylizedMesh(
      new THREE.ConeGeometry(rad, ch, 7),
      new THREE.Color(baseGreen).offsetHSL(0, 0, t * 0.045),
      { outline: 0.04 }
    );
    cone.position.y = trunkH * 0.75 + i * (0.94 * hScale);
    cone.rotation.y = rng() * Math.PI;
    g.add(cone);
  }
  return g;
}

// Fluffy storybook canopy tree (green, autumn gold, or soft pink sakura for Taman Kenanga!)
function buildCanopyTree(rng, mode = 'green') {
  const g = new THREE.Group();
  const hScale = 0.85 + rng() * 0.5;
  const trunkH = 1.95 * hScale;

  const trunk = makeStylizedMesh(new THREE.CylinderGeometry(0.21, 0.36, trunkH, 7), 0x7d5a44, { outline: 0.045 });
  trunk.position.y = trunkH * 0.5 - 0.18;
  g.add(trunk);

  const palettes = {
    green: [0x589b5a, 0x6cb061, 0x4a8a55, 0x7bc26c],
    autumn: [0xe5a44b, 0xdf7c4f, 0xd9b84e],
    blossom: [0xffb7cc, 0xffc8d8, 0xf7a1bc],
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
    const col = new THREE.Color(mainCol).offsetHSL(0, 0, (idx % 3 - 1) * 0.025);
    const puff = makeStylizedMesh(geoSphere, col, { outline: 0.04 });
    puff.scale.setScalar(s * 1.88 * (0.88 + rng() * 0.2));
    puff.position.set(x, y, z);
    g.add(puff);
  });
  return g;
}

// Build scenic timber Lookout Deck + Brass Telescope + Fluttering Pennant atop Bukit Pandang!
function buildLookoutPavilion() {
  const g = new THREE.Group();
  const wood = createToonMaterial(0x9e6f47);
  const darkWood = createToonMaterial(0x744e32);
  const brass = createToonMaterial(0xe6b84c);

  // Raised circular wooden observation deck
  const deck = makeStylizedMesh(new THREE.CylinderGeometry(1.75, 1.92, 0.34, 10), wood, { outline: 0.035 });
  deck.position.y = 0.14;
  g.add(deck);

  // Low wooden balustrade around the back half (leaving front wide open to walk onto!)
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.65 + (i / 5) * Math.PI * 1.1;
    const post = makeStylizedMesh(new THREE.CylinderGeometry(0.075, 0.085, 0.88, 6), darkWood, { outline: 0.05 });
    post.position.set(Math.cos(a) * 1.56, 0.68, Math.sin(a) * 1.56);
    g.add(post);
  }

  // Tall wooden pennant mast with fluttering coral-cream wind flag
  const mast = makeStylizedMesh(new THREE.CylinderGeometry(0.06, 0.09, 3.25, 7), darkWood, { outline: 0.05 });
  mast.position.set(-1.15, 1.82, -0.65);
  g.add(mast);

  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(-1.15, 3.25, -0.65);
  const flag = makeStylizedMesh(new THREE.ConeGeometry(0.28, 1.05, 3), 0xdf6b52, { outline: 0.05, castShadow: false });
  flag.rotation.z = -Math.PI / 2;
  flag.position.x = 0.54;
  pennantPivot.add(flag);
  g.add(pennantPivot);

  // Brass insect-watching telescope on a tripod facing out over the valley
  const tripod = makeStylizedMesh(new THREE.CylinderGeometry(0.05, 0.24, 1.05, 6), darkWood, { outline: 0.05 });
  tripod.position.set(0.82, 0.78, -0.42);
  g.add(tripod);

  const scope = makeStylizedMesh(new THREE.CylinderGeometry(0.11, 0.075, 0.76, 8), brass, { outline: 0.05 });
  scope.rotation.x = Math.PI / 2 - 0.16;
  scope.position.set(0.82, 1.36, -0.42);
  g.add(scope);

  // Cozy trail wooden bench on the side
  const bench = buildParkBench();
  bench.scale.setScalar(0.86);
  bench.position.set(-0.22, 0.26, -1.02);
  g.add(bench);

  return { group: g, pennantPivot };
}

function buildWindmill() {
  const g = new THREE.Group();
  const base = makeStylizedMesh(new THREE.CylinderGeometry(1.7, 2.05, 1.1, 10), 0xb8b1a7, { outline: 0.035 });
  base.position.y = 0.25;
  g.add(base);

  const tower = makeStylizedMesh(new THREE.CylinderGeometry(1.05, 1.65, 4.4, 10), 0xfbf0dc, { outline: 0.035 });
  tower.position.y = 2.9;
  g.add(tower);

  const cap = makeStylizedMesh(new THREE.ConeGeometry(1.35, 1.55, 10), 0xd46a51, { outline: 0.04 });
  cap.position.y = 5.75;
  g.add(cap);

  const door = makeStylizedMesh(new THREE.BoxGeometry(0.75, 1.25, 0.2), 0x7a5138, { outline: 0.04 });
  door.position.set(0, 1.35, 1.55);
  g.add(door);

  const rotor = new THREE.Group();
  rotor.position.set(0, 4.55, 1.22);
  const hub = makeStylizedMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.45, 8), 0x6b4730, { outline: 0.05 });
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = makeStylizedMesh(new THREE.BoxGeometry(0.14, 2.75, 0.1), 0x7a5237, { outline: 0.04 });
    spar.position.y = 1.45;
    arm.add(spar);

    const sail = makeStylizedMesh(new THREE.BoxGeometry(0.72, 2.1, 0.06), 0xfff8e7, { outline: 0.04 });
    sail.position.set(0.4, 1.65, 0.03);
    arm.add(sail);
    rotor.add(arm);
  }
  g.add(rotor);
  return { group: g, rotor };
}

function buildLanternPost(isForest = false) {
  const g = new THREE.Group();
  const col = isForest ? 0x5c4635 : 0x454354;
  const post = makeStylizedMesh(new THREE.CylinderGeometry(0.065, 0.1, 2.25, 6), col, { outline: 0.05 });
  post.position.y = 0.98;
  g.add(post);

  const arm = makeStylizedMesh(new THREE.BoxGeometry(0.58, 0.075, 0.075), col, { outline: 0.05 });
  arm.position.set(0.24, 2.02, 0);
  g.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19, 0),
    new THREE.MeshBasicMaterial({ color: isForest ? 0xffef99 : 0xffe49c })
  );
  bulb.position.set(0.46, 1.76, 0);
  g.add(bulb);
  return { group: g, bulb };
}

function buildMushroom(rng) {
  const g = new THREE.Group();
  const s = 0.55 + rng() * 0.72;
  const stem = makeStylizedMesh(new THREE.CylinderGeometry(0.14, 0.22, 0.58, 7), 0xf8eed9, { outline: 0.05 });
  stem.position.y = 0.25;
  g.add(stem);

  const capColors = [0xd9594c, 0xe89843, 0xb565a7];
  const cap = makeStylizedMesh(
    new THREE.SphereGeometry(0.48, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
    capColors[Math.floor(rng() * capColors.length)],
    { outline: 0.045 }
  );
  cap.position.y = 0.42;
  g.add(cap);

  const spotMat = new THREE.MeshBasicMaterial({ color: 0xfff8ea });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng() * 0.6;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), spotMat);
    spot.position.set(Math.cos(a) * 0.32, 0.66, Math.sin(a) * 0.32);
    g.add(spot);
  }
  g.scale.setScalar(s);
  return g;
}

function buildBoulder(rng) {
  const g = new THREE.Group();
  const s = 0.6 + rng() * 0.9;
  const rock = makeStylizedMesh(geoLowSphere, 0x8e9694, { outline: 0.04 });
  rock.scale.set(s * 1.45, s * 0.95, s * 1.25);
  rock.position.y = s * 0.22;
  rock.rotation.set(rng(), rng() * Math.PI, rng());
  g.add(rock);

  const moss = makeStylizedMesh(geoLowSphere, 0x6ba862, { castShadow: false });
  moss.scale.set(s * 1.05, s * 0.35, s * 0.95);
  moss.position.y = s * 0.58;
  g.add(moss);
  return { group: g, radius: s * 0.7 };
}

function buildFallenLog(rng) {
  const g = new THREE.Group();
  const len = 2.4 + rng() * 1.2;
  const log = makeStylizedMesh(new THREE.CylinderGeometry(0.32, 0.38, len, 8), 0x6f4d36, { outline: 0.045 });
  log.rotation.z = Math.PI / 2;
  log.position.y = 0.22;
  g.add(log);

  const moss = makeStylizedMesh(geoLowSphere, 0x5c9e58, { castShadow: false });
  moss.scale.set(0.8, 0.22, 0.45);
  moss.position.set(0.2, 0.5, 0);
  g.add(moss);
  return g;
}

function buildTownCenterpiece() {
  const g = new THREE.Group();
  const basin = makeStylizedMesh(new THREE.CylinderGeometry(1.48, 1.68, 0.55, 10), 0xd4cdc3, { outline: 0.035 });
  basin.position.y = 0.2;
  g.add(basin);

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.24, 1.24, 0.12, 10),
    new THREE.MeshBasicMaterial({ color: 0x6dd5dc })
  );
  water.position.y = 0.46;
  g.add(water);

  const pillar = makeStylizedMesh(new THREE.CylinderGeometry(0.28, 0.38, 1.35, 8), 0xe2dbd1, { outline: 0.045 });
  pillar.position.y = 0.95;
  g.add(pillar);

  const statue = new THREE.Group();
  statue.position.y = 1.85;
  const wingGeo = new THREE.BoxGeometry(0.42, 0.28, 0.05);
  const wL = makeStylizedMesh(wingGeo, 0xf2c14e, { outline: 0.06 });
  wL.position.set(-0.22, 0.05, 0);
  wL.rotation.z = 0.35;
  const wR = makeStylizedMesh(wingGeo, 0xf2c14e, { outline: 0.06 });
  wR.position.set(0.22, 0.05, 0);
  wR.rotation.z = -0.35;
  statue.add(wL, wR);
  g.add(statue);

  return { group: g, statue };
}

// Build ALL 3 arched bridges across Pond & Winding Stream (seamless bank ramps + continuous side rails!)
function buildAllBridges(parent) {
  for (const br of BRIDGES) {
    const g = new THREE.Group();
    const plankCount = br.style === 'wood' ? 18 : 13;
    const deckColor = br.style === 'stone' ? 0xd9d2c5 : (br.style === 'rustic' ? 0x8a5e3b : 0xa37349);
    const railColor = br.style === 'stone' ? 0xb7b0a4 : 0x764f33;
    const plankMat = createToonMaterial(deckColor);
    const railMat = createToonMaterial(railColor);
    const width = br.halfWidth * 2 * 26.5;
    const edge = width * 0.46;

    for (let i = 0; i < plankCount; i++) {
      const t = (i / (plankCount - 1)) * 2 - 1;
      const along = t * br.halfLength;
      const dir = br.center.clone().addScaledVector(br.tangent, along).normalize();
      // Match exact walkable deck elevation so planks seamlessly kiss dry ground at both ends!
      const r = getWalkableRadius(dir) - 0.07;

      const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.78), plankMat);
      plank.castShadow = true;
      plank.receiveShadow = true;
      plank.position.copy(dir).multiplyScalar(r);
      orientObjectOnSphere(plank, dir, br.tangent);
      g.add(plank);

      // Continuous handrail segments on both sides (tapered down nicely on very end planks)
      const isEndPlank = i === 0 || i === plankCount - 1;
      if (!isEndPlank) {
        for (const sx of [-edge, edge]) {
          const railBar = new THREE.Mesh(
            new THREE.BoxGeometry(br.style === 'stone' ? 0.16 : 0.09, br.style === 'stone' ? 0.16 : 0.09, 0.8),
            railMat
          );
          railBar.castShadow = true;
          railBar.position.set(sx, br.style === 'stone' ? 0.62 : 0.72, 0);
          plank.add(railBar);
        }
      }

      if (i % 3 === 0 || i === plankCount - 1) {
        for (const sx of [-edge, edge]) {
          const post = new THREE.Mesh(
            br.style === 'stone'
              ? new THREE.BoxGeometry(0.18, isEndPlank ? 0.52 : 0.74, 0.18)
              : new THREE.CylinderGeometry(0.075, 0.085, isEndPlank ? 0.62 : 0.84, 6),
            railMat
          );
          post.castShadow = true;
          post.position.set(sx, isEndPlank ? 0.28 : 0.4, 0);
          plank.add(post);
        }
      }
    }
    parent.add(g);
  }
}

// Cute white origami paper boat gently bobbing along the little stream!
function buildPaperBoat() {
  const g = new THREE.Group();
  const hull = makeStylizedMesh(new THREE.BoxGeometry(0.28, 0.11, 0.52), 0xfffdf5, { outline: 0.06, castShadow: false });
  g.add(hull);
  const sail = makeStylizedMesh(new THREE.ConeGeometry(0.15, 0.28, 3), 0xf7f1df, { outline: 0.06, castShadow: false });
  sail.position.y = 0.18;
  g.add(sail);
  return g;
}

// Wildflowers scattered across Padang Bunga, Taman Kenanga, Desa & Forest clearings
function buildFoliageAccents(parent, rng) {
  const flowerColors = [0xff7b89, 0xffd166, 0xb892ff, 0xfff5d6, 0x73c2fb, 0xff9f68];
  const stemMat = createToonMaterial(0x4b8f4c);
  const petalMats = flowerColors.map((c) => createToonMaterial(c));
  const centerMat = createToonMaterial(0xffe169);

  let placed = 0;
  let attempts = 0;
  while (placed < 165 && attempts < 1400) {
    attempts++;
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.path > 0.32 || b.waterW > 0.35) continue;

    const chance = b.meadowW * 0.98 + b.parkW * 0.88 + b.hillW * 0.55 + b.gladeW * 0.65 + b.townW * 0.42 + b.forestW * 0.16;
    if (rng() > chance) continue;

    const cluster = new THREE.Group();
    const count = 2 + Math.floor(rng() * 3);
    const pMat = petalMats[Math.floor(rng() * petalMats.length)];
    for (let k = 0; k < count; k++) {
      const fx = (rng() - 0.5) * 0.72;
      const fz = (rng() - 0.5) * 0.72;
      const fh = 0.24 + rng() * 0.2;
      const stem = new THREE.Mesh(geoCyl, stemMat);
      stem.scale.set(0.05, fh, 0.05);
      stem.position.set(fx, fh * 0.5, fz);
      cluster.add(stem);

      const head = new THREE.Mesh(geoLowSphere, pMat);
      head.scale.set(0.24, 0.14, 0.24);
      head.position.set(fx, fh + 0.04, fz);
      cluster.add(head);

      const dot = new THREE.Mesh(geoLowSphere, centerMat);
      dot.scale.setScalar(0.09);
      dot.position.set(fx, fh + 0.09, fz);
      cluster.add(dot);
    }

    placeOnPlanet(cluster, parent, dir, { radiusOffset: -0.01, yaw: rng() * Math.PI * 2 });
    placed++;
  }
}

export function populateWorldProps(planet) {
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
  const pebbleMat = createToonMaterial(0xa7a5a0);
  const reedMat = createToonMaterial(0x4f8c56);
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
        const pebble = makeStylizedMesh(geoLowSphere, pebbleMat, { castShadow: false, outline: 0.04 });
        const ps = 0.28 + rng() * 0.35;
        pebble.scale.set(ps * 1.4, ps * 0.65, ps * 1.1);
        placeOnPlanet(pebble, propsGroup, bankDir, { radiusOffset: -0.02, yaw: rng() * Math.PI });
      }
      if (rng() > 0.45) {
        const reeds = new THREE.Group();
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const stalk = makeStylizedMesh(new THREE.CylinderGeometry(0.025, 0.035, 0.65 + rng() * 0.35, 5), reedMat, { castShadow: false });
          stalk.position.set((rng() - 0.5) * 0.3, 0.32, (rng() - 0.5) * 0.3);
          stalk.rotation.z = (rng() - 0.5) * 0.25;
          reeds.add(stalk);
        }
        placeOnPlanet(reeds, propsGroup, bankDir, { radiusOffset: -0.02 });
      }
    }
  }

  // Lily pads on Kolam Tenang
  const lilyMat = createToonMaterial(0x52a663);
  const lotusMat = createToonMaterial(0xff9eb5);
  for (let i = 0; i < 15; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 0.03 + rng() * 0.11;
    const dir = LANDMARKS.pondCenter.clone()
      .addScaledVector(BRIDGE_INFO.tangent, Math.cos(ang) * rad)
      .addScaledVector(BRIDGE_INFO.side, Math.sin(ang) * rad)
      .normalize();
    if (isOnBridge(dir)) continue;

    const pad = new THREE.Group();
    const disc = makeStylizedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 9), lilyMat, { castShadow: false, outline: 0.04 });
    pad.add(disc);
    if (rng() > 0.52) {
      const lotus = makeStylizedMesh(geoLowSphere, lotusMat, { castShadow: false });
      lotus.scale.set(0.28, 0.22, 0.28);
      lotus.position.y = 0.12;
      pad.add(lotus);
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
    const mush = buildMushroom(rng);
    placeOnPlanet(mush, propsGroup, dir, { radiusOffset: 0.05, yaw: rng() * Math.PI * 2 });
  }

  for (let i = 0; i < 32; i++) {
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.waterW > 0.25 || b.path > 0.25 || isNearBridgeApproach(dir) || b.angles.aTown < 0.46 || b.angles.aPark < 0.22 || b.angles.aHill < 0.14 || b.angles.aLookout < 0.16) continue;
    const { group: rock, radius } = buildBoulder(rng);
    placeOnPlanet(rock, propsGroup, dir, { radiusOffset: -0.08, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, radius, 'boulder');
  }

  for (let i = 0; i < 14; i++) {
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.forestW < 0.48 || b.isWater || b.waterW > 0.22 || b.path > 0.25 || isNearBridgeApproach(dir)) continue;
    const log = buildFallenLog(rng);
    placeOnPlanet(log, propsGroup, dir, { radiusOffset: -0.05, yaw: rng() * Math.PI * 2 });
    registerObstacle(dir, 0.85, 'log');
    logDirs.push(dir);
  }

  // Instanced 3D grass tufts (340 tufts in 1 draw call!)
  const tuftCount = 340;
  const tuftGeo = new THREE.ConeGeometry(0.16, 0.42, 4);
  tuftGeo.translate(0, 0.18, 0);
  const tuftMat = createToonMaterial(0xffffff);
  const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  grassInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cGrassForest = new THREE.Color(0x3d8250);
  const cGrassMeadow = new THREE.Color(0x96cf5b);
  const cGrassTown = new THREE.Color(0x7fc468);
  const cTmp = new THREE.Color();

  let gPlaced = 0;
  let gTries = 0;
  while (gPlaced < tuftCount && gTries < 2200) {
    gTries++;
    const u = rng() * 2 - 1;
    const dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
    const b = getBiomeInfo(dir);
    if (b.isWater || b.path > 0.3 || b.waterW > 0.32) continue;

    const r = getTerrainRadius(dir) - 0.03;
    dummy.position.copy(dir).multiplyScalar(r);
    orientObjectOnSphere(dummy, dir);
    dummy.rotateY(rng() * Math.PI * 2);
    const s = 0.72 + rng() * 0.85;
    dummy.scale.set(s * 1.1, s, s * 1.1);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gPlaced, dummy.matrix);

    if (b.forestW > 0.5) cTmp.copy(cGrassForest);
    else if (b.meadowW > 0.45) cTmp.copy(cGrassMeadow);
    else cTmp.copy(cGrassTown);
    cTmp.offsetHSL(0, 0, (rng() - 0.5) * 0.06);
    grassInst.setColorAt(gPlaced, cTmp);
    gPlaced++;
  }
  grassInst.count = gPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  propsGroup.add(grassInst);

  // Wildflowers
  buildFoliageAccents(propsGroup, rng);

  return {
    propsGroup,
    treeDirs,
    logDirs,
    parkBenches,
    stalls: {
      fruit: { dir: fruitStallDir, forward: fruitForward.clone().normalize() },
      flower: { dir: flowerStallDir, forward: flowerForward.clone().normalize() },
    },
    update(dt, elapsed) {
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
