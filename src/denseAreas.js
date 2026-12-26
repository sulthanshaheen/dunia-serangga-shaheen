import * as THREE from 'three';
import { PLANET_RADIUS, createRng, clamp, smoothstep, latLonToDir } from './utils.js?v=20';

// Two overgrown corners of the planet where getting around feels like finding your way:
// a kampung whose houses were squeezed in wherever they fit, and an old forest.
// Winding footpaths are laid first; houses, trees and rocks then crowd into the space between them,
// always leaving the paths themselves wide enough to walk.
// Local axes in meters around `center`: +z towards `facing`, +x to its right (as in placeOnPlanet).

function createArea({ id, name, center, facing, radius, spacing, laneHalf, entries, seed }) {
  const rng = createRng(seed);
  const up = center.clone().normalize();
  const axisZ = facing.clone().addScaledVector(up, -facing.dot(up)).normalize();
  const axisX = new THREE.Vector3().crossVectors(up, axisZ);

  function toLocal(dir, out) {
    const angle = Math.acos(clamp(dir.dot(up), -1, 1));
    const k = angle < 1e-5 ? PLANET_RADIUS : (angle / Math.sin(angle)) * PLANET_RADIUS;
    out.x = dir.dot(axisX) * k;
    out.z = dir.dot(axisZ) * k;
    return out;
  }
  function toDir(x, z, out = new THREE.Vector3()) {
    const len = Math.hypot(x, z);
    if (len < 1e-6) return out.copy(up);
    const s = Math.sin(len / PLANET_RADIUS) / len;
    return out.copy(up).multiplyScalar(Math.cos(len / PLANET_RADIUS))
      .addScaledVector(axisX, x * s).addScaledVector(axisZ, z * s).normalize();
  }
  // Lopsided outline, so the area grows into its surroundings instead of ending on a circle
  const edgeAt = (x, z) => {
    const a = Math.atan2(x, z);
    return radius * (1 + 0.07 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 + seed * 2.3));
  };

  // Crossings: the heart, the ways in, then scattered points in between
  const nodes = [{ x: 0, z: 0 }];
  for (const dir of entries) {
    const p = toLocal(dir, { x: 0, z: 0 });
    const k = (radius * 1.04) / Math.hypot(p.x, p.z);
    nodes.push({ x: p.x * k, z: p.z * k, entry: true });
  }
  for (let i = 0; i < 1500; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius * 0.9;
    const p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
    if (nodes.every((o, k) => Math.hypot(o.x - p.x, o.z - p.z) > spacing * (k === 0 ? 1.25 : 1))) nodes.push(p);
  }

  // Neighbouring crossings that see each other directly (Gabriel graph: paths never cross)
  const candidates = [];
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const mx = (nodes[a].x + nodes[b].x) / 2;
      const mz = (nodes[a].z + nodes[b].z) / 2;
      const len = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
      if (nodes.some((o, k) => k !== a && k !== b && Math.hypot(o.x - mx, o.z - mz) < len / 2)) continue;
      candidates.push({ a, b, len, order: rng() });
    }
  }
  // A random spanning tree connects everything; a few extra paths make loops
  candidates.sort((p, q) => p.order - q.order);
  const group = nodes.map((_, i) => i);
  const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
  const lanes = [];
  for (const c of candidates) {
    const joins = find(c.a) !== find(c.b);
    // Skip needless paths that would leave a crossing at almost the same angle as another one
    const crowded = lanes.some((l) => [[c.a, c.b], [c.b, c.a]].some(([at, to]) => {
      if (l.a !== at && l.b !== at) return false;
      const other = nodes[l.a === at ? l.b : l.a];
      const turn = Math.atan2(other.x - nodes[at].x, other.z - nodes[at].z) - Math.atan2(nodes[to].x - nodes[at].x, nodes[to].z - nodes[at].z);
      return Math.cos(turn) > 0.5;
    }));
    if (!joins && (crowded || rng() > 0.3)) continue;
    group[find(c.a)] = find(c.b);
    const [p, q] = [nodes[c.a], nodes[c.b]];
    // Every path bends its own way
    const bend = (rng() - 0.5) * 0.62;
    const sway = (rng() - 0.5) * 0.3;
    const nx = -(q.z - p.z);
    const nz = q.x - p.x;
    const points = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const off = Math.sin(t * Math.PI) * bend * 0.6 + Math.sin(t * Math.PI * 2) * sway * 0.5;
      points.push({ x: p.x + (q.x - p.x) * t + nx * off, z: p.z + (q.z - p.z) * t + nz * off });
    }
    lanes.push({ a: c.a, b: c.b, points });
  }
  nodes.forEach((node, i) => { node.links = lanes.filter((l) => l.a === i || l.b === i).map((l) => (l.a === i ? l.b : l.a)); });
  nodes.forEach((node) => { node.depth = Infinity; });
  nodes[0].depth = 0;
  const queue = [0];
  for (const i of queue) {
    for (const o of nodes[i].links) {
      if (nodes[o].depth === Infinity) { nodes[o].depth = nodes[i].depth + 1; queue.push(o); }
    }
  }

  const nearestOut = { x: 0, z: 0, d: 0 };
  // Distance to the nearest path centerline, and where that point is
  function nearestLane(x, z) {
    nearestOut.d = Infinity;
    for (const lane of lanes) {
      for (let i = 0; i < lane.points.length - 1; i++) {
        const p = lane.points[i];
        const q = lane.points[i + 1];
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz), 0, 1);
        const d = Math.hypot(x - p.x - dx * t, z - p.z - dz * t);
        if (d < nearestOut.d) {
          nearestOut.d = d;
          nearestOut.x = p.x + dx * t;
          nearestOut.z = p.z + dz * t;
        }
      }
    }
    return nearestOut;
  }

  // Quiet ends of paths hide a star; they are kept well apart
  const stars = [];
  const quiet = nodes.filter((o) => !o.entry && o.depth > 1)
    .sort((p, q) => Math.min(p.links.length, 2) - Math.min(q.links.length, 2) || q.depth - p.depth);
  for (const o of quiet) {
    if (stars.length < 5 && stars.every((s) => Math.hypot(s.x - o.x, s.z - o.z) > spacing * 1.7)) stars.push(o);
  }

  const cosReach = Math.cos((radius * 1.2 + 6) / PLANET_RADIUS);
  const local = { x: 0, z: 0 };
  return {
    id, name, radius, laneHalf, center: up, axisZ, nodes, lanes, stars, toLocal, toDir, edgeAt, nearestLane,
    weight(dir, fade = 1.5) {
      if (dir.dot(up) < cosReach) return 0;
      toLocal(dir, local);
      const edge = edgeAt(local.x, local.z);
      return 1 - smoothstep(edge, edge + fade, Math.hypot(local.x, local.z));
    },
    path(dir) {
      if (dir.dot(up) < cosReach) return 0;
      toLocal(dir, local);
      const { d } = nearestLane(local.x, local.z);
      return 1 - smoothstep(laneHalf * 0.62, laneHalf * 1.12, d);
    },
  };
}

const townDir = latLonToDir(Math.PI / 2, 0);
const meadowDir = latLonToDir(0.28, -2.18);
const windmillDir = latLonToDir(-0.58, 2.42);
const lookoutDir = latLonToDir(0.14, 1.88);

export const KAMPUNG = createArea({
  id: 'kampung',
  name: 'Kampung Seribu Gang',
  center: latLonToDir(0.3, 3.02),
  facing: townDir,
  radius: 16.5, spacing: 5.9, laneHalf: 0.86, seed: 11,
  entries: [townDir, windmillDir, lookoutDir, meadowDir],
});
export const PURBA = createArea({
  id: 'purba',
  name: 'Hutan Purba',
  center: latLonToDir(-1.15, -1.6),
  facing: meadowDir,
  radius: 16.5, spacing: 5.2, laneHalf: 0.8, seed: 23,
  entries: [meadowDir, windmillDir, latLonToDir(-0.24, 0.96)],
});
export const DENSE_AREAS = [KAMPUNG, PURBA];

// Country footpaths leading to the ways in
const entryDir = (area, i, k = 1) => area.toDir(area.nodes[i + 1].x * k, area.nodes[i + 1].z * k);
const TRAILS = [
  [latLonToDir(1.235, 3.14), latLonToDir(1.0, 3.2), entryDir(KAMPUNG, 0, 1.15), entryDir(KAMPUNG, 0)],
  [entryDir(KAMPUNG, 1), entryDir(KAMPUNG, 1, 1.15), windmillDir],
  [entryDir(KAMPUNG, 2), entryDir(KAMPUNG, 2, 1.15), lookoutDir],
  [entryDir(KAMPUNG, 3), entryDir(KAMPUNG, 3, 1.15), meadowDir],
  [meadowDir, entryDir(PURBA, 0, 1.15), entryDir(PURBA, 0)],
  [entryDir(PURBA, 1), entryDir(PURBA, 1, 1.15), windmillDir],
  [entryDir(PURBA, 2), entryDir(PURBA, 2, 1.15), latLonToDir(-0.24, 0.96)],
];
const _closest = new THREE.Vector3();
const _seg = new THREE.Vector3();

export function getLaneFactor(dir) {
  let best = 0;
  for (const area of DENSE_AREAS) best = Math.max(best, area.path(dir));
  if (best > 0.99) return best;
  for (const pts of TRAILS) {
    for (let i = 0; i < pts.length - 1; i++) {
      _seg.copy(pts[i + 1]).sub(pts[i]);
      const t = clamp(_closest.copy(dir).sub(pts[i]).dot(_seg) / _seg.lengthSq(), 0, 1);
      _closest.copy(pts[i]).addScaledVector(_seg, t).normalize();
      const d = Math.acos(clamp(dir.dot(_closest), -1, 1)) + Math.sin(dir.x * 9 + dir.y * 7 + dir.z * 11) * 0.008;
      best = Math.max(best, 1 - smoothstep(0.022, 0.046, d));
    }
  }
  return best;
}

export function getAreaAt(dir) {
  return DENSE_AREAS.find((a) => a.weight(dir) > 0.5) || null;
}
export function getAreaWeight(dir, fade = 3) {
  return Math.max(KAMPUNG.weight(dir, fade), PURBA.weight(dir, fade));
}
