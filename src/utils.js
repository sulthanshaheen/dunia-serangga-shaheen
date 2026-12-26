import * as THREE from 'three';

export const PLANET_RADIUS = 28;

// Deterministic seeded PRNG (Mulberry32)
export function createRng(seed = 4219) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 3D value noise for spherical terrain & biome blending
function hash3(ix, iy, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function noise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  const y0 = lerp(x00, x10, fy);
  const y1 = lerp(x01, x11, fy);

  return lerp(y0, y1, fz) * 2 - 1;
}

export function fbm3D(x, y, z, octaves = 3) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3D(x * freq, y * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return value;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Cel-shading ramp. Everything facing away from the light sits on a flat zero band, so
// cast shadows and self-shading share one tone and shadow-map acne cannot show through.
let cachedToonGradient = null;
export function getToonGradient() {
  if (cachedToonGradient) return cachedToonGradient;
  const width = 128;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const nDotL = (i / (width - 1)) * 2 - 1;
    const v = smoothstep(0.03, 0.1, nDotL) * 0.62 + smoothstep(0.42, 0.5, nDotL) * 0.38;
    data.fill(Math.round(v * 255), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

export function createToonMaterial(color, options = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradient(),
    ...options,
  });
}

// Cut-away window: static props between the camera and the player dissolve in a soft dithered circle.
// x, y = player on screen (pixels), z = window radius (0 = off), w = player distance along the view.
export const CUTAWAY = { value: new THREE.Vector4(0, 0, 0, 0) };
function addCutaway(shader, reach = -1.3) {
  shader.uniforms.uCutaway = CUTAWAY;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uCutaway;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uCutaway.z > 0.0 && 1.0 / gl_FragCoord.w < uCutaway.w + ${reach.toFixed(2)}) {
        float keep = smoothstep(0.72, 1.0, distance(gl_FragCoord.xy, uCutaway.xy) / uCutaway.z);
        float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        if (keep <= grain) discard;
      }`);
}

// Shared warm-ink outline: an inverted hull pushed along smoothed normals in view space,
// so the line keeps an even ~1.5px weight on every shape instead of scaling with the mesh.
export const INK_OUTLINE_MATERIAL = new THREE.MeshBasicMaterial({
  color: 0x33283d,
  side: THREE.BackSide,
});
const inflateOutline = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `vec4 mvPosition = vec4(transformed, 1.0);
    vec3 inkNormal = normal;
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
      inkNormal = mat3(instanceMatrix) * inkNormal;
    #endif
    mvPosition = modelViewMatrix * mvPosition;
    mvPosition.xyz += normalize(normalMatrix * inkNormal) * clamp(-mvPosition.z * 0.0021, 0.004, 0.05);
    gl_Position = projectionMatrix * mvPosition;`
  );
};
INK_OUTLINE_MATERIAL.onBeforeCompile = inflateOutline;

// Welded copy of a geometry with averaged normals (hard edges stay closed when inflated)
const outlineGeometryCache = new WeakMap();
function getOutlineGeometry(geometry) {
  const cached = outlineGeometryCache.get(geometry);
  if (cached) return cached;

  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const lookup = new Map();
  const remap = new Uint32Array(pos.count);
  const outPos = [];
  const normalSets = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
    let id = lookup.get(key);
    if (id === undefined) {
      id = normalSets.length;
      lookup.set(key, id);
      outPos.push(x, y, z);
      normalSets.push([]);
    }
    remap[i] = id;
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const set = normalSets[id];
    if (!set.some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.98)) set.push(n);
  }
  const outNor = new Float32Array(outPos.length);
  normalSets.forEach((set, i) => {
    let x = 0;
    let y = 0;
    let z = 0;
    for (const n of set) { x += n[0]; y += n[1]; z += n[2]; }
    const len = Math.hypot(x, y, z);
    if (len < 1e-4) [x, y, z] = set[0];
    outNor.set(len < 1e-4 ? [x, y, z] : [x / len, y / len, z / len], i * 3);
  });
  const index = [];
  const src = geometry.index;
  const total = src ? src.count : pos.count;
  for (let i = 0; i < total; i += 3) {
    const a = remap[src ? src.getX(i) : i];
    const b = remap[src ? src.getX(i + 1) : i + 1];
    const c = remap[src ? src.getX(i + 2) : i + 2];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(outNor, 3));
  out.setIndex(index);
  outlineGeometryCache.set(geometry, out);
  return out;
}

export function addInkOutline(mesh) {
  const outline = new THREE.Mesh(getOutlineGeometry(mesh.geometry), INK_OUTLINE_MATERIAL);
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

// Helper to create a mesh with toon shading, shadows, and optional ink outline (outline > 0)
export function makeStylizedMesh(geometry, colorOrMat, {
  outline = 0,
  castShadow = true,
  receiveShadow = true,
  matOptions = {},
} = {}) {
  const mat = colorOrMat instanceof THREE.Material
    ? colorOrMat
    : createToonMaterial(colorOrMat, matOptions);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (outline > 0) addInkOutline(mesh);
  return mesh;
}

// Paint a crisp, mipmapped sRGB texture on a canvas
export function createCanvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Multiply a vertical light-to-dark gradient into a geometry's vertex colors.
// Only visible after bakeStaticMeshes(), which carries vertex colors along.
export function shadeByHeight(geometry, bottom = 0.78, top = 1.06) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const pos = geometry.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - min.y) / Math.max(1e-6, max.y - min.y);
    col.fill(lerp(bottom, top, t), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geometry;
}

const BAKED_TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getToonGradient() });
const BAKED_BASIC = new THREE.MeshBasicMaterial({ vertexColors: true });

// World scenery uses its own copies that open up around the player. The ink hull reaches deeper,
// or the far side of a cut-open roof would show through as a dark blot.
const WORLD_TOON = BAKED_TOON.clone();
WORLD_TOON.onBeforeCompile = (shader) => addCutaway(shader);
const WORLD_BASIC = BAKED_BASIC.clone();
WORLD_BASIC.onBeforeCompile = (shader) => addCutaway(shader);
const WORLD_INK = INK_OUTLINE_MATERIAL.clone();
WORLD_INK.onBeforeCompile = (shader) => {
  inflateOutline(shader);
  addCutaway(shader, 1.6);
};

// Collapse every static mesh below `root` into a handful of merged meshes.
// Objects flagged `userData.dynamic` (and their children) stay as they are, so do transparent meshes.
// `regionOf(position)` optionally splits the result into separately cullable regions.
// `keepMaterials` merges per original material instead (for parts whose colors change at runtime).
export function bakeStaticMeshes(root, regionOf = null, { keepMaterials = false } = {}) {
  root.updateMatrixWorld(true);
  const toLocal = root.matrixWorld.clone().invert();
  const buckets = new Map();
  const center = new THREE.Vector3();

  const collect = (obj) => {
    if (obj !== root && obj.userData.dynamic) return;
    const mat = obj.material;
    if (obj.isMesh && !obj.isInstancedMesh && !mat.transparent && obj.visible) {
      const matrix = toLocal.clone().multiply(obj.matrixWorld);
      center.setFromMatrixPosition(matrix);
      const region = regionOf ? regionOf(center) : 0;
      const isInk = mat === INK_OUTLINE_MATERIAL;
      const own = keepMaterials || Boolean(mat.map) || mat.side === THREE.DoubleSide;
      const [inkMat, basicMat, toonMat] = regionOf ? [WORLD_INK, WORLD_BASIC, WORLD_TOON] : [INK_OUTLINE_MATERIAL, BAKED_BASIC, BAKED_TOON];
      const target = isInk ? inkMat : own ? mat : (mat.isMeshBasicMaterial ? basicMat : toonMat);
      const key = `${region}|${target.uuid}|${obj.castShadow}|${obj.receiveShadow}`;
      if (!buckets.has(key)) {
        buckets.set(key, { region, target, isInk, own, cast: obj.castShadow, receive: obj.receiveShadow, items: [] });
      }
      buckets.get(key).items.push({ obj, matrix });
    }
    for (const child of obj.children) collect(child);
  };
  collect(root);

  const baked = [];
  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  for (const bucket of buckets.values()) {
    let vCount = 0;
    let iCount = 0;
    for (const { obj } of bucket.items) {
      vCount += obj.geometry.attributes.position.count;
      iCount += obj.geometry.index ? obj.geometry.index.count : obj.geometry.attributes.position.count;
    }
    const position = new Float32Array(vCount * 3);
    const normal = new Float32Array(vCount * 3);
    const color = bucket.isInk || bucket.own ? null : new Float32Array(vCount * 3);
    const uv = bucket.own && bucket.target.map ? new Float32Array(vCount * 2) : null;
    const index = new Uint32Array(iCount);
    let vo = 0;
    let io = 0;
    for (const { obj, matrix } of bucket.items) {
      const geo = obj.geometry;
      const { position: p, normal: n, color: c, uv: u } = geo.attributes;
      const tint = obj.material.color;
      normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < p.count; i++) {
        const o = (vo + i) * 3;
        v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, o);
        v.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize().toArray(normal, o);
        if (color) {
          color[o] = tint.r * (c ? c.getX(i) : 1);
          color[o + 1] = tint.g * (c ? c.getY(i) : 1);
          color[o + 2] = tint.b * (c ? c.getZ(i) : 1);
        }
        if (uv) {
          uv[(vo + i) * 2] = u.getX(i);
          uv[(vo + i) * 2 + 1] = u.getY(i);
        }
      }
      const count = geo.index ? geo.index.count : p.count;
      const flip = matrix.determinant() < 0;
      for (let i = 0; i < count; i += 3) {
        const at = (k) => vo + (geo.index ? geo.index.getX(i + k) : i + k);
        index[io++] = at(0);
        index[io++] = at(flip ? 2 : 1);
        index[io++] = at(flip ? 1 : 2);
      }
      vo += p.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    if (color) geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geo, bucket.target);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    mesh.userData.region = bucket.region;
    baked.push(mesh);
  }

  // Remove the originals (deepest first so emptied groups can go too)
  for (const bucket of buckets.values()) {
    for (const { obj } of bucket.items) {
      if (obj === root) continue;
      const keep = obj.children.filter((ch) => !ch.isMesh || ch.userData.dynamic || ch.material.transparent);
      if (keep.length > 0) {
        // Keep surviving children in place by swapping the mesh for an empty holder
        const holder = new THREE.Group();
        holder.position.copy(obj.position);
        holder.quaternion.copy(obj.quaternion);
        holder.scale.copy(obj.scale);
        for (const ch of keep) holder.add(ch);
        if (obj.parent) obj.parent.add(holder);
      }
      if (obj.parent) obj.parent.remove(obj);
    }
  }
  for (const mesh of baked) root.add(mesh);
  return baked;
}

// Build an orthonormal tangent frame on the sphere at unit normal `up`
// with preferred forward direction `hintForward`
const _tmpRight = new THREE.Vector3();
const _tmpForward = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();

export function orientObjectOnSphere(obj, normalDir, forwardHint = null) {
  const up = normalDir.clone().normalize();
  if (forwardHint) {
    _tmpForward.copy(forwardHint).addScaledVector(up, -forwardHint.dot(up));
  } else {
    _tmpForward.set(0, 0, 1).addScaledVector(up, -up.z);
  }
  if (_tmpForward.lengthSq() < 1e-6) {
    _tmpForward.set(1, 0, 0).addScaledVector(up, -up.x);
  }
  _tmpForward.normalize();
  _tmpRight.crossVectors(up, _tmpForward).normalize();
  _tmpForward.crossVectors(_tmpRight, up).normalize();
  _tmpMat.makeBasis(_tmpRight, up, _tmpForward);
  obj.quaternion.setFromRotationMatrix(_tmpMat);
}

// Convert spherical lat/lon (in radians) to a unit direction vector
// lat = +PI/2 is North Pole (+Y), lat = 0 lon = 0 is +Z
export function latLonToDir(lat, lon, target = new THREE.Vector3()) {
  const cosLat = Math.cos(lat);
  return target.set(
    cosLat * Math.sin(lon),
    Math.sin(lat),
    cosLat * Math.cos(lon)
  ).normalize();
}

// Great-circle angular distance between two unit vectors (radians)
export function sphericalAngle(a, b) {
  return Math.acos(clamp(a.dot(b), -1, 1));
}
