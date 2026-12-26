import * as THREE from 'three';
import {
  createRng,
  latLonToDir,
  sphericalAngle,
  orientObjectOnSphere,
  clamp,
} from './utils.js?v=20';
import { buildInsectBody } from './insectModels.js?v=20';
import {
  PLANET_RADIUS,
  WATER_RADIUS,
  LANDMARKS,
  STREAM_SAMPLES,
  getTerrainRadius,
  getBiomeInfo,
} from './planet.js?v=20';
import { DENSE_AREAS } from './denseAreas.js?v=20';

// All 8 collectible insect species across Desa Rimba, Padang Bunga, Kolam Tenang, Hutan Rindang & Puncak Kincir
export const INSECT_SPECIES = [
  {
    id: 'morpho',
    name: 'Kupu-Kupu Sayap Biru',
    latin: 'Morpho caeruleus',
    rarity: 'Biasa',
    rarityKey: 'common',
    habitat: 'Taman Kenanga, Padang Bunga & Desa',
    biomeId: 'meadow',
    color: '#4ea8de',
    badgeBg: '#d8f0ff',
    behavior: 'flutter',
    altitude: 1.05,
    skittish: 0.15,
    alertDist: 3.4,
    count: 4,
    fact: 'Sayap birunya berkilau karena sisik mikroskopis yang memantulkan sinar matahari pagi.',
  },
  {
    id: 'ladybug',
    name: 'Kumbang Koksi Taman',
    latin: 'Coccinella hortensis',
    rarity: 'Biasa',
    rarityKey: 'common',
    habitat: 'Desa Rimba & Tepi Jalan',
    biomeId: 'town',
    color: '#e6514a',
    badgeBg: '#ffe0dd',
    behavior: 'scuttle',
    altitude: 0.18,
    skittish: 0.1,
    alertDist: 2.8,
    count: 4,
    fact: 'Sahabat petani desa! Tujuh bintik hitam di punggungnya menjadi tanda peringatan alami.',
  },
  {
    id: 'dragonfly',
    name: 'Capung Kristal Kolam',
    latin: 'Anax crystallinus',
    rarity: 'Tidak Biasa',
    rarityKey: 'uncommon',
    habitat: 'Sungai Kecil & Kolam Tenang',
    biomeId: 'pond',
    color: '#34c6c2',
    badgeBg: '#d4f7f5',
    behavior: 'dart_hover',
    altitude: 1.15,
    skittish: 0.55,
    alertDist: 4.5,
    count: 3,
    fact: 'Mampu melesat secepat kilat lalu melayang diam sempurna di atas daun teratai.',
  },
  {
    id: 'grasshopper',
    name: 'Belalang Daun Zamrud',
    latin: 'Tettigonia smaragdina',
    rarity: 'Tidak Biasa',
    rarityKey: 'uncommon',
    habitat: 'Tepi Hutan & Padang Bunga',
    biomeId: 'forest_edge',
    color: '#6bbf59',
    badgeBg: '#dff7d7',
    behavior: 'hopper',
    altitude: 0.24,
    skittish: 0.62,
    alertDist: 4.4,
    count: 3,
    fact: 'Kaki belakangnya seperti pegas mini yang bisa melompat sepuluh kali panjang tubuhnya.',
  },
  {
    id: 'firefly',
    name: 'Kunang-Kunang Lentera',
    latin: 'Luciola silvestris',
    rarity: 'Tidak Biasa',
    rarityKey: 'uncommon',
    habitat: 'Celah Kunang-Kunang & Hutan Rindang',
    biomeId: 'glade',
    color: '#f7c948',
    badgeBg: '#fff5cc',
    behavior: 'firefly',
    altitude: 1.1,
    skittish: 0.3,
    alertDist: 3.8,
    count: 4,
    fact: 'Cahaya hangat di ujung ekornya berfungsi untuk menyapa sesama kunang-kunang di teduhnya hutan.',
  },
  {
    id: 'rhino_beetle',
    name: 'Kumbang Badak Hutan',
    latin: 'Oryctes silvanus',
    rarity: 'Langka',
    rarityKey: 'rare',
    habitat: 'Pedalaman Hutan Purba',
    biomeId: 'purba',
    color: '#7a4b32',
    badgeBg: '#f0dfd2',
    behavior: 'perch',
    altitude: 0.25,
    skittish: 0.85,
    alertDist: 5.4,
    count: 3,
    fact: 'Sangat pemalu terhadap langkah kaki berat! Mengendaplah pelan (Shift) untuk mendekatinya.',
  },
  {
    id: 'orchid_mantis',
    name: 'Belalang Sembah Anggrek',
    latin: 'Hymenopus corolla',
    rarity: 'Langka',
    rarityKey: 'rare',
    habitat: 'Gang Dalam Kampung Seribu Gang',
    biomeId: 'kampung',
    color: '#f28eb2',
    badgeBg: '#ffe2ee',
    behavior: 'perch',
    altitude: 0.34,
    skittish: 0.82,
    alertDist: 5.2,
    count: 2,
    fact: 'Menyamarkan diri seperti kelopak bunga merah muda dan bergoyang lembut mengikuti angin.',
  },
  {
    id: 'luna_moth',
    name: 'Kupu-Kupu Bulan Emas',
    latin: 'Actias aurea',
    rarity: 'Sangat Langka',
    rarityKey: 'legendary',
    habitat: 'Puncak Kincir, Bukit Pandang & Hutan',
    biomeId: 'hill',
    color: '#f2b705',
    badgeBg: '#fff0bd',
    behavior: 'flutter',
    altitude: 1.35,
    skittish: 0.94,
    alertDist: 6.2,
    count: 2,
    fact: 'Legenda hutan mini! Hanya muncul di puncak bukit kincir dan sangat sensitif terhadap suara lari.',
  },
];

// Create cute floating "?" or "!" canvas sprite texture for skittishness feedback
function createAlertTexture(symbol, bgColor, textColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#2c2235';
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.font = 'bold 150px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 128, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const warnTex = createAlertTexture('?', '#ffd166', '#2c2235');
const fleeTex = createAlertTexture('!', '#ef5d60', '#ffffff');

// Build a distinct, readable, charming stylized 3D model for each insect species
function buildInsectModel(speciesId) {
  const root = new THREE.Group();
  const animParts = { wingsL: [], wingsR: [], glow: null, body: null };

  // Soft readability glow/ring underneath or around tiny bugs so players can spot them joyfully
  const sparkleHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.345, 48),
    new THREE.MeshBasicMaterial({
      color: 0xfff8cc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  sparkleHalo.rotation.x = -Math.PI / 2;
  sparkleHalo.position.y = -0.15;
  root.add(sparkleHalo);
  animParts.halo = sparkleHalo;

  const bodyGroup = buildInsectBody(speciesId, animParts);
  root.add(bodyGroup);
  animParts.body = bodyGroup;

  // Alert sprite ("?" or "!") hovering above the insect when player gets too loud
  const alertSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: warnTex, transparent: true, opacity: 0, depthTest: false })
  );
  alertSprite.scale.set(0.75, 0.75, 1);
  alertSprite.position.y = 0.85;
  root.add(alertSprite);
  animParts.alertSprite = alertSprite;

  return { root, animParts };
}

// Pick a valid spawn unit direction on the sphere matching the species's preferred habitat
function pickHabitatDir(species, rng) {
  // The two rarest crawlers live only deep among the lanes of the kampung and the old forest
  const area = DENSE_AREAS.find((a) => a.id === species.biomeId);
  if (area) {
    const spots = area.nodes.filter((n) => n.depth >= 1 && n.depth <= 3 && !n.entry);
    const spot = spots[Math.floor(rng() * spots.length)];
    return area.toDir(spot.x + (rng() - 0.5) * 0.8, spot.z + (rng() - 0.5) * 0.8);
  }
  for (let tries = 0; tries < 180; tries++) {
    let dir;
    if (species.biomeId === 'town') {
      // Cozy village gardens & plaza edges
      const lat = 1.02 + rng() * 0.44;
      const lon = rng() * Math.PI * 2;
      dir = latLonToDir(lat, lon);
      const b = getBiomeInfo(dir);
      if (b.townW > 0.4 && !b.isWater && b.angles.aTown > 0.14) return dir;
    } else if (species.biomeId === 'pond') {
      // Hovering over Kolam Tenang & Sungai Kecil!
      if (rng() < 0.45 && STREAM_SAMPLES.length > 0) {
        const s = STREAM_SAMPLES[Math.floor(rng() * STREAM_SAMPLES.length)];
        const offset = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.08);
        return s.clone().add(offset).normalize();
      }
      const offset = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.28);
      dir = LANDMARKS.pondCenter.clone().add(offset).normalize();
      if (sphericalAngle(dir, LANDMARKS.pondCenter) < 0.22) return dir;
    } else if (species.biomeId === 'meadow') {
      const pick = rng();
      const base = pick < 0.45 ? LANDMARKS.meadowCenter : (pick < 0.8 ? LANDMARKS.parkCenter : LANDMARKS.townCenter);
      const offset = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.55);
      dir = base.clone().add(offset).normalize();
      const b = getBiomeInfo(dir);
      if (!b.isWater && b.waterW < 0.3 && (b.meadowW > 0.3 || b.parkW > 0.3 || (b.townW > 0.35 && b.angles.aTown > 0.2))) return dir;
    } else if (species.biomeId === 'glade') {
      const offset = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.75);
      dir = LANDMARKS.forestGlade.clone().add(offset).normalize();
      const b = getBiomeInfo(dir);
      if (!b.isWater && (b.gladeW > 0.25 || b.forestW > 0.5)) return dir;
    } else if (species.biomeId === 'hill') {
      const rPick = rng();
      const base = rPick < 0.45 ? LANDMARKS.windmillHill : (rPick < 0.85 ? LANDMARKS.lookoutHill : LANDMARKS.forestGlade);
      const offset = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.38);
      dir = base.clone().add(offset).normalize();
      const b = getBiomeInfo(dir);
      if (!b.isWater) return dir;
    } else {
      // forest_edge
      const u = rng() * 2 - 1;
      dir = latLonToDir(Math.asin(u), rng() * Math.PI * 2);
      const b = getBiomeInfo(dir);
      if (!b.isWater && b.forestW > 0.3 && b.forestW < 0.85) return dir;
    }
  }
  return latLonToDir(0.5, 0.8);
}

export function createStarShape(outer, inner) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  return shape;
}

export function createInsectSystem(scene, obstacles = []) {
  const group = new THREE.Group();
  group.name = 'InsectsGroup';
  scene.add(group);

  const rng = createRng(8831);
  const insects = [];

  // Catch Sparkle Burst particle pool
  const burstParticles = [];
  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.13, 0.055), { depth: 0.03, bevelEnabled: false });
  for (let i = 0; i < 36; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(starGeo, mat);
    m.visible = false;
    scene.add(m);
    burstParticles.push({ mesh: m, life: 0, maxLife: 0.7, vel: new THREE.Vector3() });
  }
  let burstIdx = 0;

  function spawnCatchBurst(worldPos, normalDir, hexColor) {
    const c1 = new THREE.Color(hexColor);
    const c2 = new THREE.Color(0xfff4a3);
    for (let i = 0; i < 14; i++) {
      const p = burstParticles[burstIdx];
      burstIdx = (burstIdx + 1) % burstParticles.length;
      p.life = 0.55 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.mesh.visible = true;
      p.mesh.position.copy(worldPos);
      p.mesh.material.color.copy(i % 2 === 0 ? c1 : c2);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(0.9 + Math.random() * 0.7);
      p.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(2.4 + Math.random() * 2.8)
        .addScaledVector(normalDir, 2.6);
    }
  }

  // Slide a direction out of any house, trunk or rock so no bug ever hides inside a prop
  const _away = new THREE.Vector3();
  function pushOutOfObstacles(dir, margin) {
    for (const ob of obstacles) {
      const minAngle = (ob.radius + margin) / PLANET_RADIUS;
      if (dir.dot(ob.dir) <= Math.cos(minAngle)) continue;
      _away.copy(dir).addScaledVector(ob.dir, -dir.dot(ob.dir));
      if (_away.lengthSq() < 1e-10) _away.set(ob.dir.y, -ob.dir.x, 0);
      _away.normalize();
      dir.copy(ob.dir).multiplyScalar(Math.cos(minAngle)).addScaledVector(_away, Math.sin(minAngle));
    }
  }

  function resetInsect(ins, isInitial = false) {
    const homeDir = pickHabitatDir(ins.species, rng);
    // For the very first butterfly & ladybug, place one invitingly close to town plaza!
    if (isInitial && ins.species.id === 'morpho' && ins.slot === 0) {
      homeDir.copy(latLonToDir(1.29, -0.58));
    } else if (isInitial && ins.species.id === 'ladybug' && ins.slot === 0) {
      homeDir.copy(latLonToDir(1.33, 0.74));
    }

    pushOutOfObstacles(homeDir, 0.6);
    ins.homeDir.copy(homeDir);
    ins.dir.copy(homeDir);
    ins.facing.set(rng() - 0.5, rng() - 0.5, rng() - 0.5);
    ins.facing.addScaledVector(ins.dir, -ins.facing.dot(ins.dir)).normalize();
    ins.state = 'active';
    ins.alertTimer = 0;
    ins.fleeHeight = 0;
    ins.respawnTimer = 0;
    ins.hopPhase = 0;
    ins.dartTimer = 1.5 + rng() * 1.5;
    ins.isHovering = true;
    ins.model.root.visible = true;
    ins.model.root.scale.setScalar(1);
    ins.model.animParts.alertSprite.material.opacity = 0;
  }

  // Instantiate all insects for every species
  for (const species of INSECT_SPECIES) {
    for (let slot = 0; slot < species.count; slot++) {
      const model = buildInsectModel(species.id);
      group.add(model.root);
      const ins = {
        species,
        slot,
        model,
        homeDir: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        facing: new THREE.Vector3(),
        worldPos: new THREE.Vector3(),
        state: 'active', // 'active' | 'fleeing' | 'respawning'
        alertTimer: 0,
        fleeHeight: 0,
        respawnTimer: 0,
        phase: rng() * Math.PI * 2,
        hopPhase: 0,
        dartTimer: 1.5,
        isHovering: true,
      };
      resetInsect(ins, true);
      insects.push(ins);
    }
  }

  const VIEW_RANGE = 30;
  const _tmpTangent = new THREE.Vector3();
  const _toHome = new THREE.Vector3();

  return {
    insects,
    speciesList: INSECT_SPECIES,

    // Find nearest active insect of a specific species (used for optional Field Guide compass hint!)
    findNearestOfSpecies(speciesId, playerDir) {
      let best = null;
      let bestAng = Infinity;
      for (const ins of insects) {
        if (ins.state !== 'active') continue;
        if (speciesId && ins.species.id !== speciesId) continue;
        const ang = sphericalAngle(playerDir, ins.dir);
        if (ang < bestAng) {
          bestAng = ang;
          best = ins;
        }
      }
      return best ? { insect: best, distanceMeters: bestAng * PLANET_RADIUS } : null;
    },

    // Check if a net swing catches any active insect!
    tryCatch(playerWorldPos, playerFacing, netTipWorldPos, playerNormal) {
      // Generous cozy catch zone: checks distance to net hoop AND forward cone in front of player
      const catchCenter = playerWorldPos.clone()
        .addScaledVector(playerFacing, 1.35)
        .addScaledVector(playerNormal, 0.72);

      let caught = null;
      let bestDist = Infinity;

      for (const ins of insects) {
        if (ins.state !== 'active') continue;
        const dCenter = ins.worldPos.distanceTo(catchCenter);
        const dTip = ins.worldPos.distanceTo(netTipWorldPos);
        const minDist = Math.min(dCenter, dTip);
        if (minDist < 1.85 && minDist < bestDist) {
          bestDist = minDist;
          caught = ins;
        }
      }

      if (caught) {
        spawnCatchBurst(caught.worldPos, caught.dir, caught.species.color);
        caught.state = 'respawning';
        caught.respawnTimer = 8.5 + Math.random() * 5;
        caught.model.root.visible = false;
        return caught.species;
      }
      return null;
    },

    update(dt, elapsed, { playerDir, playerSpeed, playerSneaking, onStartled }) {
      for (let i = 0; i < insects.length; i++) {
        const ins = insects[i];
        const sp = ins.species;
        const parts = ins.model.animParts;

        if (ins.state === 'respawning') {
          ins.respawnTimer -= dt;
          if (ins.respawnTimer <= 0) {
            resetInsect(ins, false);
          }
          continue;
        }

        if (ins.state === 'fleeing') {
          ins.fleeHeight += dt * 7.2;
          // Spiral upward off the sphere and fade out
          ins.dir.addScaledVector(ins.facing, dt * 0.16).normalize();
          const baseR = Math.max(getTerrainRadius(ins.dir), WATER_RADIUS);
          ins.worldPos.copy(ins.dir).multiplyScalar(baseR + sp.altitude + ins.fleeHeight);
          ins.model.root.position.copy(ins.worldPos);
          orientObjectOnSphere(ins.model.root, ins.dir, ins.facing);
          ins.model.root.scale.setScalar(clamp(1 - ins.fleeHeight / 8.5, 0.01, 1));
          parts.alertSprite.material.opacity = clamp(1 - ins.fleeHeight / 3.5, 0, 1);

          // Fast wing panic flap
          const flap = Math.sin(elapsed * 42 + ins.phase) * 0.9;
          for (const w of parts.wingsL) w.rotation.z = flap;
          for (const w of parts.wingsR) w.rotation.z = -flap;

          if (ins.fleeHeight > 8.5) {
            ins.state = 'respawning';
            ins.respawnTimer = 5.5 + Math.random() * 4;
            ins.model.root.visible = false;
          }
          continue;
        }

        // --- ACTIVE BEHAVIOR ---
        const distToPlayer = sphericalAngle(ins.dir, playerDir) * PLANET_RADIUS;

        // Skittishness check: jogging quickly near skittish insects warns ("?") then flees ("!")
        const loudRun = !playerSneaking && playerSpeed > 2.55;
        if (sp.skittish > 0.25 && distToPlayer < sp.alertDist && loudRun) {
          const buildRate = (0.7 + sp.skittish * 1.45) * (1.25 - distToPlayer / sp.alertDist);
          ins.alertTimer += dt * buildRate;
          parts.alertSprite.material.map = ins.alertTimer > 0.65 ? fleeTex : warnTex;
          parts.alertSprite.material.opacity = 1;
          parts.alertSprite.position.y = 0.85 + Math.sin(elapsed * 22) * 0.08;

          if (ins.alertTimer >= 1.0) {
            ins.state = 'fleeing';
            ins.fleeHeight = 0;
            // Flee away from player
            ins.facing.copy(ins.dir).sub(playerDir);
            ins.facing.addScaledVector(ins.dir, -ins.facing.dot(ins.dir)).normalize();
            parts.alertSprite.material.map = fleeTex;
            if (onStartled) onStartled(sp);
            continue;
          }
        } else {
          ins.alertTimer = Math.max(0, ins.alertTimer - dt * 1.6);
          parts.alertSprite.material.opacity = ins.alertTimer > 0.12 ? clamp(ins.alertTimer * 1.4, 0, 1) : 0;
        }

        // Movement per behavior type
        let extraAlt = 0;
        let moveSpeed = 0;
        let wingSpeed = 14;
        let wingAmp = 0.68;

        if (sp.behavior === 'flutter') {
          moveSpeed = 1.65;
          const turn = Math.sin(elapsed * 1.15 + ins.phase) * 1.8;
          ins.facing.applyAxisAngle(ins.dir, turn * dt);
          extraAlt = Math.sin(elapsed * 3.1 + ins.phase) * 0.28;
          wingSpeed = sp.id === 'luna_moth' ? 9 : 14;
          wingAmp = 0.78;
        } else if (sp.behavior === 'scuttle') {
          const cycle = Math.sin(elapsed * 1.2 + ins.phase);
          moveSpeed = cycle > -0.15 ? 1.15 : 0;
          ins.facing.applyAxisAngle(ins.dir, Math.sin(elapsed * 2.1 + ins.phase) * 1.6 * dt);
        } else if (sp.behavior === 'dart_hover') {
          ins.dartTimer -= dt;
          if (ins.dartTimer <= 0) {
            ins.isHovering = !ins.isHovering;
            ins.dartTimer = ins.isHovering ? (2.1 + Math.random() * 1.4) : (0.55 + Math.random() * 0.4);
            if (!ins.isHovering) {
              ins.facing.applyAxisAngle(ins.dir, (Math.random() - 0.5) * 2.8);
            }
          }
          moveSpeed = ins.isHovering ? 0.15 : 4.6;
          extraAlt = Math.sin(elapsed * 6.5 + ins.phase) * 0.08;
          wingSpeed = 34;
          wingAmp = 0.42;
        } else if (sp.behavior === 'hopper') {
          ins.hopPhase += dt;
          if (ins.hopPhase > 2.4) {
            ins.hopPhase = 0;
            ins.facing.applyAxisAngle(ins.dir, (Math.random() - 0.5) * 2.4);
          }
          if (ins.hopPhase < 0.55) {
            const k = ins.hopPhase / 0.55;
            extraAlt = Math.sin(k * Math.PI) * 0.85;
            moveSpeed = 2.6;
          } else {
            moveSpeed = 0;
          }
        } else if (sp.behavior === 'firefly') {
          moveSpeed = 1.05;
          ins.facing.applyAxisAngle(ins.dir, Math.sin(elapsed * 1.5 + ins.phase) * 1.5 * dt);
          extraAlt = Math.sin(elapsed * 2.4 + ins.phase) * 0.34;
          wingSpeed = 24;
          wingAmp = 0.5;
        } else if (sp.behavior === 'perch') {
          // Gentle stationary swaying / occasional slow turn
          moveSpeed = 0.08;
          ins.facing.applyAxisAngle(ins.dir, Math.sin(elapsed * 0.8 + ins.phase) * 0.4 * dt);
          parts.body.rotation.z = Math.sin(elapsed * 2.2 + ins.phase) * 0.12;
        }

        // Gently pull wandering bugs back toward their home biome if they stray too far
        const homeAngle = sphericalAngle(ins.dir, ins.homeDir);
        if (homeAngle > 0.24) {
          _toHome.copy(ins.homeDir).sub(ins.dir);
          _toHome.addScaledVector(ins.dir, -_toHome.dot(ins.dir)).normalize();
          ins.facing.lerp(_toHome, clamp(dt * 3.5, 0, 1));
        }

        if (moveSpeed > 0.001) {
          _tmpTangent.copy(ins.facing).addScaledVector(ins.dir, -ins.facing.dot(ins.dir)).normalize();
          ins.dir.addScaledVector(_tmpTangent, (moveSpeed * dt) / PLANET_RADIUS).normalize();
          pushOutOfObstacles(ins.dir, 0.45);
          ins.facing.addScaledVector(ins.dir, -ins.facing.dot(ins.dir)).normalize();
        }

        const baseR = sp.biomeId === 'pond'
          ? Math.max(getTerrainRadius(ins.dir), WATER_RADIUS)
          : getTerrainRadius(ins.dir);
        ins.worldPos.copy(ins.dir).multiplyScalar(baseR + sp.altitude + extraAlt);
        // Beyond the planet's horizon a bug can't be seen: skip drawing it
        ins.model.root.visible = distToPlayer < VIEW_RANGE;
        ins.model.root.position.copy(ins.worldPos);
        orientObjectOnSphere(ins.model.root, ins.dir, ins.facing);

        // Wing flapping & pulsing glow
        const flap = Math.sin(elapsed * wingSpeed + ins.phase) * wingAmp;
        for (const w of parts.wingsL) w.rotation.z = flap;
        for (const w of parts.wingsR) w.rotation.z = -flap;

        if (parts.glow) {
          const pulse = 0.34 + (Math.sin(elapsed * 4.5 + ins.phase) * 0.5 + 0.5) * 0.32;
          parts.glow.material.opacity = pulse;
          parts.glow.scale.setScalar((0.85 + pulse * 0.7) * parts.glowSize);
        }

        // Subtle readability ring pulse when player is nearby
        if (parts.halo) {
          parts.halo.material.opacity = distToPlayer < 8 ? 0.38 + Math.sin(elapsed * 4 + ins.phase) * 0.15 : 0.16;
          parts.halo.position.y = -(sp.altitude + extraAlt) + 0.08;
        }
      }

      // Update catch burst sparkle particles
      for (let i = 0; i < burstParticles.length; i++) {
        const p = burstParticles[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        const t = 1 - p.life / p.maxLife;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(0.95);
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.y += dt * 9;
        p.mesh.material.opacity = 1 - t;
        p.mesh.scale.setScalar((1 - t * 0.6) * 1.1);
      }
    },
  };
}
