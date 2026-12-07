import * as THREE from 'three';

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

// Create a crisp quantized gradient map for illustrated toon shading
let cachedToonGradient = null;
export function getToonGradient() {
  if (cachedToonGradient) return cachedToonGradient;
  // 4 soft-stepped bands inspired by warm storybook cel-shading
  const data = new Uint8Array([
    105, 105, 105, 255,
    162, 162, 162, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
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

// Shared warm-ink outline material for the Messenger-inspired illustrated border look
export const INK_OUTLINE_MATERIAL = new THREE.MeshBasicMaterial({
  color: 0x2c2235,
  side: THREE.BackSide,
});

// Add an inverted-hull cel outline child to a mesh
export function addInkOutline(mesh, thickness = 1.055) {
  const outline = new THREE.Mesh(mesh.geometry, INK_OUTLINE_MATERIAL);
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

// Helper to create a mesh with toon shading, shadows, and optional ink outline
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
  if (outline > 0) {
    addInkOutline(mesh, 1 + outline);
  }
  return mesh;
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
