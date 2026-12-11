import * as THREE from 'three';
import { rand, pick, makeGround, makeTree, makePalm, makeRock, makeCoin, makeKeyMesh, makeDoor, makeWaterfall, makeBird, makeButterfly, makeFruit, makeParticles, updateParticles } from '../src/world.js';

/*
 * LEVEL 1 — LOST FOREST
 * Dense jungle, river + wooden bridge, waterfall, ancient map table,
 * first key pedestal, exit gate. Missions: explore → 5 coins → map → key → gate.
 */
export function buildForest(api) {
  const group = new THREE.Group();

  const groundAt = (x, z) => {
    let y = Math.sin(x * 0.08) * Math.cos(z * 0.07) * 0.9 + Math.sin(x * 0.21 + z * 0.15) * 0.3;
    y = THREE.MathUtils.lerp(y, 0, Math.exp(-((x * x) / 40))); // flatten near spawn path x≈0
    const riverDip = Math.exp(-Math.pow(z - 17, 2) / 7);
    y -= riverDip * 1.1;
    const d = Math.hypot(x, z);
    if (d > 46) y += (d - 46) * 0.55; // rim hills keep the player in
    return y;
  };

  const colliders = [];
  const addCollider = (x, z, r) => colliders.push({ x, z, r });

  // Ground + ocean + sky dressing
  const ground = makeGround(140, 72, groundAt, { color: 0x7d9b62, cA: 0xb7d69a, cB: 0x5f7f4a });
  group.add(ground);

  const oceanTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1d6f8f'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      const y = Math.random() * 128;
      ctx.moveTo(0, y); ctx.bezierCurveTo(40, y + 5, 90, y - 5, 128, y + 3); ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(24, 24);
    return t;
  })();
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ map: oceanTex, color: 0x3d9dbd, roughness: 0.35, metalness: 0.1 }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -1.6;
  group.add(ocean);

  // River water strip + wooden bridge (deck handles walking over)
  const river = new THREE.Mesh(new THREE.PlaneGeometry(120, 5.2), new THREE.MeshStandardMaterial({ color: 0x2e8fb8, roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.88 }));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, groundAt(0, 17) + 0.42, 17);
  group.add(river);

  const bridge = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  for (let i = 0; i < 9; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.72), deckMat);
    plank.position.set(0, 0, -3.2 + i * 0.8);
    plank.castShadow = plank.receiveShadow = true;
    bridge.add(plank);
  }
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 6.8), deckMat);
    rail.position.set(s * 1.2, 0.75, 0);
    bridge.add(rail);
    for (const pz of [-3, 0, 3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), deckMat);
      post.position.set(s * 1.2, 0.35, pz);
      bridge.add(post);
    }
  }
  const bridgeY = groundAt(0, 13.4) + 0.55;
  bridge.position.set(0, bridgeY, 17);
  group.add(bridge);
  const decks = [{ x: 0, z: 17, hx: 1.35, hz: 3.6, topY: bridgeY + 0.07 }];

  // Waterfall cliff (NE) + pool
  const cliff = new THREE.Group();
  const cliffMat = new THREE.MeshStandardMaterial({ color: 0x7a8288, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const rock = new THREE.Mesh(new THREE.BoxGeometry(rand(3, 5), rand(5, 9), rand(2.5, 4)), cliffMat);
    rock.position.set(-6 + i * 2.6 + rand(-0.5, 0.5), rand(2, 3.5), rand(-1, 1));
    rock.rotation.y = rand(-0.3, 0.3);
    rock.castShadow = rock.receiveShadow = true;
    cliff.add(rock);
  }
  cliff.position.set(24, groundAt(24, -22), -24);
  group.add(cliff);
  const waterfall = makeWaterfall(5, 8.5);
  waterfall.position.set(24, groundAt(24, -20) + 0.4, -21.2);
  waterfall.rotation.y = Math.PI; // face south toward player approach
  group.add(waterfall);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), new THREE.MeshStandardMaterial({ color: 0x2e8fb8, roughness: 0.15, transparent: true, opacity: 0.9 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(24, groundAt(24, -17.5) + 0.35, -17.5);
  group.add(pool);
  addCollider(24, -24, 3.2);

  // Forest scatter (avoid path, river, spawn, objectives)
  const avoid = (x, z) =>
    (Math.abs(x) < 3.2) || Math.abs(z - 17) < 4 || Math.hypot(x, z - 20) < 5 ||
    Math.hypot(x - 24, z + 20) < 7 || Math.hypot(x, z + 34) < 6 ||
    Math.hypot(x - 6, z + 6) < 3 || Math.hypot(x + 14, z + 14) < 3 ||
    (Math.abs(x) < 6 && z > 24);
  const swayers = [];
  let placed = 0, guard = 0;
  while (placed < 62 && guard++ < 600) {
    const a = rand(0, Math.PI * 2), r = rand(9, 52);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (avoid(x, z)) continue;
    const gy = groundAt(x, z);
    const treeGroup = Math.random() < 0.22 ? makePalm(x, z, gy, rand(0.9, 1.25)) : makeTree(x, z, gy, rand(0.85, 1.3));
    group.add(treeGroup);
    if (treeGroup.userData.canopy) swayers.push(treeGroup.userData.canopy);
    addCollider(x, z, 0.5);
    placed++;
  }
  // Hero trees near spawn for framing
  for (const [x, z] of [[-5, 22], [6, 25], [-7, 8], [8, 4]]) {
    const t = makeTree(x, z, groundAt(x, z), 1.25);
    group.add(t); swayers.push(t.userData.canopy); addCollider(x, z, 0.55);
  }
  // Rocks
  for (let i = 0; i < 22; i++) {
    const a = rand(0, Math.PI * 2), r = rand(7, 50);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (avoid(x, z)) continue;
    const s = rand(0.6, 1.9);
    group.add(makeRock(x, z, groundAt(x, z), s));
    addCollider(x, z, s * 0.85);
  }
  // Flowers + grass tufts (decor only)
  const flowerCols = [0xff6b9d, 0xffd166, 0xffffff, 0xc084fc];
  for (let i = 0; i < 70; i++) {
    const a = rand(0, Math.PI * 2), r = rand(5, 48);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(z - 17) < 3) continue;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16, rand(0.3, 0.55), 6),
      new THREE.MeshStandardMaterial({ color: Math.random() < 0.4 ? pick(flowerCols) : 0x3f9e57, roughness: 0.8 }));
    tuft.position.set(x, groundAt(x, z) + 0.2, z);
    group.add(tuft);
  }

  // Clouds
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.88 });
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(rand(1.6, 3), 10, 8), cloudMat);
      puff.position.set(j * rand(1.5, 2.4) - 3, rand(-0.4, 0.4), rand(-1, 1));
      puff.scale.y = 0.45;
      c.add(puff);
    }
    c.position.set(rand(-70, 70), rand(22, 30), rand(-70, 40));
    group.add(c);
    clouds.push(c);
  }

  // Birds + butterflies
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const b = makeBird(pick([0x374151, 0x7c3f21, 0xffffff]));
    group.add(b);
    birds.push({ mesh: b, cx: rand(-15, 15), cz: rand(-15, 10), r: rand(10, 24), y: rand(9, 16), speed: rand(0.12, 0.22), phase: rand(0, 6.28), dir: Math.random() < 0.5 ? 1 : -1 });
  }
  const butterflies = [];
  for (let i = 0; i < 6; i++) {
    const bf = makeButterfly(pick([0xff8c42, 0xff6b9d, 0x60a5fa, 0xfacc15]));
    group.add(bf);
    const cx = rand(-18, 18), cz = rand(-14, 22);
    butterflies.push({ mesh: bf, cx, cz, r: rand(2, 5), phase: rand(0, 6.28), speed: rand(0.5, 1) });
  }

  // --- Objectives ---------------------------------------------------------
  const collectibles = [];
  const coinSpots = [
    [3.5, 10],        // by the path
    [22, -14],        // waterfall pool
    [-13, -3],        // west grove
    [10, -16],        // ruined stones NE
    [-4, 27.5],       // pebble south (easy first coin)
  ];
  for (const [x, z] of coinSpots) {
    const y = groundAt(x, z) + 1.1;
    const coin = makeCoin(x, y, z);
    group.add(coin);
    collectibles.push({ mesh: coin, type: 'coin', pos: new THREE.Vector3(x, y, z), taken: false, label: 'Gold Coin', onCollect: (a) => a.onCoin() });
  }

  // Ancient map table (SE grove)
  const tableG = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2, 0.25, 1.3), new THREE.MeshStandardMaterial({ color: 0x9a917e, roughness: 0.9 }));
  slab.position.y = 0.85; slab.castShadow = slab.receiveShadow = true;
  tableG.add(slab);
  for (const [lx, lz] of [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.22), slab.material);
    leg.position.set(lx, 0.42, lz);
    tableG.add(leg);
  }
  const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 12), new THREE.MeshStandardMaterial({ color: 0xe8d9b0, roughness: 0.85 }));
  scroll.rotation.z = Math.PI / 2; scroll.rotation.y = 0.4;
  scroll.position.y = 1.12; scroll.castShadow = true;
  tableG.add(scroll);
  const scrollMark = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), new THREE.MeshStandardMaterial({ color: 0xb91c1c }));
  scrollMark.position.set(-0.3, 1.12, 0.1); scrollMark.rotation.y = Math.PI / 2.4;
  tableG.add(scrollMark);
  const mapPos = new THREE.Vector3(7, 0, -7);
  mapPos.y = groundAt(7, -7);
  tableG.position.copy(mapPos);
  group.add(tableG);
  addCollider(7, -7, 1.1);
  const mapFlag = { read: false };

  // First key pedestal (west ruin)
  const pedestal = new THREE.Group();
  const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x9a917e, roughness: 0.9 }));
  pBase.position.y = 0.55; pBase.castShadow = pBase.receiveShadow = true;
  pedestal.add(pBase);
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x9a917e, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const broken = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, rand(1, 2.2), 12), ruinMat);
    broken.position.set(-14 + rand(-2.4, 2.4), groundAt(-14, -14) + 0.8, -14 + rand(-2.4, 2.4));
    broken.castShadow = broken.receiveShadow = true;
    group.add(broken);
    addCollider(broken.position.x, broken.position.z, 0.55);
  }
  const keyPos2 = new THREE.Vector3(-14, groundAt(-14, -14), -14);
  pedestal.position.copy(keyPos2);
  group.add(pedestal);
  addCollider(-14, -14, 0.8);
  const keyMesh = makeKeyMesh();
  keyMesh.position.set(-14, keyPos2.y + 1.7, -14);
  group.add(keyMesh);
  collectibles.push({ mesh: keyMesh, type: 'key1', pos: keyMesh.position.clone(), taken: false, label: 'First Mysterious Key', onCollect: (a) => a.onKey('key1') });

  // Healing fruit by the bridge
  const fruit = makeFruit();
  fruit.position.set(2.6, groundAt(2.6, river.position.z - 4.5) + 0.9, 12.5);
  group.add(fruit);
  collectibles.push({ mesh: fruit, type: 'fruit', pos: fruit.position.clone(), taken: false, label: 'Healing Fruit', onCollect: (a) => a.onFruit() });

  // Exit gate (north)
  const gatePos = new THREE.Vector3(0, groundAt(0, -34), -34);
  const gateG = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xa79c85, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2, 1.1), pillarMat);
    p.position.set(s * 2.1, 2.6, 0);
    p.castShadow = p.receiveShadow = true;
    gateG.add(p);
    addCollider(s * 2.1 + 0, -34, 0.75);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.9, 1.2), pillarMat);
  lintel.position.y = 5.4; lintel.castShadow = true;
  gateG.add(lintel);
  const gateGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9 }));
  gateGem.position.y = 6.15;
  gateG.add(gateGem);
  const door = makeDoor({ w: 3.1, h: 4.4 });
  door.group.position.set(0, gatePos.y, -34);
  gateG.add(door.group);
  gateG.position.set(0, gatePos.y, -34);
  // door group already nested; re-place so pillars align (door at local 0)
  door.group.position.set(0, 0, 0);
  group.add(gateG);
  const gateDoor = { ...door, openT: 0, target: 0, pos: gatePos.clone(), collider: { x: 0, z: -34, r: 1.7, disabled: false } };
  colliders.push(gateDoor.collider);

  const exitPos = new THREE.Vector3(0, groundAt(0, -38.5), -38.5);
  // Glowing exit beacon
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 7, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.position.set(exitPos.x, exitPos.y + 3.5, exitPos.z);
  group.add(beacon);

  const particles = makeParticles(220, 42, [0.4, 7], 0xd8f3c8, 0.16, 0.55);
  group.add(particles);

  const interactives = [
    {
      pos: new THREE.Vector3(7, mapPos.y + 1, -7), radius: 2.8, mesh: tableG,
      prompt: (api) => mapFlag.read ? null : (api.inv.hasItem('ancientMap') ? null : 'Press E to read the Ancient Map 🗺️'),
      onUse: (a) => {
        if (mapFlag.read) return;
        mapFlag.read = true;
        a.giveItem('ancientMap', '🗺️ Ancient Map found! “Coins glitter where water sings, north-west the first key sleeps, and the green gate waits far north.”');
        a.setMission(3, '🔑 Find the First Mysterious Key — search the west ruin');
        a.playAnimation('interact');
      },
    },
    {
      pos: gatePos.clone().add(new THREE.Vector3(0, 1.5, 1.6)), radius: 3.2, mesh: gateG,
      prompt: (api) => gateDoor.target > 0 ? null : (api.inv.hasKey('key1') ? 'Press E to unlock the exit gate 🔑' : 'Locked — you need the First Mysterious Key 🔒'),
      onUse: (a) => {
        if (gateDoor.target > 0) return;
        if (!a.inv.hasKey('key1')) { a.toast('🔒 Locked! Find the First Mysterious Key (west ruin).'); a.playSound('locked'); return; }
        gateDoor.target = 1;
        a.playSound('door');
        a.addScore(150);
        a.toast('🚪 The forest gate rumbles open!');
        a.setMission(4, '🚪 Walk through the gate to finish the Lost Forest!');
        a.playAnimation('interact');
      },
    },
  ];

  const hazards = [];
  let explored = false;

  return {
    id: 1, group,
    spawn: new THREE.Vector3(0, groundAt(0, 26), 26), spawnYaw: Math.PI,
    groundAt, bounds: { radius: 54 },
    colliders, collectibles, interactives,
    doors: [gateDoor], platforms: [], decks, hazards,
    exit: { pos: exitPos, radius: 2.4, ready: () => gateDoor.target > 0, hint: 'Open the gate with the First Key first!' },
    env: {
      bg: new THREE.Color(0x9fd3e8), fog: new THREE.Color(0xbfe0cf), fogDensity: 0.011,
      sun: 0xffe9b8, sunI: 2.4, hemiSky: 0xbfe8ff, hemiGround: 0x5d7a52, hemiI: 0.85,
      sunPos: new THREE.Vector3(-24, 38, 16),
    },
    _flags: { explored: () => explored },
    update(t, dt, playerPos, api) {
      oceanTex.offset.set(t * 0.008 % 1, t * 0.005 % 1);
      river.position.y = groundAt(0, 17) + 0.42 + Math.sin(t * 1.4) * 0.04;
      waterfall.userData.tex.offset.y -= dt * 0.9;
      waterfall.userData.mist.scale.setScalar(1.6 + Math.sin(t * 2.2) * 0.18);
      waterfall.userData.mist.scale.y = 0.45;
      for (const c of clouds) {
        c.position.x += dt * 0.7;
        if (c.position.x > 85) c.position.x = -85;
      }
      for (const s of swayers) s.rotation.z = Math.sin(t * 1.1 + s.position.x) * 0.02;
      for (const b of birds) {
        const a = b.phase + t * b.speed * b.dir;
        const x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r;
        b.mesh.position.set(x, b.y + Math.sin(t * 0.9 + b.phase) * 0.8, z);
        b.mesh.rotation.y = -a + (b.dir > 0 ? 0 : Math.PI);
        const flap = Math.sin(t * 9 + b.phase) * 0.65;
        b.mesh.userData.wings[0].rotation.z = flap;
        b.mesh.userData.wings[1].rotation.z = -flap;
      }
      for (const bf of butterflies) {
        const a = bf.phase + t * bf.speed;
        bf.mesh.position.set(bf.cx + Math.cos(a) * bf.r, groundAt(bf.cx, bf.cz) + 1.3 + Math.sin(t * 2.2 + bf.phase) * 0.35, bf.cz + Math.sin(a) * bf.r);
        bf.mesh.rotation.y = -a;
        const flap = Math.sin(t * 16 + bf.phase) * 0.9;
        bf.mesh.userData.wings[0].rotation.y = flap;
        bf.mesh.userData.wings[1].rotation.y = -flap;
      }
      keyMesh.rotation.y = t * 1.6;
      keyMesh.position.y = keyPos2.y + 1.7 + Math.sin(t * 2) * 0.12;
      gateGem.rotation.y = t * 1.2;
      gateGem.material.emissiveIntensity = gateDoor.target > 0 ? 2.2 : 0.9;
      beacon.material.opacity = 0.24 + Math.sin(t * 2.4) * 0.1;
      updateParticles(particles, t, dt);
      if (!explored && api && playerPos.distanceTo(new THREE.Vector3(0, playerPos.y, 26)) > 13) {
        explored = true;
        api.setMission(1, '🪙 Collect the 5 hidden coins');
      }
    },
  };
}
