import * as THREE from 'three';

/*
 * Shared procedural world builders (the "Blender-style" asset library):
 * every prop is real geometry the player can collide with / interact with.
 * Swap any builder for a GLB loader later without touching level logic.
 */
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const MATS = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 0.95 }),
  trunkDark: new THREE.MeshStandardMaterial({ color: 0x4f3822, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x2e7d46, roughness: 0.85 }),
  leafLight: new THREE.MeshStandardMaterial({ color: 0x3f9e57, roughness: 0.85 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: 0x35a06b, roughness: 0.8, side: THREE.DoubleSide }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.95, flatShading: true }),
  rockDark: new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: 0.95, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0x9a917e, roughness: 0.92 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x6e6759, roughness: 0.95 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5f3d20, roughness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe8b64c, metalness: 0.9, roughness: 0.28, emissive: 0x6b4a00, emissiveIntensity: 0.35 }),
  goldBright: new THREE.MeshStandardMaterial({ color: 0xffd97a, metalness: 0.85, roughness: 0.2, emissive: 0x8a6414, emissiveIntensity: 0.6 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.7, roughness: 0.55 }),
  parchment: new THREE.MeshStandardMaterial({ color: 0xe8d9b0, roughness: 0.9 }),
};

export function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }

/** Displaced terrain plane. heightFn(x,z) MUST match level.groundAt. */
export function makeGround(size, segments, heightFn, matOpts) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(matOpts?.cA ?? 0xffffff);
  const cB = new THREE.Color(matOpts?.cB ?? 0xb9a77f);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightFn(x, z);
    pos.setY(i, y);
    tmp.copy(cA).lerp(cB, THREE.MathUtils.clamp((y + 2) / 9, 0, 1) * 0.55);
    const sp = 0.92 + Math.random() * 0.16;
    colors[i * 3] = tmp.r * sp; colors[i * 3 + 1] = tmp.g * sp; colors[i * 3 + 2] = tmp.b * sp;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: matOpts?.color ?? 0xffffff, vertexColors: true,
    roughness: matOpts?.roughness ?? 0.95, metalness: 0,
    ...(matOpts?.bump ? { bumpMap: matOpts.bump, bumpScale: 0.4 } : {}),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function makeTree(x, z, groundY, s = 1) {
  const g = new THREE.Group();
  const h = rand(2.6, 3.8) * s;
  const trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.28 * s, h, 8), pick([MATS.trunk, MATS.trunkDark])));
  trunk.position.y = h / 2;
  trunk.rotation.z = rand(-0.07, 0.07);
  g.add(trunk);
  const canopies = new THREE.Group();
  const n = 3 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const c = shadowed(new THREE.Mesh(new THREE.SphereGeometry(rand(1.1, 1.8) * s, 10, 8), pick([MATS.leaf, MATS.leafLight])));
    c.position.set(rand(-0.9, 0.9) * s, h + rand(0.2, 1.3) * s, rand(-0.9, 0.9) * s);
    c.scale.y = 0.78;
    canopies.add(c);
  }
  g.add(canopies);
  g.position.set(x, groundY - 0.1, z);
  g.rotation.y = rand(0, Math.PI * 2);
  g.userData.canopy = canopies;
  return g;
}

export function makePalm(x, z, groundY, s = 1) {
  const g = new THREE.Group();
  const h = rand(2.8, 4.2) * s;
  const trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.22 * s, h, 8), MATS.trunk));
  trunk.position.y = h / 2;
  trunk.rotation.z = rand(-0.16, 0.16);
  g.add(trunk);
  const top = new THREE.Group();
  top.position.y = h;
  top.position.x = -Math.sin(trunk.rotation.z) * h * 0.5;
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.5 * s, 2.1 * s, 1, 4), MATS.palmLeaf);
    const p = frond.geometry.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const y = p.getY(v);
      p.setZ(v, -Math.pow((y / (2.1 * s)) + 0.5, 2) * 0.7 * s);
    }
    frond.geometry.computeVertexNormals();
    frond.castShadow = true;
    frond.position.y = 0.15;
    const pivot = new THREE.Group();
    pivot.add(frond);
    frond.position.z = 0; frond.position.y = 0;
    frond.geometry.translate(0, 1.0 * s, 0);
    pivot.rotation.y = (i / 7) * Math.PI * 2 + rand(-0.2, 0.2);
    pivot.rotation.x = rand(0.5, 0.85);
    top.add(pivot);
  }
  g.add(top);
  g.position.set(x, groundY - 0.1, z);
  g.userData.canopy = top;
  return g;
}

export function makeRock(x, z, groundY, s = 1) {
  const geo = new THREE.SphereGeometry(1, 9, 7);
  const p = geo.attributes.position;
  const seed = rand(0, 20);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + 0.28 * (0.55 * Math.sin(v.x * 5 + seed) * Math.cos(v.y * 4 - seed) + 0.35 * Math.sin(v.z * 7 + v.x * 3 + seed));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const m = shadowed(new THREE.Mesh(geo, pick([MATS.rock, MATS.rockDark])));
  m.scale.setScalar(s);
  m.position.set(x, groundY + s * 0.12, z);
  m.rotation.y = rand(0, 6.28);
  return m;
}

export function makeCoin(x, y, z) {
  const g = new THREE.Group();
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 20), MATS.goldBright);
  coin.rotation.x = Math.PI / 2;
  coin.castShadow = true;
  g.add(coin);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 20), MATS.gold);
  g.add(inner);
  g.position.set(x, y, z);
  return g;
}

export function makeKeyMesh() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 10), MATS.goldBright);
  shaft.rotation.z = Math.PI / 2;
  g.add(shaft);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 10, 20), MATS.goldBright);
  bow.position.x = -0.48;
  g.add(bow);
  const bit1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.07), MATS.goldBright);
  bit1.position.set(0.24, -0.15, 0);
  g.add(bit1);
  const bit2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.07), MATS.goldBright);
  bit2.position.set(0.36, -0.11, 0);
  g.add(bit2);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function makeCrystal(color, s = 1) {
  const mat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.85,
    metalness: 0.15, roughness: 0.25, transparent: true, opacity: 0.92,
  });
  const g = new THREE.Group();
  const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
  main.scale.set(1, 1.9, 1);
  main.position.y = 0.55;
  main.castShadow = true;
  g.add(main);
  for (let i = 0; i < 3; i++) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mat);
    shard.scale.set(1, 1.8, 1);
    shard.position.set(Math.cos(i * 2.1) * 0.38, 0.3, Math.sin(i * 2.1) * 0.38);
    shard.rotation.z = rand(-0.35, 0.35);
    g.add(shard);
  }
  const light = new THREE.PointLight(color, 6, 8, 1.8);
  light.position.y = 1;
  g.add(light);
  g.scale.setScalar(s);
  g.userData.mat = mat;
  g.userData.light = light;
  return g;
}

export function makeGem(color) {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.2 }),
  );
  gem.scale.y = 1.35;
  gem.castShadow = true;
  g.add(gem);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 22), MATS.goldBright);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  return g;
}

export function makeFruit() {
  const g = new THREE.Group();
  const apple = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xe23b3b, roughness: 0.35 }));
  apple.castShadow = true;
  g.add(apple);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6), MATS.woodDark);
  stem.position.y = 0.28; stem.rotation.z = 0.3;
  g.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), MATS.leafLight);
  leaf.scale.set(1.4, 0.35, 0.7); leaf.position.set(0.14, 0.34, 0);
  g.add(leaf);
  return g;
}

export function makeChest(openable = true) {
  const g = new THREE.Group();
  const base = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 1.05), MATS.woodDark));
  base.position.y = 0.39;
  g.add(base);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.78, -0.52);
  const lidGeo = new THREE.CylinderGeometry(0.53, 0.53, 1.7, 16, 1, false, 0, Math.PI);
  lidGeo.rotateZ(Math.PI / 2);
  // Cylinder half-shell opens upward; offset so hinge works
  const lid = shadowed(new THREE.Mesh(lidGeo, MATS.wood));
  lid.rotation.z = 0;
  lid.position.set(0, 0, 0.52);
  lidPivot.add(lid);
  g.add(lidPivot);
  for (const x of [-0.62, 0, 0.62]) {
    const strap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.82, 1.1), MATS.iron));
    strap.position.set(x, 0.39, 0);
    g.add(strap);
  }
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.1), MATS.gold);
  lockPlate.position.set(0, 0.62, 0.56);
  g.add(lockPlate);
  // Gold pile (visible when open)
  const pile = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10), MATS.goldBright);
    c.position.set(rand(-0.65, 0.65), 0.74 + rand(0, 0.12), rand(-0.35, 0.35));
    c.rotation.set(rand(-0.5, 0.5), rand(0, 3), rand(-0.5, 0.5));
    pile.add(c);
  }
  pile.visible = false;
  g.add(pile);
  g.userData.lidPivot = lidPivot;
  g.userData.pile = pile;
  g.userData.lockPlate = lockPlate;
  void openable;
  return g;
}

/** A hinged door. Returns {group, lidPivot, setOpen01(t), collider} */
export function makeDoor({ w = 2.6, h = 3.2, mat = null } = {}) {
  const g = new THREE.Group();
  const doorMat = mat || new THREE.MeshStandardMaterial({ color: 0x5f3d20, roughness: 0.85 });
  const pivot = new THREE.Group();
  pivot.position.set(-w / 2, 0, 0);
  const slab = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), doorMat));
  slab.position.set(w / 2, h / 2, 0);
  pivot.add(slab);
  // Iron bands + ring handle
  for (const y of [0.5, h / 2, h - 0.5]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.22), MATS.iron);
    band.position.set(w / 2, y, 0);
    pivot.add(band);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 18), MATS.gold);
  ring.position.set(w - 0.35, h / 2, 0.18);
  pivot.add(ring);
  g.add(pivot);
  return { group: g, pivot, slab };
}

export function makePillar(x, z, groundY, h = 4.2, mat = null) {
  const g = new THREE.Group();
  const m = mat || MATS.stone;
  const base = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), MATS.stoneDark));
  base.position.y = 0.25; g.add(base);
  const shaft = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, h, 12), m));
  shaft.position.y = 0.5 + h / 2; g.add(shaft);
  const cap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.4, 1.05), MATS.stoneDark));
  cap.position.y = 0.5 + h + 0.2; g.add(cap);
  g.position.set(x, groundY, z);
  return g;
}

export function makeStatue(x, z, groundY, ry = 0) {
  const g = new THREE.Group();
  const pedestal = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.5), MATS.stoneDark));
  pedestal.position.y = 0.4; g.add(pedestal);
  const body = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.2, 4, 12), MATS.stone));
  body.position.y = 1.9; g.add(body);
  const head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), MATS.stone));
  head.position.y = 3.15; g.add(head);
  // Crown spikes
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 6), MATS.gold);
    const a = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.3, 3.6, Math.sin(a) * 0.3);
    g.add(spike);
  }
  // Glowing eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffd97a, emissive: 0xffb020, emissiveIntensity: 2 });
  for (const sx of [-0.15, 0.15]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
    eye.position.set(sx, 3.2, 0.38);
    g.add(eye);
  }
  // Outstretched arms (boxes)
  for (const s of [-1, 1]) {
    const arm = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.26), MATS.stone));
    arm.position.set(s * 0.85, 2.45, 0.15);
    arm.rotation.z = s * -0.25;
    g.add(arm);
  }
  g.position.set(x, groundY, z);
  g.rotation.y = ry;
  return g;
}

export function makeTorch(x, z, groundY, withLight = true) {
  const g = new THREE.Group();
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.5, 8), MATS.woodDark));
  pole.position.y = 0.75; g.add(pole);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.22, 10), MATS.iron);
  cup.position.y = 1.55; g.add(cup);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa028, transparent: true, opacity: 0.9 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 10), flameMat);
  flame.position.y = 1.9;
  g.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 8), new THREE.MeshBasicMaterial({ color: 0xffd97a }));
  flame2.position.y = 1.92;
  g.add(flame2);
  let light = null;
  if (withLight) {
    light = new THREE.PointLight(0xff9a30, 9, 11, 1.9);
    light.position.y = 2.0;
    g.add(light);
  }
  g.position.set(x, groundY, z);
  g.userData.flame = flame; g.userData.flame2 = flame2; g.userData.light = light;
  return g;
}

/** Animated waterfall sheet (shader-ish via moving opacity stripes texture offset). */
export function makeWaterfall(w = 5, h = 9) {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(160,220,255,0.55)';
  ctx.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
    ctx.fillRect(Math.random() * 64, Math.random() * 256, 2, 12 + Math.random() * 30);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }),
  );
  sheet.position.y = h / 2;
  g.add(sheet);
  // Mist puff at base
  const mist = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  mist.scale.set(1.6, 0.45, 1);
  mist.position.y = 0.4;
  g.add(mist);
  g.userData.tex = tex;
  g.userData.mist = mist;
  return g;
}

export function makeBird(color = 0x374151) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat);
  body.scale.set(1, 0.8, 1.8);
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat);
  head.position.set(0, 0.08, 0.38);
  g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.06, 0.55);
  g.add(beak);
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.03, 0.34), mat);
    wing.position.x = s * 0.58;
    pivot.add(wing);
    pivot.position.set(s * 0.1, 0.08, 0);
    g.add(pivot);
    wings.push(pivot);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.3), mat);
  tail.position.set(0, 0.04, -0.42);
  g.add(tail);
  g.userData.wings = wings;
  return g;
}

export function makeButterfly(color = 0xff8c42) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), mat);
    wing.position.x = s * 0.13;
    wing.rotation.x = -Math.PI / 2;
    pivot.add(wing);
    g.add(pivot);
    wings.push(pivot);
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 3, 6), new THREE.MeshBasicMaterial({ color: 0x222222 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  g.userData.wings = wings;
  return g;
}

/** Soft glowing sprite texture for particles/lights. */
let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

export function makeParticles(count, area, heights, color, size = 0.18, opacity = 0.7) {
  const positions = new Float32Array(count * 3);
  const data = [];
  for (let i = 0; i < count; i++) {
    const x = rand(-area, area), z = rand(-area, area);
    const y = rand(heights[0], heights[1]);
    positions.set([x, y, z], i * 3);
    data.push({ x, y, z, phase: rand(0, 6.28), speed: rand(0.4, 1.2) });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size, map: glowTexture(), transparent: true, opacity,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  pts.userData.data = data;
  pts.frustumCulled = false;
  return pts;
}

export function updateParticles(pts, t, dt) {
  const attr = pts.geometry.attributes.position;
  const arr = attr.array;
  const data = pts.userData.data;
  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    d.y += Math.sin(t * 0.6 + d.phase) * dt * 0.25;
    arr[i * 3] = d.x + Math.sin(t * d.speed + d.phase) * 0.5;
    arr[i * 3 + 1] = d.y;
    arr[i * 3 + 2] = d.z + Math.cos(t * d.speed * 0.8 + d.phase) * 0.5;
  }
  attr.needsUpdate = true;
}

/** Burst of gold sparkles used on collect / victory. */
export function makeBurst(origin, color = 0xffd97a, count = 40, spread = 3) {
  const positions = new Float32Array(count * 3);
  const vels = [];
  for (let i = 0; i < count; i++) {
    positions.set([origin.x, origin.y, origin.z], i * 3);
    vels.push(new THREE.Vector3(rand(-1, 1), rand(0.4, 1.6), rand(-1, 1)).normalize().multiplyScalar(rand(1, spread)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size: 0.28, map: glowTexture(), transparent: true, opacity: 1,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  pts.userData = { vels, life: 0, maxLife: 1.1 };
  pts.frustumCulled = false;
  return pts;
}

export function updateBurst(pts, dt) {
  const u = pts.userData;
  u.life += dt;
  const attr = pts.geometry.attributes.position;
  const arr = attr.array;
  for (let i = 0; i < u.vels.length; i++) {
    const v = u.vels[i];
    v.y -= 3.5 * dt;
    arr[i * 3] += v.x * dt; arr[i * 3 + 1] += v.y * dt; arr[i * 3 + 2] += v.z * dt;
  }
  attr.needsUpdate = true;
  pts.material.opacity = Math.max(0, 1 - u.life / u.maxLife);
  return u.life < u.maxLife;
}

export function disposeGroup(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose?.(); }
    }
  });
}
