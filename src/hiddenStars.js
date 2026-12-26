import * as THREE from 'three';
import { DENSE_AREAS, getAreaAt } from './denseAreas.js?v=20';
import { PLANET_RADIUS, sphericalAngle, orientObjectOnSphere, addInkOutline, createToonMaterial } from './utils.js?v=20';
import { getTerrainRadius } from './planet.js?v=20';
import { createStarShape } from './insects.js?v=20';

const STORAGE_KEY = 'serangga_bintang_v1';
const PICKUP_RANGE = 1.15;

function loadFound() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// Little rewards at the quiet ends of the kampung lanes and forest paths
export function createHiddenStars(scene, onFound) {
  const found = loadFound();
  const listOf = (area) => {
    if (!Array.isArray(found[area.id])) found[area.id] = [];
    return found[area.id];
  };
  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(found));
    } catch {
      // private browsing: progress simply lasts for this visit
    }
  };

  const geo = new THREE.ExtrudeGeometry(createStarShape(0.34, 0.16), {
    depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1,
  });
  geo.translate(0, 0, -0.05);
  const mat = createToonMaterial(0xffcf33, { emissive: 0x9a5a00, emissiveIntensity: 0.45 });
  const stars = [];
  for (const area of DENSE_AREAS) {
    area.stars.forEach((spot, index) => {
      const dir = area.toDir(spot.x, spot.z);
      const root = new THREE.Group();
      root.position.copy(dir).multiplyScalar(getTerrainRadius(dir));
      orientObjectOnSphere(root, dir);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      addInkOutline(mesh);
      root.add(mesh);
      scene.add(root);
      stars.push({ area, index, dir, root, mesh });
    });
  }

  return {
    stars,
    reset() {
      for (const id of Object.keys(found)) delete found[id];
      save();
    },
    // Returns the count for the area the player is in, or null elsewhere
    update(elapsed, playerDir, active) {
      for (const s of stars) {
        const dist = sphericalAngle(playerDir, s.dir) * PLANET_RADIUS;
        s.root.visible = active && dist < 32 && !listOf(s.area).includes(s.index);
        if (!s.root.visible) continue;
        s.mesh.rotation.y = elapsed * 1.8 + s.index;
        s.mesh.position.y = 0.95 + Math.sin(elapsed * 2.4 + s.index) * 0.12;
        if (active && dist < PICKUP_RANGE) {
          listOf(s.area).push(s.index);
          save();
          onFound(s.area, listOf(s.area).length, s.area.stars.length);
        }
      }
      const area = active ? getAreaAt(playerDir) : null;
      return area && { count: listOf(area).length, total: area.stars.length };
    },
  };
}
