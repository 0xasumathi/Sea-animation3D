import * as THREE from 'three';
import {
  rand, makePillar, makeStatue, makeDoor, makeKeyMesh, makeGem, makeCoin, makeChest,
  makeTorch, makeFruit, makeParticles, updateParticles,
} from '../src/world.js';

/*
 * LEVEL 3 — ANCIENT TEMPLE
 * Stone halls, pillars & statues, two hidden gems, 5-symbol sequence puzzle,
 * moving platforms over chasms, lever-activated second platform, Key III,
 * final ancient door.
 *
 * Layout (north = -Z): spawn south → hall → puzzle pedestal → chasm (platform A)
 * → sanctum plateau → altar chasm (platform B via lever) → Key III → door.
 */
export function buildTemple(api) {
  const group = new THREE.Group();

  const inRect = (x, z, x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

  const groundAt = (x, z) => {
    let y = 0.15 + Math.sin(x * 0.2) * Math.cos(z * 0.17) * 0.12;
    // Main chasm across the hall
    if (inRect(x, z, -26, 26, -21, -13)) y = -3.2;
    // Altar chasm (second trench, mid-sanctum)
    if (inRect(x, z, -6, 6, -27.5, -24.5)) y = -3.2;
    // Sanctum plateau (far side of main chasm) raised
    if (z < -21 && !inRect(x, z, -6, 6, -27.5, -24.5)) y += 1.4;
    // Dais steps at far north
    if (z < -33) y += 0.5;
    return y;
  };

  const colliders = [];
  const addCollider = (x, z, r) => colliders.push({ x, z, r });

  // Floor slabs (built from boxes so chasm edges read clearly)
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.95 });
  const floorMat2 = new THREE.MeshStandardMaterial({ color: 0x7d7466, roughness: 0.95 });
  function slab(cx, cz, w, d, topY) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), Math.random() < 0.5 ? floorMat : floorMat2);
    m.position.set(cx, topY - 0.6, cz);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }
  slab(0, 9, 52, 44, 0.15);        // main hall (z -13..31 approx)
  slab(0, -17, 52, 8, -3.2);       // chasm floor
  slab(0, -23.2, 52, 4.4, 1.55);   // sanctum south strip (z -21..-25.4 minus altar gap handled visually)
  slab(-16, -26, 20, 5, 1.55);     // sanctum west (altar side pedestal area beyond gap)
  slab(16, -26, 20, 5, 1.55);      // sanctum east
  slab(0, -30.5, 52, 6, 1.55);     // sanctum north band
  slab(0, -35, 52, 4, 2.05);       // dais at door
  // Chasm inner walls tint
  const chasmWallMat = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 1 });
  for (const cz of [-13, -21]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(52, 3.4, 0.6), chasmWallMat);
    w.position.set(0, -1.6, cz);
    group.add(w);
  }

  // Perimeter walls with a grand entrance behind spawn
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x958a76, roughness: 0.95 });
  function wallRun(cx, cz, len, ry, h = 7) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, h, 1), wallMat);
    w.position.set(cx, h / 2 + 0.1, cz);
    w.rotation.y = ry;
    w.castShadow = w.receiveShadow = true;
    group.add(w);
    return w;
  }
  wallRun(-25, 9, 44, Math.PI / 2);   // west
  wallRun(25, 9, 44, Math.PI / 2);    // east
  wallRun(0, 31, 52, 0);              // south (behind spawn)
  wallRun(0, -37.5, 52, 0, 8);        // north behind door
  // Colliders for walls (segmented push-outs)
  for (let z = -12; z <= 30; z += 3) { addCollider(-25, z, 1.1); addCollider(25, z, 1.1); }
  for (let x = -24; x <= 24; x += 3) { addCollider(x, 31, 1.1); if (Math.abs(x) > 4) addCollider(x, -37.5, 1.1); }

  // Pillars rows + statues
  for (const px of [-12, -6, 6, 12]) {
    for (const pz of [18, 8, -2]) {
      const y = groundAt(px, pz);
      group.add(makePillar(px, pz, y, 4.6));
      addCollider(px, pz, 0.7);
    }
  }
  for (const [sx, sz, ry] of [[-19, 14, 0.5], [19, 14, -0.5], [-19, -6, 0.9], [19, -6, -0.9]]) {
    group.add(makeStatue(sx, sz, groundAt(sx, sz), ry));
    addCollider(sx, sz, 1.1);
  }
  // Broken pillars (decor tilt)
  for (const [bx, bz] of [[-3, 14], [4, 4], [-9, -8]]) {
    const p = makePillar(bx, bz, groundAt(bx, bz), rand(1.2, 2));
    p.rotation.z = rand(-0.12, 0.12);
    group.add(p);
    addCollider(bx, bz, 0.7);
  }
  // Roof beams overhead (open-air temple courtyard feel)
  for (const bz of [18, 8, -2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(25, 0.5, 0.8), new THREE.MeshStandardMaterial({ color: 0x6e6759, roughness: 0.95 }));
    beam.position.set(0, 6.4, bz);
    beam.castShadow = true;
    group.add(beam);
  }

  const torches = [];
  for (const [x, z] of [[-4, 24], [4, 24], [-4, 12], [4, 12], [-4, 0], [4, 0], [-14, -23], [14, -23], [-4, -32], [4, -32]]) {
    const y = groundAt(x, z);
    const t = makeTorch(x, z, y, true);
    group.add(t); torches.push(t); addCollider(x, z, 0.35);
  }

  // --- Gems (hidden symbols: west pink, east blue chambers) ----------------
  const collectibles = [];
  const gemSpots = [
    { x: -20, z: -9, color: 0xec4899, id: 'gemPink', label: 'Pink Sun Gem' },
    { x: 20, z: -9, color: 0x3b82f6, id: 'gemBlue', label: 'Blue Moon Gem' },
  ];
  for (const s of gemSpots) {
    // side shrine niche
    const niche = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), wallMat);
    niche.position.set(s.x, groundAt(s.x, s.z) + 1.3, s.z - 1.5);
    niche.castShadow = niche.receiveShadow = true;
    group.add(niche);
    addCollider(s.x, s.z - 1.5, 1.3);
    const gem = makeGem(s.color);
    const gy = groundAt(s.x, s.z);
    gem.position.set(s.x, gy + 1.5, s.z);
    group.add(gem);
    collectibles.push({ mesh: gem, type: 'gem', gemId: s.id, pos: gem.position.clone(), taken: false, label: s.label, onCollect: (a) => a.onGem(s.id, s.label) });
  }

  // Coins (5)
  const coinSpots = [[-8, 20], [9, 14], [-15, 2], [15, -4], [0, -11]];
  for (const [x, z] of coinSpots) {
    const coin = makeCoin(x, groundAt(x, z) + 1.1, z);
    group.add(coin);
    collectibles.push({ mesh: coin, type: 'coin', pos: coin.position.clone(), taken: false, label: 'Gold Coin', onCollect: (a) => a.onCoin() });
  }
  // Fruit (2)
  for (const [x, z] of [[-3, 22], [3, -10]]) {
    const f = makeFruit();
    f.position.set(x, groundAt(x, z) + 0.9, z);
    group.add(f);
    collectibles.push({ mesh: f, type: 'fruit', pos: f.position.clone(), taken: false, label: 'Healing Fruit', onCollect: (a) => a.onFruit() });
  }

  // --- Puzzle pedestal ------------------------------------------------------
  const pedPos = new THREE.Vector3(0, groundAt(0, -5), -5);
  const pedestal = new THREE.Group();
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 1.4), new THREE.MeshStandardMaterial({ color: 0xa79c85, roughness: 0.9 }));
  pBase.position.y = 0.65; pBase.castShadow = pBase.receiveShadow = true;
  pedestal.add(pBase);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.85, emissive: 0x8a6414, emissiveIntensity: 0.25 }));
  tablet.position.set(0, 1.9, -0.3); tablet.rotation.x = -0.35;
  pedestal.add(tablet);
  const pedLight = new THREE.PointLight(0xffc95e, 7, 9, 1.8);
  pedLight.position.y = 2.4;
  pedestal.add(pedLight);
  pedestal.position.copy(pedPos);
  group.add(pedestal);
  addCollider(0, -5, 1.5);
  const puzzleState = { solved: false };

  // --- Moving platform A: crosses main chasm (z -11.5 <-> -23.5) ------------
  function makePlatform(x, z, y, color = 0x8a5a33) {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 3.2),
      new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    deck.castShadow = deck.receiveShadow = true;
    g.add(deck);
    for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), new THREE.MeshStandardMaterial({ color: 0x5f3d20 }));
      post.position.set(ox, 0.5, oz);
      g.add(post);
    }
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 3.3),
      new THREE.MeshStandardMaterial({ color: 0xe8b64c, metalness: 0.8, roughness: 0.35, emissive: 0x6b4a00, emissiveIntensity: 0.4 }));
    trim.position.y = -0.2;
    g.add(trim);
    g.position.set(x, y, z);
    group.add(g);
    return g;
  }
  const platAState = { active: false };
  const platMeshA = makePlatform(0, -11.5, 0.35);
  const platformA = {
    mesh: platMeshA, half: 1.75, topY: 0.35 + 0.18,
    from: new THREE.Vector3(0, 0.35, -11.8), to: new THREE.Vector3(0, 0.35, -23.2),
    speed: 0.16, phase: 0, active: false, delta: new THREE.Vector3(), prev: platMeshA.position.clone(),
  };
  // --- Moving platform B: crosses altar chasm (x -9 <-> 9 at z=-26) ---------
  const platMeshB = makePlatform(9, -26, 1.75, 0x7a6a4f);
  const platformB = {
    mesh: platMeshB, half: 1.75, topY: 1.75 + 0.18,
    from: new THREE.Vector3(-9, 1.75, -26), to: new THREE.Vector3(9, 1.75, -26),
    speed: 0.2, phase: 0, active: false, delta: new THREE.Vector3(), prev: platMeshB.position.clone(),
  };
  const platforms = [platformA, platformB];

  function leverMesh() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.7), new THREE.MeshStandardMaterial({ color: 0x6e6759, roughness: 0.9 }));
    base.position.y = 0.4; base.castShadow = true;
    g.add(base);
    const pivot = new THREE.Group();
    pivot.position.y = 0.85;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.7 }));
    arm.position.y = 0.5;
    pivot.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 }));
    knob.position.y = 1.08;
    pivot.add(knob);
    g.add(pivot);
    g.userData.pivot = pivot;
    return g;
  }
  const lever1 = leverMesh();
  const lever1Pos = new THREE.Vector3(-4, groundAt(-4, -11), -11);
  lever1.position.copy(lever1Pos);
  group.add(lever1); addCollider(-4, -11, 0.6);
  const lever2 = leverMesh();
  const lever2Pos = new THREE.Vector3(9, groundAt(9, -26), -26);
  lever2.position.copy(lever2Pos);
  group.add(lever2); addCollider(9, -26, 0.6);
  const levers = { l1: false, l2: false };

  // --- Key III altar (west of altar chasm, on sanctum north band) -----------
  const altarPos = new THREE.Vector3(-10, groundAt(-10, -26), -26);
  const altar = new THREE.Group();
  const aBase = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.85, 1.2, 10), new THREE.MeshStandardMaterial({ color: 0xa79c85, roughness: 0.9 }));
  aBase.position.y = 0.6; aBase.castShadow = aBase.receiveShadow = true;
  altar.add(aBase);
  const altarLight = new THREE.PointLight(0xffd97a, 7, 8, 1.8);
  altarLight.position.y = 2;
  altar.add(altarLight);
  altar.position.copy(altarPos);
  group.add(altar);
  addCollider(-10, -26, 0.85);
  const key3Mesh = makeKeyMesh();
  key3Mesh.position.set(-10, altarPos.y + 1.9, -26);
  group.add(key3Mesh);
  collectibles.push({ mesh: key3Mesh, type: 'key3', pos: key3Mesh.position.clone(), taken: false, label: 'Third Temple Key', onCollect: (a) => a.onKey('key3') });

  // Decorative sealed chests flanking the hall
  for (const [x, z, ry] of [[-21, 20, 0.4], [21, 20, -0.4], [-21, -10, 0.9], [21, -10, -0.9]]) {
    const ch = makeChest(false);
    ch.position.set(x, groundAt(x, z), z);
    ch.rotation.y = ry;
    group.add(ch);
    addCollider(x, z, 1.1);
  }

  // --- Final ancient door ---------------------------------------------------
  const doorZ = -35;
  const doorY = groundAt(0, doorZ);
  const finalDoor = makeDoor({ w: 3, h: 4.2, mat: new THREE.MeshStandardMaterial({ color: 0x6e6759, roughness: 0.85 }) });
  finalDoor.group.position.set(0, doorY, doorZ);
  group.add(finalDoor.group);
  for (const s of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1, 5, 1), wallMat);
    frame.position.set(s * 2.1, doorY + 2.5, doorZ);
    frame.castShadow = frame.receiveShadow = true;
    group.add(frame);
    addCollider(s * 2.1, doorZ, 0.7);
  }
  const finalDoorObj = { ...finalDoor, openT: 0, target: 0, pos: new THREE.Vector3(0, doorY, doorZ), collider: { x: 0, z: doorZ, r: 1.8, disabled: false } };
  colliders.push(finalDoorObj.collider);
  const exitPos = new THREE.Vector3(0, groundAt(0, -38), -38);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc95e, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.position.set(exitPos.x, exitPos.y + 3, exitPos.z);
  group.add(beacon);

  const dust = makeParticles(150, 30, [0.5, 8], 0xffe2a8, 0.13, 0.5);
  group.add(dust);

  const interactives = [
    {
      pos: pedPos.clone().add(new THREE.Vector3(0, 1.6, 0)), radius: 3.4, mesh: pedestal,
      prompt: (a) => puzzleState.solved ? null : (a.inv.hasItem('gemPink') && a.inv.hasItem('gemBlue')
        ? 'Press E to solve the sequence puzzle 🏛️'
        : `Sealed tablet — find both hidden gems (${(a.inv.hasItem('gemPink') ? 1 : 0) + (a.inv.hasItem('gemBlue') ? 1 : 0)}/2)`),
      onUse: (a) => {
        if (puzzleState.solved) return;
        if (!(a.inv.hasItem('gemPink') && a.inv.hasItem('gemBlue'))) {
          a.toast('🏛️ The tablet stays sealed. Find the Pink Gem (west shrine) and Blue Gem (east shrine).');
          a.playSound('locked');
          return;
        }
        a.openTemplePuzzle(() => {
          puzzleState.solved = true;
          platformA.active = true;
          tablet.material.emissiveIntensity = 1.6;
          a.playSound('puzzleOk');
          a.addScore(300);
          a.toast('🛗 The stone tablet sinks — a moving platform rumbles to life across the chasm!');
          a.setMission(2, '🛗 Ride the moving platform across the chasm to the sanctum');
          a.playAnimation('interact');
        });
      },
    },
    {
      pos: lever1Pos.clone().add(new THREE.Vector3(0, 1, 0)), radius: 2.6, mesh: lever1,
      prompt: () => levers.l1 ? null : 'Press E to pull the lever 🕹️',
      onUse: (a) => {
        if (levers.l1) return;
        levers.l1 = true;
        lever1.userData.pivot.rotation.z = 0.9;
        platformB.active = true;
        a.playSound('door');
        a.addScore(100);
        a.toast('🕹️ Lever pulled — the altar platform awakens on the far side!');
        a.playAnimation('interact');
      },
    },
    {
      pos: lever2Pos.clone().add(new THREE.Vector3(0, 1, 0)), radius: 2.6, mesh: lever2,
      prompt: () => levers.l2 ? null : 'Press E to pull the sanctum lever 🕹️',
      onUse: (a) => {
        if (levers.l2) return;
        levers.l2 = true;
        lever2.userData.pivot.rotation.z = 0.9;
        if (!platformB.active) platformB.active = true;
        a.playSound('door');
        a.addScore(100);
        a.toast('🕹️ The altar platform hums to life!');
        a.playAnimation('interact');
      },
    },
    {
      pos: new THREE.Vector3(0, doorY + 1.6, doorZ + 1.8), radius: 3.4, mesh: finalDoor.group,
      prompt: (a) => finalDoorObj.target > 0 ? null : (a.inv.hasKey('key3') ? 'Press E to unlock the ancient door 🔑' : 'Ancient door sealed — you need the Third Key 🔒'),
      onUse: (a) => {
        if (finalDoorObj.target > 0) return;
        if (!a.inv.hasKey('key3')) { a.toast('🔒 Sealed! Claim the Third Key from the altar across the second chasm.'); a.playSound('locked'); return; }
        finalDoorObj.target = 1;
        a.playSound('door');
        a.addScore(200);
        a.toast('🚪 The ancient door grinds open — golden light spills through!');
        a.setMission(4, '🚪 Step through the ancient door to the final chamber!');
        a.playAnimation('interact');
      },
    },
  ];

  const hazards = [];
  let gemToastDone = false;
  return {
    id: 3, group,
    spawn: new THREE.Vector3(0, groundAt(0, 26), 26), spawnYaw: Math.PI,
    groundAt, bounds: { radius: 60, minX: -24, maxX: 24, minZ: -39, maxZ: 30 },
    colliders, collectibles, interactives,
    doors: [finalDoorObj], platforms, decks: [], hazards,
    exit: { pos: exitPos, radius: 2.4, ready: () => finalDoorObj.target > 0, hint: 'Unlock the ancient door with the Third Key first!' },
    killY: -2.2,
    env: {
      bg: new THREE.Color(0xe8c98f), fog: new THREE.Color(0xd9b380), fogDensity: 0.016,
      sun: 0xffdfae, sunI: 2.0, hemiSky: 0xffe2b0, hemiGround: 0x6b5a40, hemiI: 0.65,
      sunPos: new THREE.Vector3(-18, 30, 20),
    },
    update(t, dt) {
      for (const p of platforms) {
        p.prev.copy(p.mesh.position);
        if (p.active) {
          const ping = (Math.sin(t * p.speed * Math.PI + p.phase) + 1) / 2; // 0..1 ping-pong
          p.mesh.position.lerpVectors(p.from, p.to, ping);
          p.delta.copy(p.mesh.position).sub(p.prev);
          p.topY = p.mesh.position.y + 0.18;
        } else {
          p.delta.set(0, 0, 0);
        }
      }
      for (const tch of torches) {
        const flick = 0.85 + Math.sin(t * 12 + tch.position.x * 5) * 0.13;
        if (tch.userData.flame) tch.userData.flame.scale.set(flick, 1 + Math.sin(t * 10 + tch.position.z) * 0.16, flick);
        if (tch.userData.light) tch.userData.light.intensity = 9 * flick;
      }
      key3Mesh.rotation.y = t * 1.5;
      key3Mesh.position.y = altarPos.y + 1.9 + Math.sin(t * 2) * 0.12;
      beacon.material.opacity = 0.2 + Math.sin(t * 2.4) * 0.09;
      if (!puzzleState.solved) tablet.material.emissiveIntensity = 0.25 + Math.sin(t * 1.6) * 0.12;
      updateParticles(dust, t, dt);
      void platAState; void gemToastDone;
    },
  };
}
