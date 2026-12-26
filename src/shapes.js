import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeStylizedMesh, createCanvasTexture } from './utils.js?v=20';

// Reusable smooth unit shapes (diameter 1). Shared so thousands of props reuse a few buffers.
export const ball = new THREE.SphereGeometry(0.5, 16, 11);
export const smallBall = new THREE.SphereGeometry(0.5, 8, 6);
export const dot = new THREE.SphereGeometry(0.5, 6, 4);

const boxCache = new Map();
export function softBox(w, h, d, radius = 0.04) {
  const key = [w, h, d, radius].join();
  if (!boxCache.has(key)) {
    const r = Math.min(radius, w * 0.45, h * 0.45, d * 0.45);
    boxCache.set(key, new RoundedBoxGeometry(w, h, d, 1, r));
  }
  return boxCache.get(key);
}

// Smooth surface of revolution from [radius, y] pairs (listed bottom to top)
export function lathe(points, segments = 20) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

// Curved tube through points: legs, antennae, stems, horns
export function tube(points, radius, { segments = 8, sides = 6 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, sides, false);
}

// Tapered curved horn/claw/leaf-stem through points
export function taper(points, r0, r1, { segments = 10, sides = 8 } = {}) {
  const geo = tube(points, 1, { segments, sides });
  const curve = geo.parameters.path;
  const pos = geo.attributes.position;
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let ring = 0; ring <= segments; ring++) {
    curve.getPointAt(ring / segments, c);
    const r = THREE.MathUtils.lerp(r0, r1, ring / segments);
    for (let s = 0; s <= sides; s++) {
      const i = ring * (sides + 1) + s;
      p.fromBufferAttribute(pos, i).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
  }
  return geo;
}

// Flat extruded silhouette from a drawing callback
export function plate(draw, depth = 0.03, curveSegments = 8) {
  const shape = new THREE.Shape();
  draw(shape);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

// Add a mesh to a parent with position / rotation / scale in one call
export function put(parent, geometry, colorOrMat, pos = [0, 0, 0], {
  rot = null, scale = null, outline = 0, castShadow = true, receiveShadow = true,
} = {}) {
  const mesh = makeStylizedMesh(geometry, colorOrMat, { outline, castShadow, receiveShadow });
  mesh.position.set(...pos);
  if (rot) mesh.rotation.set(...rot);
  if (scale) {
    if (typeof scale === 'number') mesh.scale.setScalar(scale);
    else mesh.scale.set(...scale);
  }
  parent.add(mesh);
  return mesh;
}

// Painted sign board with real, readable lettering
export function signTexture(lines, { bg = '#f8e6b8', ink = '#4a3226', w = 512, h = 192 } = {}) {
  return createCanvasTexture(w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = Math.min((h - 60) / lines.length, 84);
    lines.forEach((line, i) => {
      ctx.font = `700 ${size}px Fredoka, "Trebuchet MS", sans-serif`;
      ctx.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size, w - 60);
    });
  });
}

// --- FACES (shared by Shaheen and every villager) ---
const inkMat = new THREE.MeshBasicMaterial({ color: 0x2a1f2b });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const blushMat = new THREE.MeshBasicMaterial({ color: 0xf0907f });
const mouthMat = new THREE.MeshBasicMaterial({ color: 0x8c3b3b });

const _dir = new THREE.Vector3();

// `r` is the head-sphere radius. Every feature is seated on that sphere by angle, facing outward.
export function addFace(head, r, skinMat, { brow = 0x4a3529, smile = 1, ears = true } = {}) {
  const seat = (geo, mat, yaw, pitch, lift, scale, roll = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    mesh.position.copy(_dir).multiplyScalar(r * lift);
    mesh.lookAt(_dir.multiplyScalar(10));
    mesh.rotateZ(roll);
    mesh.scale.set(scale[0] * r, scale[1] * r, scale[2] * r);
    head.add(mesh);
    return mesh;
  };
  const browMat = new THREE.MeshBasicMaterial({ color: brow });
  for (const s of [-1, 1]) {
    seat(ball, inkMat, s * 0.36, 0.0, 0.985, [0.24, 0.34, 0.1]);
    seat(smallBall, shineMat, s * 0.36 + 0.05, 0.09, 1.035, [0.085, 0.1, 0.04]);
    seat(smallBall, shineMat, s * 0.36 - 0.045, -0.08, 1.03, [0.045, 0.05, 0.03]);
    seat(smallBall, browMat, s * 0.38, 0.32, 1.0, [0.27, 0.06, 0.06], s * -0.12);
    seat(ball, blushMat, s * 0.66, -0.25, 0.985, [0.27, 0.16, 0.05]);
    if (ears) put(head, ball, skinMat, [s * r * 0.98, -r * 0.05, 0], { scale: [r * 0.24, r * 0.42, r * 0.34], outline: 1 });
  }
  put(head, smallBall, skinMat, [0, -r * 0.13, r * 1.0], { scale: r * 0.17, castShadow: false });
  if (smile > 0) {
    const w = 0.17 * r * smile;
    const mouth = new THREE.Mesh(
      tube([[-w, 0, -r * 0.03], [-w * 0.5, -w * 0.42, 0], [0, -w * 0.55, r * 0.008], [w * 0.5, -w * 0.42, 0], [w, 0, -r * 0.03]], r * 0.028, { segments: 10, sides: 5 }),
      mouthMat
    );
    mouth.position.set(0, -r * 0.33, r * 0.945);
    head.add(mouth);
  }
}
