import * as THREE from 'three';
import {
  rand, makePillar, makeStatue, makeChest, makeKeyMesh, makeGem, makeCoin,
  makeTorch, makeFruit, makeParticles, updateParticles,
} from '../src/world.js';

/*
 * LEVEL 4 — LOST TREASURE
 * Golden underground chamber. Find the Final Key (west), solve the dial
 * puzzle (east pedestal), then open the treasure chest (north dais) for the
 * cinematic victory sequence.
 */
export function buildTreasure(api) {
  const group = new THREE.Group();
  const groundAt = (x, z) => {
    let y = 0.12 + Math.sin(x * 0.3) * Math.cos(z * 0.25) * 0.06;
    // Dais plateau in front of the chest, with a short ramp up the steps
    if (z < -20.5) y += 1.0;
    else if (z < -18) y += ((-18 - z) / 2.5) * 1.0;
    return y;
  };
  const colliders = [];
  const addCollider = (x, z, r) => colliders.push({ x, z, r });

  // Floor: dark stone slabs + golden carpet path
  const floor = new THREE.Mesh(new THREE.BoxGeometry(48, 1, 62),
    new THREE.MeshStandardMaterial({ color: 0x3d362c, roughness: 0.9 }));
  floor.position.set(0, -0.38, -3);
  floor.receiveShadow = true;
  group.add(floor);
  const dais = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 14),
    new THREE.MeshStandardMaterial({ color: 0x554a38, roughness: 0.85 }));
  dais.position.set(0, 0.62, -25);
  dais.castShadow = dais.receiveShadow = true;
  group.add(dais);
  // Steps down from dais (south face) — visual; walkable via groundAt plateau jump/ramp
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 1),
      new THREE.MeshStandardMaterial({ color: 0x6b5f49, roughness: 0.9 }));
    step.position.set(0, 0.95 - i * 0.34, -18.4 - i * 0.9);
    step.castShadow = step.receiveShadow = true;
    group.add(step);
  }
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 34),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.95 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, groundAt(0, 5) + 0.08, -1);
  group.add(carpet);
  const carpetRunner = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.95 }));
  carpetRunner.rotation.x = -Math.PI / 2;
  carpetRunner.position.set(0, groundAt(0, -22) + 0.08, -22);
  group.add(carpetRunner);

  // Walls + ceiling shell
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.95 });
  function wall(cx, cz, len, ry, h = 9) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, h, 1.2), wallMat);
    w.position.set(cx, h / 2, cz);
    w.rotation.y = ry;
    w.castShadow = w.receiveShadow = true;
    group.add(w);
  }
  wall(-23, -3, 62, Math.PI / 2);
  wall(23, -3, 62, Math.PI / 2);
  wall(0, 28, 48, 0);
  wall(0, -34, 48, 0, 11);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(48, 1, 62), new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 1 }));
  ceil.position.set(0, 9.5, -3);
  group.add(ceil);
  for (let z = -30; z <= 26; z += 3.2) { addCollider(-23, z, 1.1); addCollider(23, z, 1.1); }
  for (let x = -22; x <= 22; x += 3.2) { addCollider(x, 28, 1.1); addCollider(x, -34, 1.1); }

  // Golden pillars + statues
  const goldTrimPillarMat = new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.85 });
  for (const px of [-14, -7, 7, 14]) {
    for (const pz of [14, 4, -6, -15]) {
      const y = groundAt(px, pz);
      const p = makePillar(px, pz, y, 5.2, goldTrimPillarMat);
      group.add(p);
      addCollider(px, pz, 0.75);
    }
  }
  for (const [sx, sz] of [[-18, -16], [18, -16], [-18, 8], [18, 8]]) {
    group.add(makeStatue(sx, sz, groundAt(sx, sz), Math.PI));
    addCollider(sx, sz, 1.15);
  }

  const torches = [];
  for (const [x, z] of [[-5, 18], [5, 18], [-5, 0], [5, 0], [-5, -14], [5, -14], [-8, -24], [8, -24]]) {
    const t = makeTorch(x, z, groundAt(x, z), true);
    group.add(t); torches.push(t); addCollider(x, z, 0.35);
  }
  // Warm chamber key light
  const chamberLight = new THREE.PointLight(0xffc95e, 30, 60, 1.4);
  chamberLight.position.set(0, 8, -6);
  group.add(chamberLight);

  const collectibles = [];

  // Final Key pedestal (west)
  const keyPedPos = new THREE.Vector3(-15, groundAt(-15, -2), -2);
  const keyPed = new THREE.Group();
  const kpBase = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.9 }));
  kpBase.position.y = 0.65; kpBase.castShadow = kpBase.receiveShadow = true;
  keyPed.add(kpBase);
  const kpLight = new THREE.PointLight(0xffd97a, 7, 8, 1.8);
  kpLight.position.y = 2.1;
  keyPed.add(kpLight);
  keyPed.position.copy(keyPedPos);
  group.add(keyPed);
  addCollider(-15, -2, 0.9);
  const finalKeyMesh = makeKeyMesh();
  finalKeyMesh.position.set(-15, keyPedPos.y + 2.0, -2);
  group.add(finalKeyMesh);
  collectibles.push({ mesh: finalKeyMesh, type: 'finalKey', pos: finalKeyMesh.position.clone(), taken: false, label: 'Final Key', onCollect: (a) => a.onFinalKey() });

  // Gems (bonus score) east/west alcoves
  for (const [x, z, col, id] of [[17, 10, 0xec4899, 'gemPink'], [-18, 16, 0x34d399, 'gemGreen'], [18, -12, 0x3b82f6, 'gemBlue']]) {
    const gem = makeGem(col);
    gem.position.set(x, groundAt(x, z) + 1.4, z);
    group.add(gem);
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 0.8, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8b64c, metalness: 0.85, roughness: 0.3 }));
    pile.position.set(x, groundAt(x, z) + 0.4, z);
    group.add(pile);
    addCollider(x, z, 0.7);
    collectibles.push({ mesh: gem, type: 'gem', gemId: id, pos: gem.position.clone(), taken: false, label: 'Treasure Gem', onCollect: (a) => a.onGem(id, 'Treasure Gem') });
  }

  // Coins scattered (8)
  const coinSpots = [[-6, 16], [6, 12], [-11, 2], [11, -2], [-4, -12], [5, -16], [-16, -10], [16, 4]];
  for (const [x, z] of coinSpots) {
    const coin = makeCoin(x, groundAt(x, z) + 1.1, z);
    group.add(coin);
    collectibles.push({ mesh: coin, type: 'coin', pos: coin.position.clone(), taken: false, label: 'Gold Coin', onCollect: (a) => a.onCoin() });
  }
  // Fruit
  for (const [x, z] of [[-3, 20], [4, -8]]) {
    const f = makeFruit();
    f.position.set(x, groundAt(x, z) + 0.9, z);
    group.add(f);
    collectibles.push({ mesh: f, type: 'fruit', pos: f.position.clone(), taken: false, label: 'Healing Fruit', onCollect: (a) => a.onFruit() });
  }

  // Decor: coin piles, goblets, sealed chests
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b64c, metalness: 0.9, roughness: 0.3, emissive: 0x6b4a00, emissiveIntensity: 0.45 });
  for (const [x, z] of [[-19, -4], [19, -4], [-19, 20], [19, 20], [-10, -16], [10, -16]]) {
    const pile = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.55, 0.35, 10), goldMat);
      mound.position.set(rand(-0.5, 0.5), 0.18, rand(-0.5, 0.5));
      pile.add(mound);
    }
    pile.position.set(x, groundAt(x, z), z);
    group.add(pile);
    addCollider(x, z, 0.9);
  }
  for (const [x, z, ry] of [[-20, 12, 0.5], [20, 12, -0.5], [-12, 22, 0.2], [12, 22, -0.2]]) {
    const ch = makeChest(false);
    ch.position.set(x, groundAt(x, z), z);
    ch.rotation.y = ry;
    group.add(ch);
    addCollider(x, z, 1.15);
  }

  // --- Dial puzzle pedestal (east) ------------------------------------------
  const dialPos = new THREE.Vector3(12, groundAt(12, -10), -10);
  const dialPed = new THREE.Group();
  const dBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 1.3), new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.85 }));
  dBase.position.y = 0.7; dBase.castShadow = dBase.receiveShadow = true;
  dialPed.add(dBase);
  const dials = [];
  const dialCols = [0xfbbf24, 0x93c5fd, 0xf9a8d4];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 10, 24),
      new THREE.MeshStandardMaterial({ color: dialCols[i], emissive: dialCols[i], emissiveIntensity: 0.8, metalness: 0.5 }));
    ring.position.set(-0.7 + i * 0.7, 1.75, 0.55);
    dialPed.add(ring);
    dials.push(ring);
  }
  const dLight = new THREE.PointLight(0xffc95e, 8, 9, 1.8);
  dLight.position.y = 2.2;
  dialPed.add(dLight);
  dialPed.position.copy(dialPos);
  group.add(dialPed);
  addCollider(12, -10, 1.3);
  const dialState = { solved: false };

  // --- THE treasure chest (north dais) ---------------------------------------
  const chestPos = new THREE.Vector3(0, groundAt(0, -24), -24);
  const chest = makeChest(true);
  chest.position.copy(chestPos); // lock plate faces +Z (south, toward the arriving player)
  group.add(chest);
  addCollider(0, -24, 1.4);
  const chestLight = new THREE.PointLight(0xffd97a, 0, 22, 1.6);
  chestLight.position.set(0, chestPos.y + 2.5, -23);
  group.add(chestLight);
  const chestState = { openT: 0, target: 0, opening: false };

  const sparkles = makeParticles(240, 30, [0.5, 6], 0xffd97a, 0.16, 0.6);
  group.add(sparkles);

  const interactives = [
    {
      pos: dialPos.clone().add(new THREE.Vector3(0, 1.7, 0)), radius: 3.4, mesh: dialPed,
      prompt: (a) => dialState.solved ? null : (a.inv.hasKey('finalKey') ? 'Press E to turn the sacred dials 🌞🌙⭐' : 'Sacred dials dormant — find the Final Key (west) first'),
      onUse: (a) => {
        if (dialState.solved) return;
        if (!a.inv.hasKey('finalKey')) { a.toast('🌞🌙⭐ The dials won’t budge. Find the Final Key on the west pedestal.'); a.playSound('locked'); return; }
        a.openTreasurePuzzle(() => {
          dialState.solved = true;
          for (const d of dials) d.material.emissiveIntensity = 2.4;
          a.playSound('puzzleOk');
          a.addScore(400);
          a.toast('✨ The Final Key glows white-hot! The treasure chest is unlocked — go north!');
          a.setMission(3, '🧰 Press E at the treasure chest to claim the Lost Treasure!');
          a.playAnimation('interact');
        });
      },
    },
    {
      pos: chestPos.clone().add(new THREE.Vector3(0, 1.2, 0)), radius: 3.4, mesh: chest,
      prompt: (a) => chestState.target > 0 ? null : (dialState.solved ? 'Press E to open THE LOST TREASURE! 🏆' : 'The Lost Treasure chest — sealed by the three dials 🔒'),
      onUse: (a) => {
        if (chestState.target > 0) return;
        if (!a.inv.hasKey('finalKey')) { a.toast('🔒 Locked tight. Find the Final Key (west pedestal).'); a.playSound('locked'); return; }
        if (!dialState.solved) { a.toast('🌞🌙⭐ The lock growls: set the three sacred dials first (east pedestal).'); a.playSound('locked'); return; }
        chestState.target = 1;
        chestState.opening = true;
        a.startTreasureVictory(chest, chestPos, chestLight);
      },
    },
  ];

  return {
    id: 4, group,
    spawn: new THREE.Vector3(0, groundAt(0, 22), 22), spawnYaw: Math.PI,
    groundAt, bounds: { radius: 60, minX: -22, maxX: 22, minZ: -33, maxZ: 27 },
    colliders, collectibles, interactives,
    doors: [], platforms: [], decks: [], hazards: [],
    chest: { group: chest, state: chestState, light: chestLight, pos: chestPos },
    flags: { dialSolved: () => dialState.solved },
    exit: { pos: chestPos.clone(), radius: 0.01, ready: () => false, hint: '' },
    killY: -3,
    env: {
      bg: new THREE.Color(0x140c04), fog: new THREE.Color(0x2a1a08), fogDensity: 0.028,
      sun: 0xffc95e, sunI: 0.5, hemiSky: 0x8a6a3a, hemiGround: 0x1c1206, hemiI: 0.55,
      sunPos: new THREE.Vector3(0, 20, -10),
    },
    update(t, dt, playerPos, api) {
      for (const d of dials) {
        if (!dialState.solved) d.material.emissiveIntensity = 0.7 + Math.sin(t * 2 + d.position.x * 5) * 0.3;
        d.rotation.z = t * 0.4 + d.position.x;
      }
      if (chestState.target > 0 && chestState.openT < 1) {
        chestState.openT = Math.min(1, chestState.openT + dt * 0.45);
        chest.userData.lidPivot.rotation.x = -chestState.openT * 1.85;
        chest.userData.pile.visible = chestState.openT > 0.25;
        chestLight.intensity = chestState.openT * 42;
        if (chest.userData.lockPlate) chest.userData.lockPlate.visible = chestState.openT < 0.15;
      }
      if (chestState.openT >= 1 && chestState.opening) {
        // keep light shimmering during victory
        chestLight.intensity = 40 + Math.sin(t * 3) * 8;
      }
      finalKeyMesh.rotation.y = t * 1.6;
      finalKeyMesh.position.y = keyPedPos.y + 2.0 + Math.sin(t * 2) * 0.12;
      chamberLight.intensity = 28 + Math.sin(t * 1.7) * 4;
      updateParticles(sparkles, t, dt);
      void api;
    },
  };
}
