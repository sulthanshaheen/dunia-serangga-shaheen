import * as THREE from 'three';
import {
  createRng,
  fbm3D,
  clamp,
  smoothstep,
  latLonToDir,
  sphericalAngle,
  getToonGradient,
  orientObjectOnSphere,
} from './utils.js?v=3';

export const PLANET_RADIUS = 28;
export const WATER_RADIUS = PLANET_RADIUS - 0.52;

// Key landmark centers on the unit sphere
export const LANDMARKS = {
  townCenter: latLonToDir(Math.PI / 2, 0),          // North Pole: Alun-Alun & Perumahan Desa Rimba
  parkCenter: latLonToDir(0.84, -1.32),             // Cozy Park: Taman Kenanga
  pondCenter: latLonToDir(0.32, -0.68),             // Kolam Tenang (fed by the winding stream)
  meadowCenter: latLonToDir(0.28, -2.18),           // West: Padang Bunga
  lookoutHill: latLonToDir(0.14, 1.88),             // NEW East-NE Hill: Bukit Pandang Rimba!
  forestGlade: latLonToDir(-0.24, 0.96),            // East-South: Celah Kunang-Kunang
  windmillHill: latLonToDir(-0.58, 2.42),           // South-East: Puncak Kincir
  deepForest: latLonToDir(-1.15, -1.6),             // South: Hutan Purba
};

// Control points defining the meandering little stream (Sungai Kecil)
// Flowing from Forest Hills -> between Perumahan & Taman Kenanga -> into Kolam Tenang
const STREAM_POINTS = [
  latLonToDir(0.22, 0.42),   // Forest spring headwaters
  latLonToDir(0.44, 0.16),   // Winding below east neighborhood
  latLonToDir(0.58, -0.18),  // Flowing south of the market lane
  latLonToDir(0.56, -0.52),  // Curve past Taman Kenanga edge
  latLonToDir(0.44, -0.65),  // Approaching Kolam Tenang
  LANDMARKS.pondCenter.clone(),
];

// Dense polyline along the stream for crisp channel carving & perpendicular bridges
export const STREAM_SAMPLES = [];
{
  const segSteps = 10;
  for (let i = 0; i < STREAM_POINTS.length - 1; i++) {
    const a = STREAM_POINTS[i];
    const b = STREAM_POINTS[i + 1];
    for (let s = 0; s < segSteps; s++) {
      const t = s / segSteps;
      STREAM_SAMPLES.push(a.clone().lerp(b, t).normalize());
    }
  }
  STREAM_SAMPLES.push(STREAM_POINTS[STREAM_POINTS.length - 1].clone());
}

export function getStreamAngle(dir) {
  let minDot = -1;
  for (let i = 0; i < STREAM_SAMPLES.length; i++) {
    const d = dir.dot(STREAM_SAMPLES[i]);
    if (d > minDot) minDot = d;
  }
  return Math.acos(clamp(minDot, -1, 1));
}

// Helper to build a bridge descriptor strictly tangent to the sphere
function makeBridge(centerDir, rawTangent, halfLength, halfWidth, style = 'wood', archHeight = 0.52) {
  const center = centerDir.clone().normalize();
  const tangent = rawTangent.clone().addScaledVector(center, -rawTangent.dot(center)).normalize();
  const side = new THREE.Vector3().crossVectors(center, tangent).normalize();
  const endA = center.clone().addScaledVector(tangent, halfLength).normalize();
  const endB = center.clone().addScaledVector(tangent, -halfLength).normalize();
  return { center, tangent, side, halfLength, halfWidth, style, archHeight, endA, endB };
}

// Helper: build a bridge EXACTLY perpendicular to the stream at STREAM_SAMPLES[idx]
function makePerpendicularStreamBridge(sampleIdx, halfLength, halfWidth, style, archHeight) {
  const center = STREAM_SAMPLES[sampleIdx].clone();
  const prev = STREAM_SAMPLES[Math.max(0, sampleIdx - 2)];
  const next = STREAM_SAMPLES[Math.min(STREAM_SAMPLES.length - 1, sampleIdx + 2)];
  const flow = next.clone().sub(prev);
  flow.addScaledVector(center, -flow.dot(center)).normalize();
  // Cross product gives exact bank-to-bank perpendicular direction!
  const across = new THREE.Vector3().crossVectors(center, flow).normalize();
  return makeBridge(center, across, halfLength, halfWidth, style, archHeight);
}

// 3 Carefully Aligned Bridges — BOTH ends land solidly onto dry walkable ground!
export const BRIDGES = [
  // 1. Main arched wooden bridge spanning Kolam Tenang (strictly perpendicular to incoming stream mouth!)
  (() => {
    const mouthFlow = LANDMARKS.pondCenter.clone().sub(STREAM_SAMPLES[STREAM_SAMPLES.length - 6]);
    mouthFlow.addScaledVector(LANDMARKS.pondCenter, -mouthFlow.dot(LANDMARKS.pondCenter)).normalize();
    const acrossPond = new THREE.Vector3().crossVectors(LANDMARKS.pondCenter, mouthFlow).normalize();
    return makeBridge(LANDMARKS.pondCenter, acrossPond, 0.225, 0.056, 'wood', 0.62);
  })(),
  // 2. Cozy arched stone bridge strictly perpendicular to Sungai Kecil near Taman Kenanga
  makePerpendicularStreamBridge(28, 0.125, 0.052, 'stone', 0.44),
  // 3. Rustic timber footbridge strictly perpendicular to upper Sungai Kecil toward Hutan Rindang
  makePerpendicularStreamBridge(10, 0.125, 0.052, 'rustic', 0.42),
];

export const BRIDGE_INFO = BRIDGES[0];

const _tmpV = new THREE.Vector3();

// Check if a point on the unit sphere is on any walkable bridge deck
export function findBridgeAt(dir) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const br = BRIDGES[i];
    _tmpV.copy(dir).sub(br.center);
    const along = _tmpV.dot(br.tangent);
    const across = _tmpV.dot(br.side);
    if (Math.abs(along) < br.halfLength && Math.abs(across) < br.halfWidth) {
      return { bridge: br, alongRatio: Math.abs(along) / br.halfLength };
    }
  }
  return null;
}

export function isOnBridge(dir) {
  return findBridgeAt(dir) !== null;
}

// Clear zone around every bridge AND both bank approaches so NO obstacle can EVER block a bridge!
export function isNearBridgeApproach(dir, extraAlong = 0.095, extraAcross = 0.065) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const br = BRIDGES[i];
    _tmpV.copy(dir).sub(br.center);
    const along = Math.abs(_tmpV.dot(br.tangent));
    const across = Math.abs(_tmpV.dot(br.side));
    if (along < br.halfLength + extraAlong && across < br.halfWidth + extraAcross) {
      return true;
    }
  }
  return false;
}

// Dense village streets, jalan tikus alleys, bridge approaches, park loop, and hilltop trail
export function getPathFactor(dir) {
  const angleTown = sphericalAngle(dir, LANDMARKS.townCenter);
  const anglePark = sphericalAngle(dir, LANDMARKS.parkCenter);
  const angleLookout = sphericalAngle(dir, LANDMARKS.lookoutHill);
  const lon = Math.atan2(dir.x, dir.z);

  // 1. Central Village Plaza (Alun-Alun Desa Rimba)
  const plaza = 1 - smoothstep(0.11, 0.175, angleTown);

  // 2. Cozy Residential Ring Street
  const ringRoad = 1 - smoothstep(0.026, 0.054, Math.abs(angleTown - 0.34));

  // 3. Outer residential lane bordering park & market
  const outerLane = (1 - smoothstep(0.020, 0.044, Math.abs(angleTown - 0.54))) *
    smoothstep(-0.3, 0.4, Math.cos(lon + 0.5));

  // 4. Narrow "Jalan Tikus" shortcut alleys cutting between houses
  const alleyMask = smoothstep(0.13, 0.21, angleTown) * (1 - smoothstep(0.58, 0.72, angleTown));
  const alleyWiggle = Math.sin(angleTown * 24) * 0.030;
  const alleyLons = [0.68, 2.02, -2.52, -0.14];
  let alley = 0;
  for (let i = 0; i < alleyLons.length; i++) {
    const targetLon = alleyLons[i] + alleyWiggle * (i % 2 === 0 ? 1 : -1);
    const dLon = Math.abs(Math.atan2(Math.sin(lon - targetLon), Math.cos(lon - targetLon)));
    const a = (1 - smoothstep(0.015, 0.033, dLon * Math.sin(angleTown))) * alleyMask;
    if (a > alley) alley = a;
  }

  // 5. Main scenic trails radiating into Forest Glade, Lookout Hill, Meadow & Pond
  const trailForestMask = smoothstep(0.14, 0.24, angleTown) * (1 - smoothstep(1.38, 1.65, angleTown));
  const dLonForest = Math.abs(Math.atan2(Math.sin(lon - 0.96), Math.cos(lon - 0.96)));
  const trailForest = (1 - smoothstep(0.028, 0.060, dLonForest * Math.sin(angleTown))) * trailForestMask;

  // Scenic trail winding from East Neighborhood up to Bukit Pandang!
  const dLonLookout = Math.abs(Math.atan2(Math.sin(lon - 1.88), Math.cos(lon - 1.88)));
  const trailLookout = (1 - smoothstep(0.024, 0.052, dLonLookout * Math.sin(angleTown))) *
    smoothstep(0.32, 0.45, angleTown) * (1 - smoothstep(1.36, 1.52, angleTown));

  const dLonMeadow = Math.abs(Math.atan2(Math.sin(lon + 2.12), Math.cos(lon + 2.12)));
  const trailMeadow = (1 - smoothstep(0.026, 0.056, dLonMeadow * Math.sin(angleTown))) *
    smoothstep(0.14, 0.24, angleTown) * (1 - smoothstep(1.18, 1.42, angleTown));

  const dLonPond = Math.abs(Math.atan2(Math.sin(lon + 0.68), Math.cos(lon + 0.68)));
  const trailPond = (1 - smoothstep(0.026, 0.055, dLonPond * Math.sin(angleTown))) *
    smoothstep(0.14, 0.24, angleTown) * (1 - smoothstep(1.12, 1.32, angleTown));

  // 6. Park circular gravel walkway & Bukit Pandang summit pad
  const parkLoop = 1 - smoothstep(0.018, 0.04, Math.abs(anglePark - 0.13));
  const parkCenterPad = 1 - smoothstep(0.04, 0.08, anglePark);
  const lookoutPad = 1 - smoothstep(0.05, 0.095, angleLookout);

  // 7. Paint clean approach footpaths leading straight onto BOTH ends of ALL 3 bridges!
  let bridgePath = 0;
  for (let i = 0; i < BRIDGES.length; i++) {
    const br = BRIDGES[i];
    _tmpV.copy(dir).sub(br.center);
    const along = Math.abs(_tmpV.dot(br.tangent));
    const across = Math.abs(_tmpV.dot(br.side));
    if (along < br.halfLength + 0.085 && across < br.halfWidth + 0.03) {
      const f = (1 - smoothstep(br.halfWidth * 0.7, br.halfWidth + 0.028, across)) *
        (1 - smoothstep(br.halfLength + 0.02, br.halfLength + 0.085, along));
      if (f > bridgePath) bridgePath = f;
    }
  }

  return clamp(
    Math.max(plaza, ringRoad, outerLane, alley, trailForest, trailLookout, trailMeadow, trailPond, parkLoop, parkCenterPad, lookoutPad, bridgePath),
    0,
    1
  );
}

// Compute biome weights, stream proximity, and primary zone name
export function getBiomeInfo(dir) {
  const aTown = sphericalAngle(dir, LANDMARKS.townCenter);
  const aPark = sphericalAngle(dir, LANDMARKS.parkCenter);
  const aMeadow = sphericalAngle(dir, LANDMARKS.meadowCenter);
  const aPond = sphericalAngle(dir, LANDMARKS.pondCenter);
  const aStream = getStreamAngle(dir);
  const aLookout = sphericalAngle(dir, LANDMARKS.lookoutHill);
  const aGlade = sphericalAngle(dir, LANDMARKS.forestGlade);
  const aHill = sphericalAngle(dir, LANDMARKS.windmillHill);

  const wobble = fbm3D(dir.x * 3.1, dir.y * 3.1, dir.z * 3.1, 2) * 0.065;

  const townW = 1 - smoothstep(0.56 + wobble, 0.80 + wobble, aTown);
  const parkW = 1 - smoothstep(0.19 + wobble * 0.4, 0.31 + wobble * 0.4, aPark);
  const meadowW = 1 - smoothstep(0.38 + wobble, 0.72 + wobble, aMeadow);
  const pondW = 1 - smoothstep(0.105 + wobble * 0.22, 0.195 + wobble * 0.22, aPond);
  const streamW = 1 - smoothstep(0.034 + wobble * 0.12, 0.076 + wobble * 0.12, aStream);
  const waterW = clamp(Math.max(pondW, streamW), 0, 1);

  const lookoutW = 1 - smoothstep(0.22 + wobble * 0.4, 0.44 + wobble * 0.4, aLookout);
  const hillW = 1 - smoothstep(0.28 + wobble * 0.5, 0.56 + wobble * 0.5, aHill);
  const gladeW = 1 - smoothstep(0.18 + wobble * 0.4, 0.38 + wobble * 0.4, aGlade);
  const forestW = clamp(1 - Math.max(townW, parkW * 0.95, meadowW * 0.9, waterW, hillW * 0.7, lookoutW * 0.72), 0, 1);

  const onBridge = isOnBridge(dir);
  const path = getPathFactor(dir) * (1 - smoothstep(0.24, 0.5, waterW));
  const isWater = waterW > 0.45 && !onBridge;

  let id = 'forest';
  let name = 'Hutan Rindang';
  if (pondW > 0.38) {
    id = 'pond';
    name = 'Kolam Tenang';
  } else if (streamW > 0.45) {
    id = 'stream';
    name = 'Sungai Kecil';
  } else if (parkW > 0.45) {
    id = 'park';
    name = 'Taman Kenanga';
  } else if (townW > 0.45) {
    id = 'town';
    name = aTown > 0.28 ? 'Perumahan & Jalan Tikus' : 'Alun-Alun Desa Rimba';
  } else if (lookoutW > 0.45) {
    id = 'lookout';
    name = 'Bukit Pandang';
  } else if (hillW > 0.45) {
    id = 'hill';
    name = 'Puncak Kincir';
  } else if (meadowW > 0.45) {
    id = 'meadow';
    name = 'Padang Bunga';
  } else if (gladeW > 0.45) {
    id = 'glade';
    name = 'Celah Kunang-Kunang';
  }

  return {
    id,
    name,
    townW,
    parkW,
    meadowW,
    pondW,
    streamW,
    waterW,
    lookoutW,
    hillW,
    gladeW,
    forestW,
    path,
    isWater,
    onBridge,
    angles: { aTown, aPark, aMeadow, aPond, aStream, aLookout, aGlade, aHill },
  };
}

// Analytical terrain radius at any unit sphere direction (including BOTH scenic hills!)
export function getTerrainRadius(dir) {
  const aTown = sphericalAngle(dir, LANDMARKS.townCenter);
  const aPark = sphericalAngle(dir, LANDMARKS.parkCenter);
  const aPond = sphericalAngle(dir, LANDMARKS.pondCenter);
  const aStream = getStreamAngle(dir);
  const aLookout = sphericalAngle(dir, LANDMARKS.lookoutHill);
  const aHill = sphericalAngle(dir, LANDMARKS.windmillHill);
  const aGlade = sphericalAngle(dir, LANDMARKS.forestGlade);

  const baseNoise = fbm3D(dir.x * 2.4 + 4.1, dir.y * 2.4 - 1.7, dir.z * 2.4 + 2.3, 3);
  const microNoise = fbm3D(dir.x * 6.5, dir.y * 6.5, dir.z * 6.5, 2) * 0.13;

  const townFlat = 1 - smoothstep(0.22, 0.68, aTown);
  const parkFlat = 1 - smoothstep(0.14, 0.30, aPark);
  const gladeFlat = 1 - smoothstep(0.12, 0.32, aGlade);
  const lookoutFlat = 1 - smoothstep(0.06, 0.16, aLookout);
  const flatness = clamp(Math.max(townFlat, parkFlat * 0.9, gladeFlat * 0.8, lookoutFlat * 0.85), 0, 1);

  let h = (baseNoise * 0.82 + microNoise) * (1 - flatness * 0.82);

  // Hill 1: Windmill lookout hill (Puncak Kincir)
  h += (1 - smoothstep(0.06, 0.48, aHill)) * 2.2;

  // Hill 2 (NEW!): Scenic Lookout Hill (Bukit Pandang) with terraced grassy peak!
  h += (1 - smoothstep(0.08, 0.42, aLookout)) * 2.55;

  // Pond basin & meandering stream channel dip cleanly below WATER_RADIUS
  const pondDip = (1 - smoothstep(0.075, 0.195, aPond)) * 1.45;
  const streamDip = (1 - smoothstep(0.024, 0.068, aStream)) * 1.12;
  h -= Math.max(pondDip, streamDip);

  return PLANET_RADIUS + h;
}

// Smooth walkable elevation taking all 3 bridges & seamless bank ramps into account!
export function getWalkableRadius(dir) {
  const ground = getTerrainRadius(dir);
  const hit = findBridgeAt(dir);
  if (hit) {
    const arch = Math.cos(clamp(hit.alongRatio, 0, 1) * Math.PI * 0.5) * hit.bridge.archHeight;
    const deckR = WATER_RADIUS + 0.34 + arch;
    // Gently blend bridge deck into dry bank at the outer 15% of bridge ends
    const endBlend = smoothstep(0.84, 1.0, hit.alongRatio);
    return THREE.MathUtils.lerp(Math.max(ground, deckR), Math.max(ground, WATER_RADIUS + 0.24), endBlend);
  }
  return ground;
}

function createPainterlyTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(99123);
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.8;
    const v = rng() > 0.5 ? 255 : 228;
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 8},0.16)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlanet(scene) {
  const planetGroup = new THREE.Group();
  planetGroup.name = 'PlanetWorld';
  scene.add(planetGroup);

  const geo = new THREE.IcosahedronGeometry(1, 42);
  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  const dir = new THREE.Vector3();
  const col = new THREE.Color();

  const cTownGrass = new THREE.Color(0x9bd27a);
  const cParkGrass = new THREE.Color(0x88d47e);
  const cMeadowGrass = new THREE.Color(0xb4df72);
  const cForestGrass = new THREE.Color(0x4c8d5a);
  const cDeepForest = new THREE.Color(0x366d4a);
  const cGladeMoss = new THREE.Color(0x73b66f);
  const cHillGrass = new THREE.Color(0xa6d67a);
  const cLookoutGrass = new THREE.Color(0xbadb76);  // sunlit warm upland meadow green on Bukit Pandang!
  const cShoreSand = new THREE.Color(0xebd6a2);
  const cRiverBed = new THREE.Color(0x4fa3a0);
  const cPathDirt = new THREE.Color(0xe5c89e);
  const cTownStone = new THREE.Color(0xe2d5c1);
  const cParkGravel = new THREE.Color(0xf0e3c8);

  for (let i = 0; i < count; i++) {
    dir.fromBufferAttribute(posAttr, i).normalize();
    const r = getTerrainRadius(dir);
    posAttr.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

    const b = getBiomeInfo(dir);
    const patch = fbm3D(dir.x * 7.5, dir.y * 7.5, dir.z * 7.5, 2) * 0.5 + 0.5;

    col.copy(cForestGrass).lerp(cDeepForest, smoothstep(0.35, 0.78, patch));

    if (b.gladeW > 0.01) col.lerp(cGladeMoss, b.gladeW * 0.75);
    if (b.hillW > 0.01) col.lerp(cHillGrass, b.hillW * 0.85);
    if (b.lookoutW > 0.01) col.lerp(cLookoutGrass, b.lookoutW * 0.88);
    if (b.meadowW > 0.01) col.lerp(cMeadowGrass, b.meadowW * 0.92);
    if (b.townW > 0.01) col.lerp(cTownGrass, b.townW * 0.95);
    if (b.parkW > 0.01) col.lerp(cParkGrass, b.parkW * 0.95);

    const elev = clamp((r - PLANET_RADIUS) * 0.14, -0.06, 0.08);
    col.offsetHSL(0, 0, elev);

    if (b.path > 0.01) {
      let pathCol = cPathDirt;
      if (b.parkW > 0.45) pathCol = cParkGravel;
      else if (b.townW > 0.35) pathCol = cTownStone;
      col.lerp(pathCol, b.path * 0.93);
    }

    if (b.waterW > 0.05) {
      const shore = smoothstep(0.06, 0.42, b.waterW);
      col.lerp(cShoreSand, shore * 0.9);
      const bed = smoothstep(0.46, 0.82, b.waterW);
      col.lerp(cRiverBed, bed * 0.96);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const grainTex = createPainterlyTexture();
  const planetMat = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: getToonGradient(),
    map: grainTex,
  });

  const terrainMesh = new THREE.Mesh(geo, planetMat);
  terrainMesh.name = 'PlanetTerrain';
  terrainMesh.receiveShadow = true;
  planetGroup.add(terrainMesh);

  const waterGeo = new THREE.IcosahedronGeometry(WATER_RADIUS, 20);
  const waterMat = new THREE.MeshToonMaterial({
    color: 0x56cdd4,
    gradientMap: getToonGradient(),
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'StreamAndPondWater';
  waterMesh.receiveShadow = true;
  planetGroup.add(waterMesh);

  const skyGeo = new THREE.SphereGeometry(145, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x6ec3e8) },
      uMidColor: { value: new THREE.Color(0xbce8df) },
      uBottomColor: { value: new THREE.Color(0xffebd2) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y * 0.5 + 0.5;
        vec3 col = mix(uBottomColor, uMidColor, smoothstep(0.18, 0.55, h));
        col = mix(col, uTopColor, smoothstep(0.50, 0.92, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.93, 0.76) * pow(sunAmt, 14.0) * 0.35;
        col += vec3(1.0, 0.98, 0.90) * smoothstep(0.994, 0.9985, sunAmt) * 0.75;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SkyDome';
  scene.add(skyMesh);

  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'PlanetClouds';
  scene.add(cloudsGroup);

  const cloudMat = new THREE.MeshToonMaterial({
    color: 0xfffaf2,
    gradientMap: getToonGradient(),
    transparent: true,
    opacity: 0.92,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const rng = createRng(7007);
  const clouds = [];

  for (let i = 0; i < 20; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 1.1 + rng() * 1.1;
      m.scale.set(s * 1.35, s * 0.65, s * 1.1);
      m.position.set((p - (puffs - 1) * 0.5) * 1.35, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.9);
      cloud.add(m);
    }
    const lat = (rng() - 0.5) * Math.PI * 0.92;
    const lon = rng() * Math.PI * 2;
    const alt = PLANET_RADIUS + 11.5 + rng() * 5.5;
    const axis = new THREE.Vector3(rng() - 0.5, 0.8 + rng(), rng() - 0.5).normalize();
    const speed = 0.012 + rng() * 0.018;
    const dirC = latLonToDir(lat, lon);
    cloud.position.copy(dirC).multiplyScalar(alt);
    orientObjectOnSphere(cloud, dirC);
    cloudsGroup.add(cloud);
    clouds.push({ mesh: cloud, dir: dirC, alt, axis, speed });
  }

  return {
    planetGroup,
    terrainMesh,
    waterMesh,
    clouds,
    obstacles: [],
    update(dt, elapsed) {
      waterMesh.scale.setScalar(1 + Math.sin(elapsed * 2.0) * 0.0009);
      for (const c of clouds) {
        c.dir.applyAxisAngle(c.axis, c.speed * dt).normalize();
        c.mesh.position.copy(c.dir).multiplyScalar(c.alt);
        orientObjectOnSphere(c.mesh, c.dir);
      }
    },
  };
}
