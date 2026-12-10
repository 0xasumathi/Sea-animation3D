/* ============================================================
   Marine creatures — sculpted fish bodies with traveling-wave
   spine bending, fin-ray fins, realistic eyes, lifelike steering
   (variable speed, burst-and-coast, banking into turns), plus
   a sea turtle, jellyfish and a shark.
   ============================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPECIES, makeFishSkin } from './textures.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* smooth (cosine) interpolation through [x,y] control points */
function profileAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const t = (x - x0) / (x1 - x0);
      const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
      return y0 + (y1 - y0) * s;
    }
  }
  return pts[pts.length - 1][1];
}

const DEPTH_PROFILE = [[0, 0.05], [0.07, 0.55], [0.16, 0.85], [0.30, 1.0], [0.45, 0.98], [0.62, 0.86], [0.78, 0.68], [0.90, 0.48], [1, 0.30]];
const WIDTH_PROFILE = [[0, 0.62], [0.2, 0.64], [0.4, 0.58], [0.7, 0.5], [1, 0.38]];
const FISH_L = 1.15, FISH_FRONT = FISH_L / 2;

/* Parametric fish body: elliptical cross-sections along the spine,
   peaked back, flattened belly, narrow tail peduncle. UV: u around
   the body (0 = belly seam), v nose(0) -> tail(1). Forward = +Z. */
function createFishBodyGeometry(sp) {
  const rings = 26, radial = 20;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i <= rings; i++) {
    const s = i / rings;
    const z = FISH_FRONT - s * FISH_L;
    const depthR = sp.depthR * profileAt(DEPTH_PROFILE, s);
    const widthR = depthR * profileAt(WIDTH_PROFILE, s) * sp.widthMul;
    for (let j = 0; j <= radial; j++) {
      const th = -Math.PI / 2 + (j / radial) * Math.PI * 2;
      const sn = Math.sin(th), cs = Math.cos(th);
      let x = widthR * cs * (1 - 0.16 * Math.pow(Math.max(0, sn), 2));
      let y = depthR * sn;
      if (sn < 0) y *= 0.94;
      positions.push(x, y, z);
      uvs.push(j / radial, s);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ---------------- fin shapes (ShapeGeometry, UVs normalised 0..1) ---------------- */
function normalizeUVs(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox, uv = geo.attributes.uv, pos = geo.attributes.position;
  const sx = bb.max.x - bb.min.x || 1, sy = bb.max.y - bb.min.y || 1;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, (pos.getY(i) - bb.min.y) / sy);
  return geo;
}
function tailFinGeometry(len = 0.44, span = 0.46) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.45, span * 0.42, len * 0.92, span * 0.52);
  s.quadraticCurveTo(len * 0.72, span * 0.16, len * 0.62, 0);
  s.quadraticCurveTo(len * 0.72, -span * 0.16, len * 0.92, -span * 0.52);
  s.quadraticCurveTo(len * 0.45, -span * 0.42, 0, 0);
  return normalizeUVs(new THREE.ShapeGeometry(s, 10));
}
function dorsalGeometry(baseLen = 0.62, maxH = 0.16) {
  const s = new THREE.Shape();
  const N = 14;
  s.moveTo(-baseLen / 2, 0);
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = -baseLen / 2 + t * baseLen;
    const h = maxH * (0.30 + 0.70 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)), 0.85)) * (0.88 + 0.12 * Math.sin(t * Math.PI * 6));
    s.lineTo(x, h);
  }
  s.lineTo(baseLen / 2, 0);
  s.closePath();
  return normalizeUVs(new THREE.ShapeGeometry(s));
}
function pectoralGeometry(len = 0.34, chord = 0.30) {
  const s = new THREE.Shape();
  s.moveTo(0, -chord / 2);
  s.quadraticCurveTo(len * 0.7, -chord * 0.34, len, -chord * 0.05);
  s.quadraticCurveTo(len * 0.72, chord * 0.30, 0, chord / 2);
  s.closePath();
  return normalizeUVs(new THREE.ShapeGeometry(s));
}

/* ---------------- shared creature materials ---------------- */
let TEX = null;
const skinMatCache = new Map(), finMatCache = new Map();

/* registry of materials whose env-map reflection intensity scales with
   the environment preset (so fish don't glow in deep night mode) */
const envMats = [];
function regEnv(mat) { mat.userData.baseEnv = mat.envMapIntensity; envMats.push(mat); return mat; }
export function setCreatureEnvScale(k) {
  for (const m of envMats) m.envMapIntensity = m.userData.baseEnv * k;
}
function skinMaterial(sp) {
  if (!skinMatCache.has(sp.name)) {
    const tex = makeFishSkin(sp);
    skinMatCache.set(sp.name, regEnv(new THREE.MeshPhysicalMaterial({
      map: tex, bumpMap: tex, bumpScale: 0.6,
      roughness: 0.5, metalness: sp.metal,
      clearcoat: 0.55, clearcoatRoughness: 0.4,
      iridescence: 0.25, iridescenceIOR: 1.3,
      envMapIntensity: 0.55,
    })));
  }
  return skinMatCache.get(sp.name);
}
function finMaterial(sp) {
  if (!finMatCache.has(sp.name)) {
    finMatCache.set(sp.name, regEnv(new THREE.MeshPhysicalMaterial({
      map: TEX.fin, color: new THREE.Color(sp.fin),
      transparent: true, opacity: 0.95, alphaTest: 0.05,
      side: THREE.DoubleSide, depthWrite: false,
      roughness: 0.55, metalness: 0, envMapIntensity: 0.4,
    })));
  }
  return finMatCache.get(sp.name);
}

/* vertex-coloured merged geometry helper (eyes / mouth / gill ridge) */
const _mx = new THREE.Matrix4();
function coloredGeo(geo, hex, matrix) {
  geo.applyMatrix4(matrix);
  const col = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const composeM = (px, py, pz, euler, sx, sy, sz) =>
  new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3(sx, sy, sz));

/* ---------------- fish construction ---------------- */
const speciesBag = [];
SPECIES.forEach((s, i) => { for (let k = 0; k < s.weight; k++) speciesBag.push(i); });
export function pickSpecies() { return SPECIES[pick(speciesBag)]; }

export function createFish(sp) {
  const group = new THREE.Group();          /* world position + heading */
  const orient = new THREE.Group();         /* banking / bobbing layer */
  group.add(orient);

  const bodyGeo = createFishBodyGeometry(sp);
  const body = new THREE.Mesh(bodyGeo, skinMaterial(sp));
  orient.add(body);

  const finMat = finMaterial(sp);

  /* tail fin + peduncle on a pivot (position also follows the body wave) */
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -FISH_FRONT + 0.02);
  const peduncle = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), skinMaterial(sp));
  peduncle.scale.set(0.07, 0.115, 0.20);
  peduncle.position.z = -0.04;
  tailPivot.add(peduncle);
  const tailGeo = tailFinGeometry(0.44, 0.46 * (sp.tailSpanMul || 1));
  tailGeo.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, finMat);
  tail.position.z = -0.10;
  tail.renderOrder = 3;
  tailPivot.add(tail);
  orient.add(tailPivot);

  /* fixed fins merged into one mesh: dorsal, anal, pelvic pair */
  const fixedParts = [];
  const dorsalGeo = dorsalGeometry(0.62, sp.dorsalH);
  dorsalGeo.rotateY(Math.PI / 2);
  dorsalGeo.translate(0, sp.depthR * 0.80, 0.03);
  fixedParts.push(dorsalGeo);
  const analGeo = dorsalGeometry(0.46, sp.dorsalH * 0.8);
  analGeo.scale(0.85, -0.75, 1);
  analGeo.rotateY(Math.PI / 2);
  analGeo.translate(0, -sp.depthR * 0.80, -0.17);
  fixedParts.push(analGeo);
  for (const side of [1, -1]) {
    const pg = pectoralGeometry(0.34, 0.30);
    pg.scale(0.5 * side, 0.5, 1);
    pg.rotateX(-Math.PI / 2);
    pg.rotateY(side * 0.55);
    pg.translate(side * sp.depthR * 0.30, -sp.depthR * 0.82, 0.30);
    fixedParts.push(pg);
  }
  const fixedFins = new THREE.Mesh(mergeGeometries(fixedParts, false), finMat);
  fixedFins.renderOrder = 3;
  orient.add(fixedFins);

  /* pectoral fins on animated pivots */
  const widthAtGill = sp.depthR * 0.55 * sp.widthMul;
  const mkPectoral = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * widthAtGill, -0.03, 0.30);
    const g = pectoralGeometry(0.36, 0.32);
    g.rotateX(-Math.PI / 2);
    if (side < 0) g.scale(-1, 1, 1);
    const mesh = new THREE.Mesh(g, finMat);
    mesh.renderOrder = 3;
    pivot.add(mesh);
    orient.add(pivot);
    return pivot;
  };
  const pectR = mkPectoral(1), pectL = mkPectoral(-1);

  /* eyes (iris + pupil), mouth ring and gill ridge merged, vertex-coloured */
  const eyeParts = [];
  const depthAt = (s) => sp.depthR * profileAt(DEPTH_PROFILE, s);
  const widthAt = (s) => depthAt(s) * profileAt(WIDTH_PROFILE, s) * sp.widthMul;
  for (const side of [1, -1]) {
    const ec = new THREE.Vector3(side * widthAt(0.18) * 0.80, depthAt(0.18) * 0.28, FISH_FRONT - 0.18 * FISH_L);
    const dir = new THREE.Vector3(side * 0.8, 0.18, 0.55).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    const er = 0.042 * sp.eyeScale;
    eyeParts.push(coloredGeo(
      new THREE.SphereGeometry(er, 12, 10), sp.iris,
      new THREE.Matrix4().compose(ec, q, new THREE.Vector3(0.6, 1, 1))));
    const pc = ec.clone().addScaledVector(dir, er * 0.55);
    eyeParts.push(coloredGeo(
      new THREE.SphereGeometry(er * 0.55, 10, 8), '#0a0c0e',
      new THREE.Matrix4().compose(pc, q, new THREE.Vector3(0.45, 1, 1))));
  }
  /* mouth */
  eyeParts.push(coloredGeo(
    new THREE.TorusGeometry(0.048, 0.014, 8, 16), '#6b5750',
    composeM(0, -0.015, FISH_FRONT - 0.005, new THREE.Euler(0.15, 0, 0), 1, 0.75, 1)));
  /* gill-cover ridge */
  eyeParts.push(coloredGeo(
    new THREE.TorusGeometry(depthAt(0.24) * 0.99, 0.011, 8, 28), sp.top,
    composeM(0, 0, FISH_FRONT - 0.24 * FISH_L, new THREE.Euler(0, 0, 0), profileAt(WIDTH_PROFILE, 0.24) * sp.widthMul * 0.99, 1, 1)));
  const eyeMesh = new THREE.Mesh(
    mergeGeometries(eyeParts, false),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.1 }));
  orient.add(eyeMesh);

  const scale = rand(0.78, 1.42);
  group.scale.setScalar(scale);
  const start = new THREE.Vector3(rand(-18, 18), rand(3, 11), rand(-18, 18));
  group.position.copy(start);

  return {
    group, orient, body, tailPivot, pectR, pectL, sp,
    base: bodyGeo.attributes.position.array.slice(),
    vel: new THREE.Vector3(rand(-1, 1), rand(-0.15, 0.15), rand(-1, 1)).normalize().multiplyScalar(sp.speed * 0.7),
    dir: new THREE.Vector3(0, 0, 1),
    target: start.clone(),
    phase: rand(0, 6.28), rowPhase: rand(0, 6.28),
    freqVar: rand(0.85, 1.15), ampVar: rand(0.85, 1.2), speedVar: rand(0.8, 1.2),
    social: rand(0.5, 1.3),
    depthOff: rand(sp.band[0], sp.band[1]),
    burst: 0, burstTimer: rand(4, 16),
    roll: 0, curSpeed: sp.speed * 0.7,
  };
}

/* ---------------- fish behaviour + swimming deformation ---------------- */
const _force = new THREE.Vector3(), _toT = new THREE.Vector3(), _des = new THREE.Vector3(),
      _dir = new THREE.Vector3(), _feed = new THREE.Vector3(), _dummy = new THREE.Object3D();

export function updateFishSchool(fishes, ctx, dt, t) {
  const { getFloorY, currentFactor } = ctx;
  const cf = currentFactor();
  for (let fi = 0; fi < fishes.length; fi++) {
    const f = fishes[fi];
    const pos = f.group.position, sp = f.sp;

    /* burst-and-coast darts */
    f.burst *= Math.exp(-dt * 0.7);
    f.burstTimer -= dt;
    if (f.burstTimer <= 0) { f.burst = rand(0.6, 1.2); f.burstTimer = rand(7, 18); }

    _force.set(0, 0, 0);
    /* wander toward a waypoint, renewed on arrival */
    _toT.copy(f.target).sub(pos);
    if (_toT.length() < 3) {
      const a = rand(0, Math.PI * 2), r = rand(4, 30);
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      f.target.set(tx, clamp(getFloorY(tx, tz) + rand(sp.band[0], sp.band[1]), 1.5, 16), tz);
      _toT.copy(f.target).sub(pos);
    }
    _force.addScaledVector(_toT.normalize(), 0.6);
    /* organic heading noise (sum of slow sines — no robotic paths) */
    _force.x += Math.sin(t * 0.37 + f.phase * 3.1) * 0.16;
    _force.y += Math.sin(t * 0.29 + f.phase * 1.7) * 0.10;
    _force.z += Math.cos(t * 0.33 + f.phase * 2.3) * 0.16;

    /* gentle schooling */
    let sepX = 0, sepY = 0, sepZ = 0, aliX = 0, aliZ = 0, cohX = 0, cohZ = 0, nCount = 0;
    for (let oi = 0; oi < fishes.length; oi++) {
      const o = fishes[oi];
      if (o === f) continue;
      const dx = pos.x - o.group.position.x, dy = pos.y - o.group.position.y, dz = pos.z - o.group.position.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 36 && d2 > 0.0001) {
        nCount++;
        aliX += o.vel.x; aliZ += o.vel.z;
        cohX += o.group.position.x; cohZ += o.group.position.z;
        if (d2 < 3.2) { const inv = 1.1 / d2; sepX += dx * inv; sepY += dy * inv; sepZ += dz * inv; }
      }
    }
    if (nCount > 0) {
      _force.x += sepX * 0.5 + (aliX / nCount - f.vel.x) * 0.10 * f.social + (cohX / nCount - pos.x) * 0.020 * f.social;
      _force.y += sepY * 0.5;
      _force.z += sepZ * 0.5 + (aliZ / nCount - f.vel.z) * 0.10 * f.social + (cohZ / nCount - pos.z) * 0.020 * f.social;
    }

    /* preferred depth band above the seabed + hard floor/ceiling */
    const floorY = getFloorY(pos.x, pos.z);
    _force.y += (floorY + f.depthOff - pos.y) * 0.10;
    if (pos.y < floorY + 0.8) _force.y += (floorY + 0.8 - pos.y) * 2.2;
    if (pos.y > 16.5) _force.y -= (pos.y - 16.5) * 1.6;

    /* stay inside the reef bowl */
    const distC = Math.hypot(pos.x, pos.z);
    if (distC > 30) {
      const inward = (distC - 30) * 0.16;
      _force.x -= (pos.x / distC) * inward;
      _force.z -= (pos.z / distC) * inward;
    }
    _force.x += 0.04 * cf;

    /* food attraction */
    let speedMul = 1;
    if (ctx.feedActive && ctx.feedPoint) {
      _feed.copy(ctx.feedPoint).sub(pos);
      const d = _feed.length();
      if (d > 0.5) _force.addScaledVector(_feed.normalize(), clamp(2.4 - d * 0.04, 0.4, 2.4));
      speedMul = 1.35;
    }
    /* flee the shark */
    if (ctx.sharkPos) {
      const d = pos.distanceTo(ctx.sharkPos);
      if (d < 15) {
        _des.copy(pos).sub(ctx.sharkPos).normalize();
        _force.addScaledVector(_des, (15 - d) * 0.55);
        speedMul = Math.max(speedMul, 1.7);
      }
    }

    /* steering: rate-limited turn toward desired heading, smoothed speed */
    const speedTarget = sp.speed * f.speedVar * speedMul * (1 + f.burst * 0.8);
    if (_force.lengthSq() > 1e-6) {
      _des.copy(_force).normalize();
      _dir.copy(f.vel);
      if (_dir.lengthSq() < 0.01) _dir.set(0, 0, 1);
      _dir.normalize().lerp(_des, 1 - Math.exp(-dt * sp.turn * (1 + f.burst * 0.5))).normalize();
    } else {
      _dir.copy(f.dir);
    }
    f.curSpeed += (speedTarget - f.curSpeed) * (1 - Math.exp(-dt * 1.6));
    f.vel.copy(_dir).multiplyScalar(f.curSpeed);

    /* banking into turns */
    const crossY = f.dir.z * _dir.x - f.dir.x * _dir.z;
    const rollTarget = clamp(-crossY / Math.max(dt, 0.001) * 0.16, -0.55, 0.55);
    f.roll += (rollTarget - f.roll) * (1 - Math.exp(-dt * 4));
    f.dir.copy(_dir);

    pos.addScaledVector(f.vel, dt);
    const fy = getFloorY(pos.x, pos.z) + 0.55;
    if (pos.y < fy) pos.y = fy;
    if (pos.y > 17.8) pos.y = 17.8;
    const dc = Math.hypot(pos.x, pos.z);
    if (dc > 42) { pos.x *= 42 / dc; pos.z *= 42 / dc; }

    if (f.curSpeed > 0.05) {
      _dummy.position.copy(pos);
      _dummy.lookAt(_toT.copy(pos).add(f.vel));
      f.group.quaternion.slerp(_dummy.quaternion, 1 - Math.exp(-dt * 6));
    }

    /* ---- swimming deformation (traveling wave along the spine) ---- */
    const speed = f.vel.length();
    const speedNorm = clamp(speed / 3.2, 0, 1);
    const freq = clamp(0.85 + speed * 0.8, 1.1, 3.4) * f.freqVar * (1 + f.burst * 0.3);
    f.phase += dt * freq * Math.PI * 2;
    const ampF = clamp(0.55 + speed * 0.22, 0.6, 1.25) * (1 + Math.abs(f.roll) * 0.4);
    const amp = 0.20 * f.ampVar * ampF;
    const waveK = 5.0;
    const posAttr = f.body.geometry.attributes.position;
    const arr = posAttr.array, base = f.base;
    for (let i = 0; i < posAttr.count; i++) {
      const bz = base[i * 3 + 2];
      const s = clamp((FISH_FRONT - bz) / FISH_L, 0, 1);
      const env = Math.pow(s, 2.0);
      arr[i * 3] = base[i * 3] + Math.sin(f.phase - s * waveK) * amp * env;
      arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(f.phase - s * waveK - 0.5) * amp * 0.10 * env;
      arr[i * 3 + 2] = bz;
    }
    posAttr.needsUpdate = true;
    if (((ctx.frame + fi) & 1) === 0) f.body.geometry.computeVertexNormals();

    /* tail follows the wave at the peduncle, with phase lag */
    f.tailPivot.position.x = Math.sin(f.phase - waveK) * amp;
    f.tailPivot.rotation.y = Math.sin(f.phase - waveK - 0.35) * 0.5 * ampF;

    /* whole-body counter-yaw, bob and bank */
    f.orient.rotation.y = Math.sin(f.phase - 1.2) * 0.05;
    f.orient.rotation.z = f.roll;
    f.orient.position.y = Math.sin(f.phase - 0.8) * 0.02;

    /* pectoral fins: rowing at low speed, swept back when fast */
    f.rowPhase += dt * clamp(7 - speed * 1.4, 2.5, 7);
    const flap = Math.sin(f.rowPhase) * 0.5 * (1 - speedNorm * 0.65);
    const sweep = 0.18 + speedNorm * 0.85;
    f.pectR.rotation.set(0, sweep, flap);
    f.pectL.rotation.set(0, -sweep, -flap);
  }
}

/* ---------------- sea turtle ---------------- */
function paddleGeometry(len = 1.05, chord = 0.5) {
  const s = new THREE.Shape();
  s.moveTo(0, chord * 0.36);
  s.quadraticCurveTo(len * 0.55, chord * 0.52, len * 0.92, chord * 0.14);
  s.quadraticCurveTo(len * 1.02, 0, len * 0.9, -chord * 0.16);
  s.quadraticCurveTo(len * 0.5, -chord * 0.5, 0, -chord * 0.4);
  s.closePath();
  const geo = normalizeUVs(new THREE.ShapeGeometry(s, 12));
  /* gentle cupping across the paddle */
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, 0.07 * Math.sin((x / len) * Math.PI) + 0.05 * Math.cos((y / chord) * Math.PI));
  }
  geo.rotateX(-Math.PI / 2); /* lie in XZ plane, tip toward +x, chord along z */
  geo.computeVertexNormals();
  return geo;
}

export function buildTurtle() {
  const group = new THREE.Group();
  const shellMat = regEnv(new THREE.MeshStandardMaterial({ map: TEX.shell.map, bumpMap: TEX.shell.bump, bumpScale: 0.5, roughness: 0.55, envMapIntensity: 0.4 }));
  const skinMat = regEnv(new THREE.MeshStandardMaterial({ map: TEX.skin.map, bumpMap: TEX.skin.bump, bumpScale: 0.4, roughness: 0.65, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  const bellyMat = regEnv(new THREE.MeshStandardMaterial({ map: TEX.skin.map, color: 0xd8cba8, roughness: 0.8, envMapIntensity: 0.25 }));

  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), shellMat);
  shell.scale.set(1.05, 0.52, 1.35);
  shell.position.y = 0.14;
  shell.castShadow = true;
  group.add(shell);
  const rimGeo = new THREE.TorusGeometry(1, 0.10, 10, 32);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, shellMat);
  rim.scale.set(1.04, 0.6, 1.34);
  rim.position.y = 0.04;
  group.add(rim);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), bellyMat);
  belly.scale.set(0.92, 0.3, 1.2);
  belly.position.y = -0.08;
  group.add(belly);

  /* neck + tapered head */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.55, 12), skinMat);
  neck.rotation.x = Math.PI / 2.4;
  neck.position.set(0, 0.14, 1.28);
  group.add(neck);
  const headGeo = new THREE.SphereGeometry(0.34, 20, 16);
  {
    const p = headGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const zn = p.getZ(i) / 0.34;
      const f = 1 - 0.22 * Math.max(0, zn);
      p.setX(i, p.getX(i) * f);
      if (zn > 0) p.setY(i, p.getY(i) * (1 - 0.1 * zn));
    }
    headGeo.computeVertexNormals();
  }
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(0.9, 0.85, 1.2);
  head.position.set(0, 0.24, 1.62);
  head.castShadow = true;
  group.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), bellyMat);
  jaw.scale.set(0.8, 0.45, 1.1);
  jaw.position.set(0, 0.08, 1.72);
  group.add(jaw);

  /* eyes with iris, pupil and eyelid rim */
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x7a5a2c, roughness: 0.25, clearcoat: 1, envMapIntensity: 1.0 });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0f, roughness: 0.15, clearcoat: 1, envMapIntensity: 1.2 });
  for (const side of [1, -1]) {
    const eg = new THREE.Group();
    eg.position.set(side * 0.24, 0.34, 1.78);
    eg.rotation.y = side * 0.55;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), irisMat);
    eye.scale.set(1, 1, 0.6);
    eg.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), pupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.z = 0.045;
    eg.add(pupil);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.026, 8, 16), skinMat);
    eg.add(lid);
    group.add(eg);
  }

  /* flippers: big front paddles, smaller rear */
  const flippers = [];
  const addFlipper = (x, z, front) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.02, z);
    const g = paddleGeometry(front ? 1.1 : 0.78, front ? 0.52 : 0.42);
    if (x < 0) g.scale(-1, 1, 1);
    const m = new THREE.Mesh(g, skinMat);
    m.castShadow = true;
    pivot.add(m);
    pivot.userData = { side: Math.sign(x), front };
    group.add(pivot);
    flippers.push(pivot);
  };
  addFlipper(-0.92, 0.72, true); addFlipper(0.92, 0.72, true);
  addFlipper(-0.82, -0.88, false); addFlipper(0.82, -0.88, false);
  group.scale.setScalar(1.12);

  return { group, flippers, pathTime: rand(0, 40), strokePhase: 0, bubbleTimer: 1.5 };
}

const _tp = new THREE.Vector3(), _tp2 = new THREE.Vector3();
function turtlePath(pt, out) {
  out.set(
    Math.cos(pt * 0.055) * 17 + Math.sin(pt * 0.13) * 3.5,
    5.4 + Math.sin(pt * 0.21) * 2.0 + Math.sin(pt * 0.53) * 0.5,
    Math.sin(pt * 0.0495 + 1.3) * 13 + Math.cos(pt * 0.09) * 2,
  );
  return out;
}
export function updateTurtle(turtle, dt, t, ctx) {
  if (!turtle.group.visible) return;
  /* stroke-and-glide: surges during the downstroke, glides after */
  turtle.strokePhase += dt * Math.PI * 2 * 0.45;
  const surge = Math.pow(Math.max(0, Math.sin(turtle.strokePhase)), 1.5);
  turtle.pathTime += dt * (0.65 + surge * 0.75);
  const pt = turtle.pathTime;
  turtlePath(pt, _tp);
  const minY = ctx.getFloorY(_tp.x, _tp.z) + 2.0;
  if (_tp.y < minY) _tp.y = minY;
  turtle.group.position.lerp(_tp, 1 - Math.exp(-dt * 2.5));
  turtlePath(pt + 1.4, _tp2);
  _dummy.position.copy(turtle.group.position);
  _dummy.lookAt(_tp2);
  turtle.group.quaternion.slerp(_dummy.quaternion, 1 - Math.exp(-dt * 3));
  const stroke = Math.sin(turtle.strokePhase);
  turtle.group.rotateX(stroke * 0.05);
  turtle.group.rotateZ(Math.sin(pt * 0.4) * 0.07);
  for (const f of turtle.flippers) {
    const { side, front } = f.userData;
    if (front) {
      f.rotation.z = -side * stroke * 0.6;
      f.rotation.y = side * (0.15 + Math.max(0, -stroke) * 0.25);
    } else {
      f.rotation.z = side * stroke * 0.32;
      f.rotation.y = side * 0.3;
    }
  }
  turtle.bubbleTimer -= dt;
  if (turtle.bubbleTimer <= 0 && ctx.onBubble) {
    turtle.bubbleTimer = rand(1.4, 3);
    _tp.set(0, 0.3, 1.95).applyQuaternion(turtle.group.quaternion).add(turtle.group.position);
    ctx.onBubble(_tp, 4);
  }
}

/* ---------------- jellyfish ---------------- */
export function buildJellyfish(i) {
  const group = new THREE.Group();
  const palette = [
    { bell: '#cdc2d4', organ: '#b0705f', tent: '#cbb8c2' },
    { bell: '#b4c9d2', organ: '#c08a6a', tent: '#bccfd2' },
    { bell: '#d4b8be', organ: '#a86a72', tent: '#d0bcc0' },
    { bell: '#c4cfc0', organ: '#b08a5e', tent: '#c2cec0' },
  ];
  const pal = palette[i % palette.length];
  const bellMat = new THREE.MeshPhysicalMaterial({
    map: TEX.jelly, color: new THREE.Color(pal.bell),
    transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0,
    clearcoat: 0.6, clearcoatRoughness: 0.3,
    emissive: new THREE.Color(pal.bell), emissiveIntensity: 0.15,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.7,
  });
  const bellGeo = new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const bell = new THREE.Mesh(bellGeo, bellMat);
  bell.scale.y = 0.82;
  bell.renderOrder = 4;
  group.add(bell);

  /* inner organs visible through the translucent bell */
  const organMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.organ), roughness: 0.5, transparent: true, opacity: 0.85 });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const organ = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), organMat);
    organ.scale.set(1, 0.5, 0.75);
    organ.position.set(Math.cos(a) * 0.32, 0.34, Math.sin(a) * 0.32);
    organ.rotation.y = -a;
    group.add(organ);
  }
  const stomach = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), organMat);
  stomach.position.y = 0.2;
  group.add(stomach);

  /* long whip tentacles, vertex-bent by a travelling wave */
  const tentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.tent), roughness: 0.4, transparent: true, opacity: 0.8,
    emissive: new THREE.Color(pal.tent), emissiveIntensity: 0.12,
  });
  const tentacles = [];
  const nTent = 12;
  for (let k = 0; k < nTent; k++) {
    const a = (k / nTent) * Math.PI * 2;
    const len = rand(2.0, 3.2);
    const geo = new THREE.CylinderGeometry(0.02, 0.003, len, 5, 10);
    geo.translate(0, -len / 2, 0);
    const mesh = new THREE.Mesh(geo, tentMat);
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.6, -0.28, Math.sin(a) * 0.6);
    pivot.add(mesh);
    pivot.userData = { bx: Math.sin(a) * 0.22, bz: -Math.cos(a) * 0.22, phase: rand(0, 6.28) };
    pivot.rotation.set(pivot.userData.bx, 0, pivot.userData.bz);
    group.add(pivot);
    tentacles.push({ mesh, base: geo.attributes.position.array.slice(), len, phase: rand(0, 6.28) });
  }
  /* frilled oral arms */
  const armGeo = new THREE.ConeGeometry(0.15, 1.0, 8);
  armGeo.translate(0, -0.5, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const arm = new THREE.Mesh(armGeo, tentMat);
    arm.scale.set(1, 1, 0.5);
    arm.position.set(Math.cos(a) * 0.2, -0.3, Math.sin(a) * 0.2);
    arm.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    group.add(arm);
  }

  const baseAngle = rand(0, Math.PI * 2);
  const radius = rand(9, 25);
  group.position.set(Math.cos(baseAngle) * radius, rand(6, 12), Math.sin(baseAngle) * radius);
  return {
    group, bell, bellMat, tentacles, baseAngle, radius,
    baseY: group.position.y, phase: rand(0, 6.28),
    speed: rand(0.04, 0.09) * (i % 2 ? 1 : -1), pulsePhase: rand(0, 6.28),
  };
}

export function updateJellyfish(list, dt, t, currentFactor) {
  const cf = currentFactor();
  for (const j of list) {
    j.pulsePhase += dt * 1.7;
    const pulse = Math.sin(j.pulsePhase);
    const a = j.baseAngle + t * j.speed * 0.4;
    j.group.position.x = Math.cos(a) * j.radius + Math.sin(t * 0.3 + j.phase) * 1.4 + t * 0; // drift handled by circle
    j.group.position.z = Math.sin(a) * j.radius + Math.cos(t * 0.24 + j.phase) * 1.4;
    j.group.position.y = j.baseY + Math.sin(t * 0.5 + j.phase) * 1.1 + pulse * 0.22;
    const squeeze = 1 + pulse * 0.15;
    j.bell.scale.set(squeeze, 0.82 * (1 - pulse * 0.15), squeeze);
    j.group.rotation.z = Math.sin(t * 0.4 + j.phase) * 0.1;
    j.group.rotation.x = Math.cos(t * 0.33 + j.phase) * 0.07;
    j.group.rotation.y = t * 0.05 + j.phase;
    for (const tn of j.tentacles) {
      const posAttr = tn.mesh.geometry.attributes.position;
      const arr = posAttr.array, base = tn.base;
      for (let i = 0; i < posAttr.count; i++) {
        const yn = clamp(-base[i * 3 + 1] / tn.len, 0, 1);
        const env = Math.pow(yn, 1.5);
        arr[i * 3] = base[i * 3] + Math.sin(t * 1.4 + tn.phase - yn * 4.5) * 0.17 * env * cf;
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 1.1 + tn.phase - yn * 3.5) * 0.14 * env * cf;
      }
      posAttr.needsUpdate = true;
    }
  }
}

/* ---------------- shark ---------------- */
export function buildShark() {
  const group = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(0.85, 28, 20);
  {
    const p = bodyGeo.attributes.position;
    const topC = new THREE.Color(0x6e7f8d), botC = new THREE.Color(0xdfe5ea), c = new THREE.Color();
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const zn = z / 0.85;
      if (zn < 0) { const f = 1 + zn * 0.55; x *= f; y *= 1 + zn * 0.35; }
      else { const f = 1 - zn * 0.16; x *= f; y *= f; }
      p.setXYZ(i, x, y, z);
      const v = clamp(y / 0.85 * 0.5 + 0.5, 0, 1);
      const s = THREE.MathUtils.smoothstep(v, 0.38, 0.72);
      c.lerpColors(botC, topC, s);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bodyGeo.computeVertexNormals();
  }
  const bodyMat = regEnv(new THREE.MeshPhysicalMaterial({
    map: TEX.sharkSkin.map, bumpMap: TEX.sharkSkin.bump, bumpScale: 0.25,
    vertexColors: true, roughness: 0.38, metalness: 0.3,
    clearcoat: 0.5, clearcoatRoughness: 0.35, iridescence: 0.2, iridescenceIOR: 1.3,
    envMapIntensity: 0.9,
  }));
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(0.8, 0.85, 3.1);
  body.castShadow = true;
  group.add(body);

  const greyMat = regEnv(new THREE.MeshStandardMaterial({ color: 0x71808e, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.7 }));
  const finMatS = regEnv(new THREE.MeshPhysicalMaterial({
    map: TEX.fin, color: 0x7d8fa0, transparent: true, opacity: 0.96, alphaTest: 0.05,
    side: THREE.DoubleSide, depthWrite: false, roughness: 0.5, envMapIntensity: 0.5,
  }));

  /* heterocercal tail: long upper lobe */
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -2.45);
  const ped = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), greyMat);
  ped.scale.set(0.16, 0.22, 0.5);
  ped.position.z = -0.2;
  tailPivot.add(ped);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.quadraticCurveTo(0.7, 0.55, 1.55, 1.25);
  tailShape.quadraticCurveTo(0.95, 0.25, 0.95, 0.02);
  tailShape.quadraticCurveTo(0.9, -0.35, 1.25, -0.68);
  tailShape.quadraticCurveTo(0.5, -0.25, 0, 0);
  const tailGeo = normalizeUVs(new THREE.ShapeGeometry(tailShape, 10));
  tailGeo.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, finMatS);
  tail.scale.setScalar(1.2);
  tail.position.z = -0.25;
  tail.renderOrder = 3;
  tailPivot.add(tail);
  group.add(tailPivot);

  /* falcate dorsal fin */
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(-0.8, 0);
  dorsalShape.lineTo(0.75, 0);
  dorsalShape.quadraticCurveTo(0.4, 0.5, 0.02, 1.05);
  dorsalShape.quadraticCurveTo(-0.3, 0.45, -0.8, 0);
  const dorsalGeo = normalizeUVs(new THREE.ShapeGeometry(dorsalShape, 10));
  dorsalGeo.rotateY(Math.PI / 2);
  const dorsal = new THREE.Mesh(dorsalGeo, finMatS);
  dorsal.position.set(0, 0.55, 0.3);
  dorsal.renderOrder = 3;
  group.add(dorsal);

  /* long sickle pectoral fins */
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(0.9, 0.12, 1.75, -0.32);
  pecShape.quadraticCurveTo(1.0, -0.28, 0, -0.18);
  pecShape.closePath();
  const pecGeoR = normalizeUVs(new THREE.ShapeGeometry(pecShape, 10));
  pecGeoR.rotateX(-Math.PI / 2);
  const pecGeoL = pecGeoR.clone(); pecGeoL.scale(-1, 1, 1);
  const pecR = new THREE.Mesh(pecGeoR, finMatS);
  pecR.position.set(0.52, -0.28, 1.35); pecR.rotation.set(0, 0.45, -0.32); pecR.renderOrder = 3;
  group.add(pecR);
  const pecL = new THREE.Mesh(pecGeoL, finMatS);
  pecL.position.set(-0.52, -0.28, 1.35); pecL.rotation.set(0, -0.45, 0.32); pecL.renderOrder = 3;
  group.add(pecL);

  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc8d2d8, roughness: 0.5, envMapIntensity: 0.6 });
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), bellyMat);
  jaw.scale.set(0.52, 0.3, 0.9);
  jaw.position.set(0, -0.3, 2.1);
  group.add(jaw);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.028, 8, 20, Math.PI * 1.15),
    new THREE.MeshStandardMaterial({ color: 0x39434c, roughness: 0.6 }));
  mouth.rotation.set(Math.PI / 2, 0, Math.PI * 0.93);
  mouth.position.set(0, -0.42, 2.32);
  group.add(mouth);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.35 });
  const toothGeo = new THREE.ConeGeometry(0.028, 0.11, 6);
  for (let i = 0; i < 7; i++) {
    const a = -1.1 + (i / 6) * 2.2;
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(Math.sin(a) * 0.3, -0.47, 2.32 + Math.cos(a) * 0.2);
    tooth.rotation.x = Math.PI;
    group.add(tooth);
  }

  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0f12, roughness: 0.15, clearcoat: 1, envMapIntensity: 1.3 });
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), eyeMat);
    eye.scale.set(0.6, 1, 1);
    eye.position.set(side * 0.5, 0.05, 2.0);
    group.add(eye);
  }
  const gillMat = new THREE.MeshStandardMaterial({ color: 0x4e5e6b, roughness: 0.7 });
  [0.58, 0.555, 0.52, 0.475].forEach((r, i) => {
    const gill = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 6, 28), gillMat);
    gill.scale.set(0.97, 1.03, 1);
    gill.position.z = 1.45 - i * 0.3;
    group.add(gill);
  });

  group.visible = false;
  group.position.set(-70, 11, -20);
  return { group, body, tailPivot, base: bodyGeo.attributes.position.array.slice(), phase: 0, active: false, angle: 0, laps: 0 };
}

export function callShark(shark) {
  if (!shark) return;
  shark.active = true;
  shark.group.visible = true;
  shark.angle = shark.group.position.length() > 50 ? -0.55 : Math.atan2(shark.group.position.z, shark.group.position.x);
  shark.laps = 0;
}

const _shPos = new THREE.Vector3(), _shAhead = new THREE.Vector3();
function sharkPathPoint(a, t, out) {
  const rx = 34 + Math.sin(a * 2 + 1) * 3;
  const rz = 26 + Math.cos(a * 2) * 3;
  out.set(Math.cos(a) * rx, 10.2 + Math.sin(t * 0.5) * 2.2 + Math.sin(a * 3) * 1.1, Math.sin(a) * rz);
  return out;
}
/* returns true when the shark has finished its patrol and left */
export function updateShark(shark, dt, t) {
  if (!shark.active) return false;
  const prevLap = Math.floor(shark.angle / (Math.PI * 2));
  shark.angle += dt * 0.13;
  if (Math.floor(shark.angle / (Math.PI * 2)) > prevLap) {
    shark.laps++;
    if (shark.laps >= 2) {
      shark.active = false;
      shark.group.visible = false;
      return true;
    }
  }
  sharkPathPoint(shark.angle, t, _shPos);
  shark.group.position.lerp(_shPos, 1 - Math.exp(-dt * 1.7));
  sharkPathPoint(shark.angle + 0.07, t + 0.5, _shAhead);
  _dummy.position.copy(shark.group.position);
  _dummy.lookAt(_shAhead);
  shark.group.quaternion.slerp(_dummy.quaternion, 1 - Math.exp(-dt * 2.5));

  /* powerful rear-biased undulation */
  shark.phase += dt * Math.PI * 2 * 0.55;
  const posAttr = shark.body.geometry.attributes.position;
  const arr = posAttr.array, base = shark.base;
  for (let i = 0; i < posAttr.count; i++) {
    const bz = base[i * 3 + 2];
    const s = clamp((0.85 - bz) / 1.7, 0, 1);
    const env = Math.pow(THREE.MathUtils.smoothstep(s, 0.3, 1), 1.4);
    arr[i * 3] = base[i * 3] + Math.sin(shark.phase - s * 3.6) * 0.34 * env;
  }
  posAttr.needsUpdate = true;
  shark.body.geometry.computeVertexNormals();
  shark.tailPivot.position.x = Math.sin(shark.phase - 3.6) * 0.30;
  shark.tailPivot.rotation.y = Math.sin(shark.phase - 4.0) * 0.38;
  shark.group.rotateY(Math.sin(shark.phase - 3.4) * 0.04);
  return false;
}

/* module injection: shared field textures (set by main before building) */
export function setCreatureTextures(tex) { TEX = tex; }
