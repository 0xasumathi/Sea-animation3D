import * as THREE from 'three';
import { rand, makeGround, makeRock, makeCrystal, makeKeyMesh, makeDoor, makeTorch, makeFruit, makeParticles, updateParticles } from '../src/world.js';

/*
 * LEVEL 2 — SECRET CAVE
 * Dark cavern, glowing crystals, underground pool, symbol-matching puzzle
 * (3 crystals required), hidden passage with Key II, exit door.
 */
export function buildCave(api) {
  const group = new THREE.Group();
  const groundAt = (x, z) => Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.12;

  const colliders = [];
  const addCollider = (x, z, r) => colliders.push({ x, z, r });

  const floor = makeGround(96, 48, groundAt, { color: 0x3a4149, cA: 0x59616b, cB: 0x2c3138, roughness: 1 });
  group.add(floor);

  // Cave shell: cylinder wall + ceiling (BackSide) + stalactites
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 1, side: THREE.BackSide, flatShading: true });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(44, 44, 22, 28, 1, true), shellMat);
  wall.position.y = 11;
  group.add(wall);
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(44, 28), new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 1, side: THREE.BackSide }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 20;
  group.add(ceiling);
  const stalMat = new THREE.MeshStandardMaterial({ color: 0x707882, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 42; i++) {
    const a = rand(0, Math.PI * 2), r = rand(4, 40);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rand(0.4, 1.1), rand(2, 5), 7), stalMat);
    cone.rotation.x = Math.PI;
    cone.position.set(x, 20 - cone.geometry.parameters.height / 2 + 0.3, z);
    group.add(cone);
  }
  // Stalagmites + boulders
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), r = rand(8, 40);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 4 && z > -30) continue;
    const gy = groundAt(x, z);
    if (Math.random() < 0.5) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rand(0.4, 0.9), rand(1, 2.6), 7), stalMat);
      cone.position.set(x, gy + cone.geometry.parameters.height / 2, z);
      cone.castShadow = cone.receiveShadow = true;
      group.add(cone);
      addCollider(x, z, 0.6);
    } else {
      const s = rand(0.8, 2);
      group.add(makeRock(x, z, gy, s));
      addCollider(x, z, s * 0.85);
    }
  }

  // Underground pool (east)
  const pool = new THREE.Mesh(new THREE.CircleGeometry(6.5, 28),
    new THREE.MeshStandardMaterial({ color: 0x1f6f8f, roughness: 0.1, metalness: 0.3, emissive: 0x0a3548, emissiveIntensity: 0.6, transparent: true, opacity: 0.92 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(17, groundAt(17, 2) + 0.12, 2);
  group.add(pool);

  // Decorative crystal clusters + torches
  const crystalPulsers = [];
  const decoSpots = [[-18, 16, 0x38bdf8], [20, 14, 0xa78bfa], [-8, -26, 0x34d399], [13, -18, 0xf472b6], [-24, -6, 0x38bdf8], [6, 24, 0xa78bfa]];
  for (const [x, z, col] of decoSpots) {
    const cl = makeCrystal(col, rand(0.9, 1.4));
    cl.position.set(x, groundAt(x, z), z);
    group.add(cl);
    crystalPulsers.push(cl);
    addCollider(x, z, 0.9);
  }
  const torches = [];
  for (const [x, z] of [[-4, 18], [4, 10], [-5, 2], [5, -5], [-3, -14], [3, -24], [0, -30]]) {
    const t = makeTorch(x, z, groundAt(x, z), true);
    group.add(t);
    torches.push(t);
    addCollider(x, z, 0.35);
  }

  // --- Collectibles: 3 crystal pieces -------------------------------------
  const collectibles = [];
  const crystalSpots = [
    { x: -17, z: 7, color: 0x38bdf8, id: 'crystal1' },
    { x: 16, z: -6, color: 0xf472b6, id: 'crystal2' },
    { x: -8, z: -21, color: 0x34d399, id: 'crystal3' },
  ];
  for (const s of crystalSpots) {
    const y = groundAt(s.x, s.z);
    const cl = makeCrystal(s.color, 1.15);
    cl.position.set(s.x, y, s.z);
    group.add(cl);
    crystalPulsers.push(cl);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0),
      new THREE.MeshStandardMaterial({ color: s.color, emissive: s.color, emissiveIntensity: 1.4, roughness: 0.2 }));
    shard.position.set(s.x, y + 1.6, s.z);
    shard.castShadow = true;
    group.add(shard);
    addCollider(s.x, s.z, 0.8);
    collectibles.push({ mesh: shard, type: 'crystal', pos: shard.position.clone(), taken: false, label: 'Crystal Piece', onCollect: (a) => a.onCrystal() });
  }
  // Hazard: spike floor before the third crystal shrine
  const spikes = new THREE.Group();
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 14; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 6), spikeMat);
    spike.position.set(-8 + rand(-2.5, 2.5), groundAt(-8, -18) + 0.3, -18 + rand(-1.5, 1.5));
    spikes.add(spike);
  }
  group.add(spikes);
  const hazards = [{ x: -8, z: -18, r: 2.6, dps: 14, label: '🗡️ Crystal spikes!' }];

  // Coins for score (3 bonus)
  const coinMatPts = [[-10, 20], [11, 9], [-3, -12]];
  for (const [x, z] of coinMatPts) {
    const y = groundAt(x, z) + 1.1;
    const coin = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 20),
      new THREE.MeshStandardMaterial({ color: 0xffd97a, metalness: 0.85, roughness: 0.2, emissive: 0x8a6414, emissiveIntensity: 0.5 }));
    disc.rotation.x = Math.PI / 2;
    coin.add(disc);
    coin.position.set(x, y, z);
    group.add(coin);
    collectibles.push({ mesh: coin, type: 'coin', pos: new THREE.Vector3(x, y, z), taken: false, label: 'Gold Coin', onCollect: (a) => a.onCoin() });
  }

  // Fruit
  const fruit = makeFruit();
  const fy = groundAt(-4, 12);
  fruit.position.set(-4, fy + 0.9, 12);
  group.add(fruit);
  collectibles.push({ mesh: fruit, type: 'fruit', pos: fruit.position.clone(), taken: false, label: 'Healing Fruit', onCollect: (a) => a.onFruit() });

  // --- Puzzle pedestal + secret door --------------------------------------
  const pedPos = new THREE.Vector3(0, groundAt(0, -8), -8);
  const pedestal = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b94a0, roughness: 0.9 });
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.2), stoneMat);
  pBase.position.y = 0.6; pBase.castShadow = pBase.receiveShadow = true;
  pedestal.add(pBase);
  const runeColors = [0xfbbf24, 0x93c5fd, 0xffffff, 0x38bdf8];
  const runeStones = [];
  runeColors.forEach((col, i) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.2),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7, roughness: 0.4 }));
    r.position.set(-0.75 + i * 0.5, 1.5, 0);
    r.rotation.x = -0.25;
    pedestal.add(r);
    runeStones.push(r);
  });
  const pedLight = new THREE.PointLight(0x7dd3fc, 8, 9, 1.8);
  pedLight.position.y = 2.2;
  pedestal.add(pedLight);
  pedestal.position.copy(pedPos);
  group.add(pedestal);
  addCollider(0, -8, 1.3);
  const puzzleState = { solved: false };

  // Secret door in the east wall (reveals Key II alcove)
  const secretDoor = makeDoor({ w: 2.4, h: 3.4, mat: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 }) });
  secretDoor.group.position.set(21, groundAt(21, -14), -14);
  secretDoor.group.rotation.y = -Math.PI / 2;
  group.add(secretDoor.group);
  const secretDoorObj = { ...secretDoor, openT: 0, target: 0, pos: new THREE.Vector3(21, groundAt(21, -14), -14), collider: { x: 21, z: -14, r: 1.6, disabled: false } };
  colliders.push(secretDoorObj.collider);
  // Alcove behind secret door
  const alcove = makeRock(25, -15, groundAt(25, -15), 2.2);
  group.add(alcove);
  const key2Mesh = makeKeyMesh();
  const key2Pos = new THREE.Vector3(24.5, groundAt(24.5, -14) + 1.4, -14);
  key2Mesh.position.copy(key2Pos);
  group.add(key2Mesh);
  collectibles.push({ mesh: key2Mesh, type: 'key2', pos: key2Pos.clone(), taken: false, label: 'Second Key', onCollect: (a) => a.onKey('key2'), hiddenUntil: () => secretDoorObj.target > 0 });

  // Entrance arch (decor, south) — looks like the way in
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.7, 10, 20, Math.PI), new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95, flatShading: true }));
  arch.position.set(0, groundAt(0, 30), 30);
  arch.castShadow = true;
  group.add(arch);

  // --- Exit door (north) ----------------------------------------------------
  const exitDoorZ = -32;
  const exitPos = new THREE.Vector3(0, groundAt(0, -36), -36);
  const exitDoor = makeDoor({ w: 2.8, h: 3.6, mat: new THREE.MeshStandardMaterial({ color: 0x3f4754, roughness: 0.85 }) });
  exitDoor.group.position.set(0, groundAt(0, exitDoorZ), exitDoorZ);
  group.add(exitDoor.group);
  // Frame pillars
  for (const s of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.4, 0.9), stoneMat);
    frame.position.set(s * 2, groundAt(s * 2, exitDoorZ) + 2.2, exitDoorZ);
    frame.castShadow = frame.receiveShadow = true;
    group.add(frame);
    addCollider(s * 2, exitDoorZ, 0.65);
  }
  const exitDoorObj = { ...exitDoor, openT: 0, target: 0, pos: new THREE.Vector3(0, groundAt(0, exitDoorZ), exitDoorZ), collider: { x: 0, z: exitDoorZ, r: 1.7, disabled: false } };
  colliders.push(exitDoorObj.collider);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.position.set(exitPos.x, exitPos.y + 3, exitPos.z);
  group.add(beacon);

  const dust = makeParticles(160, 34, [0.5, 6], 0x9fd8ff, 0.12, 0.5);
  group.add(dust);

  const interactives = [
    {
      pos: pedPos.clone().add(new THREE.Vector3(0, 1.4, 0)), radius: 3.2, mesh: pedestal,
      prompt: (a) => puzzleState.solved ? null : (a.inv.crystals >= 3 ? 'Press E to solve the symbol puzzle 🔮' : `Rune stones dormant — bring 3 crystal pieces (${a.inv.crystals}/3)`),
      onUse: (a) => {
        if (puzzleState.solved) return;
        if (a.inv.crystals < 3) { a.toast(`🔮 The rune stones need crystal power — you have ${a.inv.crystals}/3 crystals.`); a.playSound('locked'); return; }
        a.openCavePuzzle(() => {
          puzzleState.solved = true;
          secretDoorObj.target = 1;
          for (const r of runeStones) r.material.emissiveIntensity = 2.2;
          a.playSound('door');
          a.addScore(300);
          a.toast('✨ The hidden passage grinds open! The Second Key glows inside…');
          a.setMission(3, '🔑 Enter the hidden passage and claim the Second Key');
          a.playAnimation('interact');
        });
      },
    },
    {
      pos: new THREE.Vector3(0, groundAt(0, exitDoorZ) + 1.5, exitDoorZ + 1.8), radius: 3.2, mesh: exitDoor.group,
      prompt: (a) => exitDoorObj.target > 0 ? null : (a.inv.hasKey('key2') ? 'Press E to open the cave exit 🔑' : 'Sealed shut — you need the Second Key 🔒'),
      onUse: (a) => {
        if (exitDoorObj.target > 0) return;
        if (!a.inv.hasKey('key2')) { a.toast('🔒 Sealed! Solve the puzzle and find the Second Key.'); a.playSound('locked'); return; }
        exitDoorObj.target = 1;
        a.playSound('door');
        a.addScore(150);
        a.toast('🚪 The cave exit swings open — daylight ahead!');
        a.setMission(4, '🚪 Escape through the cave exit!');
        a.playAnimation('interact');
      },
    },
  ];

  return {
    id: 2, group,
    spawn: new THREE.Vector3(0, groundAt(0, 26), 26), spawnYaw: Math.PI,
    groundAt, bounds: { radius: 41 },
    colliders, collectibles, interactives,
    doors: [secretDoorObj, exitDoorObj], platforms: [], decks: [], hazards,
    exit: { pos: exitPos, radius: 2.4, ready: () => exitDoorObj.target > 0, hint: 'Open the exit door with the Second Key first!' },
    killY: -3,
    env: {
      bg: new THREE.Color(0x05070d), fog: new THREE.Color(0x0a1018), fogDensity: 0.03,
      sun: 0x8fb8ff, sunI: 0.35, hemiSky: 0x334155, hemiGround: 0x11151c, hemiI: 0.5,
      sunPos: new THREE.Vector3(10, 30, -14),
    },
    update(t, dt) {
      for (const cl of crystalPulsers) {
        const m = cl.userData.mat;
        if (m) m.emissiveIntensity = 0.75 + Math.sin(t * 2 + cl.position.x) * 0.3;
        const l = cl.userData.light;
        if (l) l.intensity = 5.5 + Math.sin(t * 2.3 + cl.position.z) * 1.6;
      }
      for (const tch of torches) {
        const flick = 0.85 + Math.sin(t * 13 + tch.position.x * 7) * 0.12 + Math.sin(t * 29) * 0.06;
        if (tch.userData.flame) { tch.userData.flame.scale.set(flick, 1 + Math.sin(t * 11 + tch.position.z) * 0.18, flick); tch.userData.flame.rotation.y = t * 2; }
        if (tch.userData.light) tch.userData.light.intensity = 9 * flick;
      }
      key2Mesh.rotation.y = t * 1.6;
      pool.material.emissiveIntensity = 0.5 + Math.sin(t * 1.3) * 0.15;
      beacon.material.opacity = 0.22 + Math.sin(t * 2.4) * 0.09;
      if (!puzzleState.solved) {
        for (const r of runeStones) r.material.emissiveIntensity = 0.55 + Math.sin(t * 1.8 + r.position.x * 4) * 0.25;
      }
      updateParticles(dust, t, dt);
    },
  };
}
