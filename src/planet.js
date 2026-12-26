import * as THREE from 'three';
import {
  PLANET_RADIUS,
  createRng,
  fbm3D,
  clamp,
  smoothstep,
  latLonToDir,
  sphericalAngle,
  getToonGradient,
  orientObjectOnSphere,
} from './utils.js?v=20';

import { KAMPUNG, PURBA, getLaneFactor } from './denseAreas.js?v=20';

export { PLANET_RADIUS };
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
    Math.max(getLaneFactor(dir), plaza, ringRoad, outerLane, alley, trailForest, trailLookout, trailMeadow, trailPond, parkLoop, parkCenterPad, lookoutPad, bridgePath),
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

  const kampungW = KAMPUNG.weight(dir, 2.2);
  const purbaW = PURBA.weight(dir, 2.2);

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
  if (kampungW > 0.6 || purbaW > 0.6) {
    id = kampungW > purbaW ? 'town' : 'forest';
    name = kampungW > purbaW ? KAMPUNG.name : PURBA.name;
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
    kampungW,
    purbaW,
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
  const denseFlat = Math.max(KAMPUNG.weight(dir, 5), PURBA.weight(dir, 5));
  const flatness = clamp(Math.max(denseFlat, townFlat, parkFlat * 0.9, gladeFlat * 0.8, lookoutFlat * 0.85), 0, 1);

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

// Icosphere with shared vertices (IcosahedronGeometry repeats each vertex up to 6 times)
function createIcosphere(detail) {
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position;
  const lookup = new Map();
  const positions = [];
  const index = new Uint32Array(src.count);
  for (let i = 0; i < src.count; i++) {
    const x = src.getX(i);
    const y = src.getY(i);
    const z = src.getZ(i);
    const key = (Math.round((x + 1) * 1e5) * 200003 + Math.round((y + 1) * 1e5)) * 200003 + Math.round((z + 1) * 1e5);
    let id = lookup.get(key);
    if (id === undefined) {
      id = positions.length / 3;
      lookup.set(key, id);
      positions.push(x, y, z);
    }
    index[i] = id;
  }
  return { positions: new Float32Array(positions), index };
}

// Tileable surface detail, one pattern per channel:
// R = grass brush strokes, G = cobblestones (dark joints), B = soft mottling
function createSurfaceDetailTexture() {
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(99123);

  const layer = document.createElement('canvas');
  layer.width = size;
  layer.height = size;
  const ctx = layer.getContext('2d', { willReadFrequently: true });
  const wrapDraw = (x, y, reach, draw) => {
    for (const ox of [0, -size, size]) {
      for (const oy of [0, -size, size]) {
        if (x + ox < -reach || x + ox > size + reach || y + oy < -reach || y + oy > size + reach) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        draw();
        ctx.restore();
      }
    }
  };

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const len = 9 + rng() * 15;
    const tone = rng() > 0.5 ? 255 : 0;
    const alpha = 0.16 + rng() * 0.3;
    const ang = rng() * Math.PI * 2;
    const bend = (rng() - 0.5) * 9;
    wrapDraw(rng() * size, rng() * size, 26, () => {
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(${tone},${tone},${tone},${alpha})`;
      ctx.beginPath();
      ctx.moveTo(-1.8, 0);
      ctx.quadraticCurveTo(-1 + bend * 0.4, -len * 0.6, bend, -len);
      ctx.quadraticCurveTo(1.6 + bend * 0.4, -len * 0.5, 1.8, 0);
      ctx.fill();
    });
  }
  const grass = ctx.getImageData(0, 0, size, size).data;

  ctx.filter = 'none';
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const r = 16 + rng() * 44;
    const tone = rng() > 0.5 ? 255 : 0;
    wrapDraw(rng() * size, rng() * size, r, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${tone},${tone},${tone},0.3)`);
      g.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  const mottle = ctx.getImageData(0, 0, size, size).data;

  // Cobblestones: jittered-grid Voronoi, distance to the nearest cell border
  const cells = 9;
  const pts = [];
  for (let i = 0; i < cells * cells; i++) pts.push([0.18 + rng() * 0.64, 0.18 + rng() * 0.64, rng()]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cells;
      const gy = (y / size) * cells;
      const cx = Math.floor(gx);
      const cy = Math.floor(gy);
      let d1 = 9;
      let d2 = 9;
      let tone = 0;
      for (let j = -1; j <= 1; j++) {
        for (let k = -1; k <= 1; k++) {
          const p = pts[((cy + j + cells) % cells) * cells + ((cx + k + cells) % cells)];
          const d = Math.hypot(cx + k + p[0] - gx, cy + j + p[1] - gy);
          if (d < d1) { d2 = d1; d1 = d; tone = p[2]; } else if (d < d2) d2 = d;
        }
      }
      const i = (y * size + x) * 4;
      const stone = smoothstep(0.05, 0.13, d2 - d1);
      data[i] = grass[i];
      data[i + 1] = Math.round(255 * stone * (0.72 + tone * 0.28));
      data[i + 2] = mottle[i];
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createTerrainMaterial(detailTex) {
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getToonGradient() });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detailTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aSurface;
        varying vec4 vSurface;
        varying vec3 vPlanetPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurface = aSurface;
        vPlanetPos = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uDetail;
        varying vec4 vSurface; // x path, y town stone, z park gravel, w water
        varying vec3 vPlanetPos;
        vec3 surfaceDetail(float scale) {
          vec3 w = pow(abs(normalize(vPlanetPos)), vec3(6.0));
          w /= w.x + w.y + w.z;
          return texture2D(uDetail, vPlanetPos.zy * scale).rgb * w.x
            + texture2D(uDetail, vPlanetPos.xz * scale).rgb * w.y
            + texture2D(uDetail, vPlanetPos.xy * scale).rgb * w.z;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 fine = surfaceDetail(0.2);
          vec3 broad = surfaceDetail(0.055);
          float edgeNoise = (fine.r - 0.5) * 0.36 + (fine.b - 0.5) * 0.4;
          float wet = smoothstep(0.08, 0.3, vSurface.w);

          vec3 ground = diffuseColor.rgb;
          ground *= 1.0 + (fine.r - 0.5) * 0.62 * (1.0 - wet) + (broad.b - 0.5) * 0.42;

          float path = smoothstep(0.45, 0.55, vSurface.x + edgeNoise);
          float rim = smoothstep(0.3, 0.45, vSurface.x + edgeNoise) * (1.0 - path);
          vec3 dirt = vec3(0.77, 0.56, 0.33) * (0.86 + fine.b * 0.28);
          dirt *= 1.0 - smoothstep(0.62, 0.85, fine.r) * 0.18;
          vec3 stone = mix(vec3(0.50, 0.42, 0.33), vec3(0.86, 0.77, 0.64), fine.g) * (0.92 + broad.b * 0.16);
          vec3 gravel = mix(vec3(0.66, 0.55, 0.40), vec3(0.93, 0.85, 0.70), surfaceDetail(0.45).g);
          vec3 pave = mix(mix(dirt, gravel, vSurface.z), stone, vSurface.y);
          ground *= 1.0 - rim * 0.24;
          diffuseColor.rgb = mix(ground, pave, path);
        }`);
  };
  return mat;
}

const WATER_SHADER_COMMON = `
  float waveField(vec3 p, float t) {
    return sin(dot(p, vec3(1.9, 1.1, 0.6)) + t) + sin(dot(p, vec3(-0.9, 1.4, 1.8)) - t * 1.3)
      + sin(dot(p, vec3(0.7, -1.6, 2.1)) + t * 0.8);
  }`;

function createWaterMaterial(uniforms) {
  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: getToonGradient(),
    transparent: true,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aDepth;
        varying float vDepth;
        varying vec3 vPlanetPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDepth = aDepth;
        vPlanetPos = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        varying float vDepth;
        varying vec3 vPlanetPos;
        ${WATER_SHADER_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p = vPlanetPos;
          vec3 warp = p + 0.35 * vec3(sin(p.y * 2.3 + uTime * 0.6), sin(p.z * 2.1 - uTime * 0.5), sin(p.x * 2.6 + uTime * 0.7));
          float wave = waveField(warp * 1.5, uTime * 0.9);
          float aa = fwidth(wave) + 0.02;
          float glint = smoothstep(0.10 + aa, 0.10, abs(wave - 1.55)) * smoothstep(0.5, 0.15, aa);
          float deep = smoothstep(0.05, 0.75, vDepth);
          vec3 water = mix(vec3(0.30, 0.78, 0.78), vec3(0.055, 0.44, 0.60), deep);
          float lap = vDepth + sin(uTime * 1.3 + p.x * 1.7 + p.z * 2.1) * 0.025 + wave * 0.012;
          float line = fwidth(lap) + 0.004;
          float foam = 1.0 - smoothstep(0.075 - line, 0.075 + line, lap);
          float ring = smoothstep(0.022 + line, 0.022, abs(lap - 0.17));
          water = mix(water, vec3(0.78, 0.95, 0.95), glint * 0.65 * smoothstep(0.1, 0.3, vDepth));
          water = mix(water, vec3(0.97, 1.0, 0.98), max(foam, ring * 0.6));
          diffuseColor.rgb = water;
          diffuseColor.a = mix(0.72, 0.93, max(deep, foam));
        }`);
  };
  return mat;
}

export function createPlanet(scene, { detail = 80 } = {}) {
  const planetGroup = new THREE.Group();
  planetGroup.name = 'PlanetWorld';
  scene.add(planetGroup);

  const { positions, index } = createIcosphere(detail);
  const count = positions.length / 3;
  const colors = new Float32Array(count * 3);
  const surface = new Float32Array(count * 4);
  const waterPos = new Float32Array(count * 3);
  const waterDepth = new Float32Array(count);

  const dir = new THREE.Vector3();
  const col = new THREE.Color();

  const cTownGrass = new THREE.Color(0x8fd069);
  const cParkGrass = new THREE.Color(0x7dd070);
  const cMeadowGrass = new THREE.Color(0xb2de62);
  const cForestGrass = new THREE.Color(0x4f9d58);
  const cDeepForest = new THREE.Color(0x377f4c);
  const cGladeMoss = new THREE.Color(0x6fbb66);
  const cHillGrass = new THREE.Color(0xa2d66c);
  const cLookoutGrass = new THREE.Color(0xbadb68);
  const cShoreSand = new THREE.Color(0xf0d99c);
  const cRiverBed = new THREE.Color(0x4fa3a0);

  for (let i = 0; i < count; i++) {
    dir.fromArray(positions, i * 3).normalize();
    const r = getTerrainRadius(dir);
    waterPos[i * 3] = dir.x * WATER_RADIUS;
    waterPos[i * 3 + 1] = dir.y * WATER_RADIUS;
    waterPos[i * 3 + 2] = dir.z * WATER_RADIUS;
    waterDepth[i] = WATER_RADIUS - r;
    positions[i * 3] = dir.x * r;
    positions[i * 3 + 1] = dir.y * r;
    positions[i * 3 + 2] = dir.z * r;

    const b = getBiomeInfo(dir);
    const patch = fbm3D(dir.x * 7.5, dir.y * 7.5, dir.z * 7.5, 2) * 0.5 + 0.5;

    col.copy(cForestGrass).lerp(cDeepForest, smoothstep(0.35, 0.78, patch));

    if (b.gladeW > 0.01) col.lerp(cGladeMoss, b.gladeW * 0.75);
    if (b.hillW > 0.01) col.lerp(cHillGrass, b.hillW * 0.85);
    if (b.lookoutW > 0.01) col.lerp(cLookoutGrass, b.lookoutW * 0.88);
    if (b.meadowW > 0.01) col.lerp(cMeadowGrass, b.meadowW * 0.92);
    if (b.townW > 0.01) col.lerp(cTownGrass, b.townW * 0.95);
    if (b.parkW > 0.01) col.lerp(cParkGrass, b.parkW * 0.95);
    if (b.kampungW > 0.01) col.lerp(cTownGrass, b.kampungW * 0.9);
    if (b.purbaW > 0.01) col.lerp(cGladeMoss, b.purbaW * 0.6);

    const elev = clamp((r - PLANET_RADIUS) * 0.14, -0.06, 0.08);
    col.offsetHSL(0, 0, elev);

    if (b.waterW > 0.05) {
      col.lerp(cShoreSand, smoothstep(0.06, 0.42, b.waterW) * 0.9);
      col.lerp(cRiverBed, smoothstep(0.46, 0.82, b.waterW) * 0.96);
    }
    col.toArray(colors, i * 3);

    surface[i * 4] = b.path;
    surface[i * 4 + 1] = b.parkW > 0.45 ? 0 : Math.max(smoothstep(0.2, 0.5, b.townW), smoothstep(0.3, 0.7, b.kampungW));
    surface[i * 4 + 2] = smoothstep(0.2, 0.5, b.parkW);
    surface[i * 4 + 3] = b.waterW;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSurface', new THREE.BufferAttribute(surface, 4));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(geo, createTerrainMaterial(createSurfaceDetailTexture()));
  terrainMesh.name = 'PlanetTerrain';
  terrainMesh.receiveShadow = true;
  planetGroup.add(terrainMesh);

  // Water exists only where the terrain dips near or below the waterline
  const waterIndex = [];
  for (let i = 0; i < index.length; i += 3) {
    if (Math.max(waterDepth[index[i]], waterDepth[index[i + 1]], waterDepth[index[i + 2]]) > -0.05) {
      waterIndex.push(index[i], index[i + 1], index[i + 2]);
    }
  }
  const remap = new Map();
  const wPos = [];
  const wDepth = [];
  const wIndex = waterIndex.map((id) => {
    if (!remap.has(id)) {
      remap.set(id, wDepth.length);
      wPos.push(waterPos[id * 3], waterPos[id * 3 + 1], waterPos[id * 3 + 2]);
      wDepth.push(waterDepth[id]);
    }
    return remap.get(id);
  });
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  waterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wPos.map((v) => v / WATER_RADIUS), 3));
  waterGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(wDepth, 1));
  waterGeo.setIndex(wIndex);
  const waterUniforms = { uTime: { value: 0 } };
  const waterMesh = new THREE.Mesh(waterGeo, createWaterMaterial(waterUniforms));
  waterMesh.name = 'StreamAndPondWater';
  waterMesh.receiveShadow = true;
  planetGroup.add(waterMesh);

  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x4fb0ea) },
    uMidColor: { value: new THREE.Color(0xa9e0ee) },
    uBottomColor: { value: new THREE.Color(0xffedcf) },
    uSunDir: { value: new THREE.Vector3(0.58, 0.72, 0.44).normalize() },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
  };
  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(145, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uBottomColor;
        uniform vec3 uSunDir;
        uniform vec3 uUp;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = dot(d, uUp) * 0.5 + 0.5;
          vec3 col = mix(uBottomColor, uMidColor, smoothstep(0.12, 0.47, h));
          col = mix(col, uTopColor, smoothstep(0.47, 0.9, h));
          float sunAmt = max(dot(d, uSunDir), 0.0);
          col += vec3(1.0, 0.85, 0.55) * pow(sunAmt, 14.0) * 0.22;
          col = mix(col, vec3(1.0, 0.98, 0.88), smoothstep(0.9945, 0.9955, sunAmt));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );
  skyMesh.name = 'SkyDome';
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'PlanetClouds';
  scene.add(cloudsGroup);

  const cloudMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    emissive: 0x9fb4cc,
    emissiveIntensity: 0.35,
    gradientMap: getToonGradient(),
  });
  const puffGeo = new THREE.SphereGeometry(1, 24, 16);
  const rng = createRng(7007);
  const clouds = [];

  for (let i = 0; i < 20; i++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      // Biggest puffs in the middle over a flattened base: the classic cumulus silhouette
      const mid = 1 - Math.abs(p - (puffs - 1) / 2) / (puffs / 2);
      const s = 0.75 + mid * 0.95 + rng() * 0.35;
      m.scale.set(s * 1.15, s * 0.82, s);
      m.position.set((p - (puffs - 1) * 0.5) * 1.15, s * 0.42, (rng() - 0.5) * 0.9);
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
    // Keep the sky dome aligned with whoever is looking: blue overhead, warm at the horizon
    setSkyOrientation(up, sunDir) {
      skyUniforms.uUp.value.copy(up);
      skyUniforms.uSunDir.value.copy(sunDir);
    },
    update(dt, elapsed) {
      waterUniforms.uTime.value = elapsed;
      for (const c of clouds) {
        c.dir.applyAxisAngle(c.axis, c.speed * dt).normalize();
        c.mesh.position.copy(c.dir).multiplyScalar(c.alt);
        orientObjectOnSphere(c.mesh, c.dir);
      }
    },
  };
}
