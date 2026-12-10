/* ============================================================
   UNDER SEA — realistic 3D underwater simulation (Three.js)
   Procedural textures · sculpted lifelike fish · shader god
   rays & caustics · textured reef · turtle, jellyfish, shark
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFieldTextures, makeGlowTexture } from './textures.js';
import {
  setCreatureTextures, pickSpecies, createFish, updateFishSchool,
  buildTurtle, updateTurtle, buildJellyfish, updateJellyfish,
  buildShark, callShark as igniteShark, updateShark, setCreatureEnvScale,
} from './creatures.js';

const settings = {
  mode: 'day', clarity: 70, sunlight: 80, current: 50, fishCount: 46,
  camMode: 'orbit', camHeight: 6, bubbles: true, rays: true, turtle: true, paused: false,
};
const currentFactor = () => 0.15 + (settings.current / 100) * 1.7;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
/* yield to the browser between build stages so the loader can paint
   (setTimeout is used instead of rAF: rAF may not fire in background/headless tabs) */
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

function getFloorY(x, z) {
  const d = Math.hypot(x, z);
  let y = Math.sin(x * 0.09) * Math.cos(z * 0.08) * 1.1
        + Math.sin(x * 0.22 + z * 0.16) * 0.35
        + Math.cos(z * 0.30 - x * 0.12) * 0.20;
  const rim = Math.max(0, (d - 38) / 30);
  y += rim * rim * 10;
  return y;
}

/* ---------------- renderer / scene / camera ---------------- */
const container = document.getElementById('scene-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

const TEX = createFieldTextures();
setCreatureTextures(TEX);
const glowTex = makeGlowTexture();

const scene = new THREE.Scene();
scene.background = TEX.background;
const hasBgIntensity = 'backgroundIntensity' in scene;
if (hasBgIntensity) scene.backgroundIntensity = 1;
scene.fog = new THREE.FogExp2(0x0e556e, 0.011);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(TEX.background).texture;

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 500);
const CAM_HOME = new THREE.Vector3(13, 6.5, 23);
camera.position.copy(CAM_HOME);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3;
controls.maxDistance = 60;
controls.maxPolarAngle = Math.PI * 0.52;

/* ---------------- lights ---------------- */
const hemi = new THREE.HemisphereLight(0xcfeef5, 0x44584a, 0.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d4, 2.1);
sun.position.set(-20, 34, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 4;
scene.add(sun); scene.add(sun.target);
const fill = new THREE.DirectionalLight(0x5d8a9a, 0.35); /* scattered-water bounce */
fill.position.set(22, 10, -20);
scene.add(fill);

/* ---------------- environment presets ---------------- */
const PRESETS = {
  day:    { fog: 0x0e556e, sunC: 0xfff1d4, sunI: 2.1, hemiI: 0.70, fillI: 0.30, sunPos: [-20, 34, 14], ray: 1.0, caustic: 0.16, surfTint: 0xffffff, surfOp: 0.30, bgI: 1.0, fogMul: 1.0, jellyGlow: 0.15, sparkle: 0.05, exposure: 1.0, temp: 25 },
  sunset: { fog: 0x175f63, sunC: 0xffb36b, sunI: 1.7, hemiI: 0.52, fillI: 0.20, sunPos: [-30, 15, -10], ray: 0.8, caustic: 0.10, surfTint: 0xffcf9e, surfOp: 0.26, bgI: 0.85, fogMul: 1.25, jellyGlow: 0.5, sparkle: 0.12, exposure: 0.98, temp: 24 },
  night:  { fog: 0x04121f, sunC: 0x7fb4ff, sunI: 0.35, hemiI: 0.18, fillI: 0.08, sunPos: [12, 32, -14], ray: 0.10, caustic: 0.02, surfTint: 0x2a4a68, surfOp: 0.12, bgI: 0.22, fogMul: 1.7, jellyGlow: 1.15, sparkle: 0.6, exposure: 0.95, temp: 9 },
};
const envTarget = {
  fog: new THREE.Color(), sunC: new THREE.Color(), surfTint: new THREE.Color(),
  sunI: 0, hemiI: 0, fillI: 0, sunPos: new THREE.Vector3(),
  ray: 1, caustic: 0, surfOp: 0.3, bgI: 1, fogMul: 1, jellyGlow: 0, sparkle: 0, exposure: 1, temp: 25,
};
function applyPreset(name) {
  const p = PRESETS[name];
  envTarget.fog.set(p.fog); envTarget.sunC.set(p.sunC); envTarget.surfTint.set(p.surfTint);
  envTarget.sunI = p.sunI; envTarget.hemiI = p.hemiI; envTarget.fillI = p.fillI;
  envTarget.sunPos.set(...p.sunPos);
  envTarget.ray = p.ray; envTarget.caustic = p.caustic; envTarget.surfOp = p.surfOp;
  envTarget.bgI = p.bgI; envTarget.fogMul = p.fogMul; envTarget.jellyGlow = p.jellyGlow;
  envTarget.sparkle = p.sparkle; envTarget.exposure = p.exposure; envTarget.temp = p.temp;
  settings.mode = name;
}

/* ---------------- shared state ---------------- */
const animated = { seaweed: [], anemones: [], jellyfish: [], fans: [], rays: [] };
let floorMesh, causticMat, surfaceMesh, surfaceBase, sunSprite;
let plankton, planktonData, sparkles;
let bubbleMesh, bubbleData = [], burstMesh, burstData = [], foodMesh, foodData = [];
let turtle = null, shark = null;
const fishes = [], rings = [], jellyMats = [];
let feedPoint = null, feedExpiry = 0;
let envScaleCur = 1; /* lerped env-map intensity scale for creature materials */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const UP_Y = new THREE.Vector3(0, 1, 0);

/* ---------------- geometry helpers ---------------- */
function jitterGeo(geo, seed, amp) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const s = 1 + amp * (0.55 * Math.sin(v.x * 5 + seed) * Math.cos(v.y * 4 - seed)
      + 0.35 * Math.sin(v.z * 7 + v.x * 3 + seed)
      + 0.2 * Math.sin((v.x + v.y) * 11 + seed * 2));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  geo.computeVertexNormals();
  return geo;
}
const rockMats = () => [0xf2ece2, 0xe6ded2, 0xdcd6ca, 0xeae4da].map((c) => new THREE.MeshStandardMaterial({
  map: TEX.rock.map, bumpMap: TEX.rock.bump, bumpScale: 0.5, color: c, roughness: 0.95, metalness: 0, envMapIntensity: 0.35,
}));

/* ---------------- world builders ---------------- */
function buildFloor() {
  const geo = new THREE.PlaneGeometry(150, 150, 90, 90);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(0xffffff), cB = new THREE.Color(0xcfc4ae), cG = new THREE.Color(0xaebfa4), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = getFloorY(x, z);
    pos.setY(i, y);
    const n = Math.sin(x * 0.35 + z * 0.5) * Math.cos(z * 0.28 - x * 0.2);
    tmp.copy(cA).lerp(cB, clamp((y + 1) / 7, 0, 1) * 0.5);
    if (n > 0.5) tmp.lerp(cG, (n - 0.5) * 0.9);
    const sp2 = 0.9 + Math.random() * 0.18;
    colors[i * 3] = tmp.r * sp2; colors[i * 3 + 1] = tmp.g * sp2; colors[i * 3 + 2] = tmp.b * sp2;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  floorMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: TEX.sand.map, bumpMap: TEX.sand.bump, bumpScale: 0.35, color: 0xd9d2c2,
    vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.12,
  }));
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  /* animated caustics sheet conforming to the seabed */
  const cGeo = new THREE.PlaneGeometry(150, 150, 80, 80);
  cGeo.rotateX(-Math.PI / 2);
  const cp = cGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setY(i, getFloorY(cp.getX(i), cp.getZ(i)) + 0.05);
  causticMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0.5 }, uColor: { value: new THREE.Color(0xfff1d4) } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStrength;
      uniform vec3 uColor;
      varying vec3 vW;
      float caustic(vec2 uv, float t) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p;
        float c = 1.0;
        float inten = 0.005;
        for (int n = 0; n < 4; n++) {
          float tt = t * (1.0 - (3.5 / float(n + 1)));
          i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
        }
        c /= 4.0;
        c = 1.17 - pow(c, 1.4);
        return pow(abs(c), 7.0);
      }
      void main() {
        float d = length(vW.xz);
        float fade = exp(-d * 0.016) * smoothstep(62.0, 28.0, d);
        float c1 = caustic(vW.xz * 0.22, uTime * 0.55);
        float c2 = caustic(vW.xz * 0.11 + 13.1, uTime * 0.38) * 0.55;
        float v = clamp((c1 + c2) * fade * uStrength * 0.55, 0.0, 1.2);
        gl_FragColor = vec4(uColor * v, 1.0);
      }`,
  });
  const caustics = new THREE.Mesh(cGeo, causticMat);
  caustics.renderOrder = 2;
  scene.add(caustics);
}

function buildSurfaceAndSun() {
  const geo = new THREE.PlaneGeometry(160, 160, 44, 44);
  geo.rotateX(Math.PI / 2);
  surfaceBase = geo.attributes.position.array.slice();
  surfaceMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: TEX.waterSurface, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
  }));
  surfaceMesh.position.y = 20;
  surfaceMesh.renderOrder = 1;
  scene.add(surfaceMesh);

  sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xfff3d0, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sunSprite.scale.set(52, 52, 1);
  sunSprite.position.set(-60, 105, 42);
  scene.add(sunSprite);
}

function buildRays() {
  const group = new THREE.Group();
  group.name = 'rays';
  for (let i = 0; i < 7; i++) {
    const len = rand(22, 29);
    const geo = new THREE.CylinderGeometry(rand(0.5, 1.0), rand(1.9, 3.2), len, 14, 1, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 }, uOpacity: { value: 0.15 }, uPhase: { value: rand(0, 6.28) },
        uColor: { value: new THREE.Color(0xfff2cf) },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalMatrix * normal;
          vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uOpacity, uPhase;
        uniform vec3 uColor;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          float fade = smoothstep(0.02, 0.38, vUv.y) * smoothstep(1.0, 0.48, vUv.y);
          float stripes = (0.55 + 0.45 * sin(vUv.x * 43.98 + uPhase + uTime * 0.6) * sin(vUv.x * 18.85 - uPhase - uTime * 0.35))
                        * (0.75 + 0.25 * sin(uTime * 0.45 + uPhase + vUv.y * 6.2831));
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float edge = smoothstep(0.0, 0.6, facing);
          float a = uOpacity * fade * stripes * edge;
          gl_FragColor = vec4(uColor, a);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const a = rand(0, Math.PI * 2), r = rand(3, 34);
    mesh.position.set(Math.cos(a) * r, 20 - len / 2 + 1.5, Math.sin(a) * r);
    mesh.renderOrder = 4;
    mesh.userData.base = rand(0.05, 0.12);
    group.add(mesh);
    animated.rays.push(mesh);
  }
  scene.add(group);
}

function buildRocks() {
  const mats = rockMats();
  for (let i = 0; i < 32; i++) {
    const a = rand(0, Math.PI * 2), r = rand(6, 50);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const geo = jitterGeo(new THREE.SphereGeometry(1, 18, 14), rand(0, 20), 0.26);
    const m = new THREE.Mesh(geo, pick(mats));
    const s = rand(0.7, 3.2);
    m.scale.set(s * rand(0.85, 1.4), s * rand(0.5, 0.85), s * rand(0.85, 1.4));
    m.position.set(x, getFloorY(x, z) + s * 0.12, z);
    m.rotation.set(rand(-0.2, 0.2), rand(0, 6.28), rand(-0.2, 0.2));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  /* natural rock arch — swim-through landmark */
  {
    const geo = jitterGeo(new THREE.TorusGeometry(3.2, 1.05, 12, 26, Math.PI), 4.2, 0.16);
    const arch = new THREE.Mesh(geo, mats[0]);
    const ax = -11, az = -14;
    arch.position.set(ax, getFloorY(ax, az) - 0.25, az);
    arch.rotation.y = 0.65;
    arch.castShadow = arch.receiveShadow = true;
    scene.add(arch);
  }
  /* distant fog-shrouded reef silhouettes */
  const farMat = new THREE.MeshStandardMaterial({ color: 0x9db4b8, map: TEX.rock.map, bumpMap: TEX.rock.bump, bumpScale: 0.4, roughness: 1, envMapIntensity: 0.2 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rand(-0.15, 0.15);
    const r = rand(58, 70), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const m = new THREE.Mesh(jitterGeo(new THREE.SphereGeometry(1, 16, 12), rand(0, 20), 0.38), farMat);
    const s = rand(4, 8);
    m.scale.set(s, s * rand(0.35, 0.55), s);
    m.position.set(x, getFloorY(x, z) + s * 0.02, z);
    m.rotation.y = rand(0, 3);
    scene.add(m);
  }
}

/* ---------------- corals ---------------- */
function stdMat(opts) { return new THREE.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.3 }, opts)); }

function branchCoral(colorHex) {
  const branchGeos = [], tipGeos = [];
  const up = new THREE.Vector3(0, 1, 0);
  function branch(pos, dir, len, rad, depth) {
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    const geo = new THREE.CylinderGeometry(rad * 0.6, rad, len, 7);
    geo.translate(0, len / 2, 0);
    geo.applyMatrix4(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)));
    branchGeos.push(geo);
    const end = pos.clone().addScaledVector(dir.clone().normalize(), len);
    const tip = new THREE.SphereGeometry(rad * 0.72, 8, 7);
    tip.translate(end.x, end.y, end.z);
    tipGeos.push(tip);
    if (depth <= 0) return;
    const kids = depth > 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const d = dir.clone();
      d.x += rand(-0.65, 0.65); d.z += rand(-0.65, 0.65); d.y += rand(0.1, 0.55);
      branch(end, d.normalize(), len * rand(0.6, 0.78), rad * 0.66, depth - 1);
    }
  }
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(rand(-0.15, 0.15), 1, rand(-0.15, 0.15)), rand(0.9, 1.3), 0.13, 3);
  const grp = new THREE.Group();
  const mat = stdMat({ color: colorHex, roughness: 0.88, bumpMap: TEX.coralBump, bumpScale: 0.35 });
  const tipColor = new THREE.Color(colorHex).lerp(new THREE.Color(0xffffff), 0.4);
  const tipMat = stdMat({ color: tipColor, roughness: 0.75, bumpMap: TEX.coralBump, bumpScale: 0.25 });
  const bMesh = new THREE.Mesh(mergeGeometries(branchGeos, false), mat);
  const tMesh = new THREE.Mesh(mergeGeometries(tipGeos, false), tipMat);
  bMesh.castShadow = tMesh.castShadow = true;
  grp.add(bMesh, tMesh);
  return grp;
}

function fingerCoral(colorHex) {
  const geos = [];
  for (let i = 0; i < 18; i++) {
    const len = rand(0.3, 0.65);
    const g = new THREE.CapsuleGeometry(rand(0.045, 0.075), len, 3, 8);
    g.translate(0, len / 2, 0);
    const e = new THREE.Euler(rand(-0.45, 0.45), rand(0, 6.28), rand(-0.45, 0.45));
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(rand(-0.5, 0.5), 0, rand(-0.5, 0.5)),
      new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1)));
    geos.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(geos, false),
    stdMat({ color: colorHex, roughness: 0.85, bumpMap: TEX.coralBump, bumpScale: 0.6 }));
  m.castShadow = true;
  return m;
}

function brainCoral(colorHex, r) {
  const geo = jitterGeo(new THREE.SphereGeometry(r, 26, 18), rand(0, 9), 0.05);
  geo.rotateX(Math.PI / 2 + rand(-0.4, 0.4)); /* pole to the side: avoids ring-pinch on top */
  geo.scale(1, 0.75, 1);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, stdMat({
    map: TEX.brain.map, bumpMap: TEX.brain.bump, bumpScale: 0.7,
    color: colorHex, roughness: 0.9, envMapIntensity: 0.25,
  }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

function tubeSponge(colorHex) {
  const bodyGeos = [], discGeos = [];
  const n = 3 + Math.floor(rand(0, 3));
  for (let i = 0; i < n; i++) {
    const h = rand(0.7, 1.6), rTop = rand(0.14, 0.24), rBot = rand(0.08, 0.14);
    const e = new THREE.Euler(rand(-0.14, 0.14), 0, rand(-0.14, 0.14));
    const q = new THREE.Quaternion().setFromEuler(e);
    const p = new THREE.Vector3(rand(-0.3, 0.3), 0, rand(-0.3, 0.3));
    const M = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
    const g = new THREE.CylinderGeometry(rTop, rBot, h, 12, 1, true);
    g.translate(0, h / 2, 0); g.applyMatrix4(M);
    bodyGeos.push(g);
    const d = new THREE.CircleGeometry(rTop * 0.92, 12);
    d.rotateX(-Math.PI / 2); d.translate(0, h - 0.3, 0); d.applyMatrix4(M);
    discGeos.push(d);
  }
  const grp = new THREE.Group();
  const body = new THREE.Mesh(mergeGeometries(bodyGeos, false), stdMat({
    map: TEX.sponge.map, bumpMap: TEX.sponge.bump, bumpScale: 0.35,
    color: colorHex, roughness: 0.85, side: THREE.DoubleSide,
  }));
  body.castShadow = true;
  const discs = new THREE.Mesh(mergeGeometries(discGeos, false),
    new THREE.MeshStandardMaterial({ color: 0x23282a, roughness: 1 }));
  grp.add(body, discs);
  return grp;
}

function anemone(colorHex) {
  const grp = new THREE.Group();
  const col = new THREE.Color(colorHex);
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10),
    stdMat({ color: col.clone().multiplyScalar(0.75), roughness: 0.6, bumpMap: TEX.coralBump, bumpScale: 0.3 }));
  base.scale.y = 0.55; base.position.y = 0.12;
  grp.add(base);
  const geos = [];
  for (let i = 0; i < 20; i++) {
    const len = rand(0.4, 0.65);
    const a = rand(0, Math.PI * 2), r = rand(0.04, 0.34);
    const pos = new THREE.Vector3(Math.cos(a) * r, 0.3, Math.sin(a) * r);
    const e = new THREE.Euler(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
    const q = new THREE.Quaternion().setFromEuler(e);
    const g = new THREE.CylinderGeometry(0.012, 0.04, len, 6);
    g.translate(0, len / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, rand(0.8, 1.2), 1)));
    geos.push(g);
    const tipPos = new THREE.Vector3(0, len * 1.05, 0).applyQuaternion(q).add(pos);
    const tip = new THREE.SphereGeometry(0.032, 7, 6);
    tip.translate(tipPos.x, tipPos.y, tipPos.z);
    geos.push(tip);
  }
  const tent = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshPhysicalMaterial({
    color: col, roughness: 0.35, clearcoat: 0.4, emissive: col, emissiveIntensity: 0.18, envMapIntensity: 0.5,
  }));
  grp.add(tent);
  animated.anemones.push({ group: grp, tent, phase: rand(0, 6.28) });
  return grp;
}

function fanCoral(colorHex) {
  const geo = new THREE.CircleGeometry(1.5, 24, 0, Math.PI);
  const m = new THREE.Mesh(geo, stdMat({
    map: TEX.fan, color: colorHex, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.7,
  }));
  m.scale.set(1, 1.25, 1);
  m.position.y = 0.12;
  const pivot = new THREE.Group();
  pivot.add(m);
  pivot.userData.phase = rand(0, 6.28);
  animated.fans.push(pivot);
  return pivot;
}

function buildCorals() {
  const place = (obj, x, z, sink = 0.05) => {
    obj.position.set(x, getFloorY(x, z) - sink, z);
    obj.rotation.y = rand(0, Math.PI * 2);
    scene.add(obj);
  };
  const ringSpot = (rMin, rMax) => {
    const a = rand(0, Math.PI * 2), r = rand(rMin, rMax);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const branchCols = [0xa95a44, 0xb98a4e, 0x8a6a72, 0xa96a72, 0xb3a284];
  for (let i = 0; i < 8; i++) { const [x, z] = ringSpot(8, 30); place(branchCoral(pick(branchCols)), x, z); }
  for (let i = 0; i < 7; i++) { const [x, z] = ringSpot(6, 32); place(fingerCoral(pick([0xb3a284, 0xa98a66, 0x9c8a72])), x, z); }
  for (let i = 0; i < 8; i++) { const [x, z] = ringSpot(5, 34); place(brainCoral(pick([0xd8c8a8, 0xcbb59a, 0xb9c4a8, 0xd0bfa8]), rand(0.5, 1.15)), x, z, 0.05); }
  for (let i = 0; i < 7; i++) { const [x, z] = ringSpot(6, 32); place(tubeSponge(pick([0xc2a24d, 0x8a7a96, 0x7d8b74, 0xa87a72])), x, z); }
  for (let i = 0; i < 5; i++) { const [x, z] = ringSpot(5, 28); place(anemone(pick([0xb98a94, 0x8fae9c, 0xb39a6d, 0x9a7a8c])), x, z, 0.02); }
  for (let i = 0; i < 5; i++) { const [x, z] = ringSpot(12, 34); place(fanCoral(pick([0x9a5548, 0x8a5a66])), x, z, 0); }
}

/* ---------------- plants ---------------- */
function buildSeaweed() {
  const leafMat = new THREE.MeshStandardMaterial({
    map: TEX.leaf, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.4,
  });
  const stipeMat = stdMat({ color: 0x6b6a45, roughness: 0.7 });
  const floatMat = stdMat({ color: 0x8a6d3b, roughness: 0.35 });
  floatMat.envMapIntensity = 0.6;
  for (let c = 0; c < 30; c++) {
    const tall = c >= 20;
    const a = rand(0, Math.PI * 2), r = tall ? rand(38, 52) : rand(4, 40);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const blades = tall ? 6 : 4;
    if (tall) {
      const hgt = rand(4.5, 7);
      const stipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, hgt * 0.75, 7), stipeMat);
      stipe.position.set(cx, getFloorY(cx, cz) + hgt * 0.37, cz);
      stipe.rotation.z = rand(-0.08, 0.08);
      scene.add(stipe);
      for (let k = 0; k < 3; k++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(rand(0.1, 0.16), 10, 8), floatMat);
        fl.position.set(cx + rand(-0.2, 0.2), getFloorY(cx, cz) + hgt * rand(0.3, 0.65), cz + rand(-0.2, 0.2));
        scene.add(fl);
      }
    }
    for (let b = 0; b < blades; b++) {
      const h = tall ? rand(4.5, 8) : rand(1.6, 3.6);
      const w = rand(0.3, 0.5);
      const geo = new THREE.PlaneGeometry(w, h, 3, 10);
      geo.translate(0, h / 2, 0);
      const p = geo.attributes.position;
      const foldPhase = rand(0, 6.28);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), yn = y / h;
        p.setX(i, p.getX(i) * (1 - 0.5 * Math.pow(yn, 1.5)));
        p.setZ(i, p.getZ(i) + Math.sin(yn * 9 + foldPhase) * 0.05 * yn + Math.sin((p.getX(i) / w + 0.5) * Math.PI) * 0.035 * yn);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, leafMat);
      const x = cx + rand(-0.7, 0.7), z = cz + rand(-0.7, 0.7);
      mesh.position.set(x, getFloorY(x, z) - 0.05, z);
      mesh.rotation.y = rand(0, Math.PI);
      scene.add(mesh);
      animated.seaweed.push({ mesh, base: geo.attributes.position.array.slice(), h, phase: rand(0, 6.28), speed: rand(0.8, 1.3) });
    }
  }

  /* seagrass meadow — one instanced draw call, pre-bent blades */
  {
    const geo = new THREE.PlaneGeometry(0.1, 1, 1, 6);
    geo.translate(0, 0.5, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) * (1 - 0.7 * y));
      p.setZ(i, p.getZ(i) + y * y * 0.38);
    }
    geo.computeVertexNormals();
    const COUNT = 650;
    const grass = new THREE.InstancedMesh(geo, leafMat, COUNT);
    const d = new THREE.Object3D();
    const patches = [];
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2), r = rand(5, 42);
      patches.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let i = 0; i < COUNT; i++) {
      const [px, pz] = pick(patches);
      const a = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * 2.4;
      const x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr;
      d.position.set(x, getFloorY(x, z) - 0.03, z);
      d.rotation.set(rand(-0.15, 0.15), rand(0, 6.28), rand(-0.15, 0.15));
      d.scale.set(1, rand(0.6, 1.9), 1);
      d.updateMatrix();
      grass.setMatrixAt(i, d.matrix);
    }
    scene.add(grass);
  }
}

/* ---------------- props ---------------- */
function starfish(colorHex) {
  const grp = new THREE.Group();
  const mat = stdMat({ color: colorHex, roughness: 0.85, bumpMap: TEX.coralBump, bumpScale: 0.3 });
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat);
  center.scale.y = 0.45;
  grp.add(center);
  const armGeo = new THREE.SphereGeometry(0.16, 9, 7);
  const bumpGeo = new THREE.SphereGeometry(0.06, 6, 5);
  const bumpMat = stdMat({ color: 0xe2d3b8, roughness: 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(armGeo, mat);
    arm.scale.set(1, 0.45, 2.1);
    arm.position.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
    arm.rotation.y = a;
    grp.add(arm);
    for (let k = 1; k <= 3; k++) {
      const bump = new THREE.Mesh(bumpGeo, bumpMat);
      bump.position.set(Math.sin(a) * 0.16 * k, 0.09, Math.cos(a) * 0.16 * k);
      bump.scale.setScalar(0.7);
      grp.add(bump);
    }
  }
  return grp;
}

function treasureChest() {
  const grp = new THREE.Group();
  const woodMat = stdMat({ map: TEX.wood.map, bumpMap: TEX.wood.bump, bumpScale: 0.4, roughness: 0.9, envMapIntensity: 0.2 });
  const rustMat = stdMat({ map: TEX.rust.map, bumpMap: TEX.rust.bump, bumpScale: 0.4, roughness: 0.85, metalness: 0.5, envMapIntensity: 0.35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 1.05), woodMat);
  base.position.y = 0.38; base.castShadow = true;
  grp.add(base);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.72, -0.52);
  const lidGeo = new THREE.CylinderGeometry(0.53, 0.53, 1.7, 14);
  lidGeo.rotateZ(Math.PI / 2);
  const lid = new THREE.Mesh(lidGeo, woodMat);
  lid.position.set(0, 0, 0.52);
  lid.castShadow = true;
  lidPivot.add(lid);
  lidPivot.rotation.x = -0.85;
  grp.add(lidPivot);
  for (const x of [-0.62, 0, 0.62]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 1.1), rustMat);
    strap.position.set(x, 0.38, 0);
    grp.add(strap);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.12),
    stdMat({ color: 0xa8823c, metalness: 0.85, roughness: 0.5, envMapIntensity: 0.8 }));
  lock.position.set(0, 0.6, 0.56);
  grp.add(lock);
  const coinGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10);
  const coinMat = stdMat({ color: 0xc9a24d, metalness: 0.85, roughness: 0.5, envMapIntensity: 0.9 });
  for (let i = 0; i < 24; i++) {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set(rand(-0.65, 0.65), 0.72 + rand(0, 0.1), rand(-0.35, 0.35));
    coin.rotation.set(rand(-0.5, 0.5), rand(0, 3), rand(-0.5, 0.5));
    grp.add(coin);
  }
  return grp;
}

function anchorProp() {
  const grp = new THREE.Group();
  const rustMat = stdMat({ map: TEX.rust.map, bumpMap: TEX.rust.bump, bumpScale: 0.4, roughness: 0.9, metalness: 0.45, envMapIntensity: 0.3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), rustMat);
  shaft.position.y = 1.3; grp.add(shaft);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), rustMat);
  ring.position.y = 2.75; grp.add(ring);
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), rustMat);
  cross.rotation.z = Math.PI / 2; cross.position.y = 2.25; grp.add(cross);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.25, 8), rustMat);
    arm.position.set(s * 0.5, 0.45, 0); arm.rotation.z = s * 1.0; grp.add(arm);
    const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 6), rustMat);
    fluke.scale.set(1, 1, 0.35);
    fluke.position.set(s * 0.95, 0.85, 0); fluke.rotation.z = s * -0.5; grp.add(fluke);
  }
  grp.traverse((o) => { o.castShadow = true; });
  return grp;
}

function buildProps() {
  for (let i = 0; i < 7; i++) {
    const a = rand(0, Math.PI * 2), r = rand(4, 30);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = starfish(pick([0xb06a4a, 0xa85a62, 0x9a6248]));
    s.position.set(x, getFloorY(x, z) + 0.08, z);
    s.rotation.y = rand(0, 6.28);
    s.scale.setScalar(rand(0.8, 1.5));
    scene.add(s);
  }
  const shellMat = stdMat({ map: TEX.sponge.map, bumpMap: TEX.sponge.bump, bumpScale: 0.2, roughness: 0.45, envMapIntensity: 0.5 });
  for (let i = 0; i < 10; i++) {
    const a = rand(0, Math.PI * 2), r = rand(3, 28);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sh = new THREE.Mesh(new THREE.SphereGeometry(rand(0.22, 0.4), 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), shellMat.clone());
    sh.material.color = new THREE.Color(pick([0xe3d5c2, 0xd9b8ac, 0xe8dfca]));
    sh.scale.set(1, 0.55, 1.2);
    sh.position.set(x, getFloorY(x, z) + 0.03, z);
    sh.rotation.y = rand(0, 6.28);
    scene.add(sh);
  }
  const chest = treasureChest();
  chest.position.set(9, getFloorY(9, -8) - 0.22, -8);
  chest.rotation.set(0.08, 0.7, 0.06);
  scene.add(chest);
  const anch = anchorProp();
  anch.position.set(-13, getFloorY(-13, 7) + 0.1, 7);
  anch.rotation.set(0.35, 0.6, 1.15);
  scene.add(anch);
}

/* ---------------- particles & bubbles ---------------- */
function buildParticles() {
  {
    const N = 850;
    const positions = new Float32Array(N * 3), colors = new Float32Array(N * 3);
    planktonData = [];
    const c1 = new THREE.Color(0xd6eef2), c2 = new THREE.Color(0x7fb6c4), cc = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const x = rand(-55, 55), z = rand(-55, 55), y = rand(-2, 19);
      planktonData.push({ x, y, z, fall: rand(0.08, 0.32), phase: rand(0, 6.28) });
      positions.set([x, y, z], i * 3);
      cc.lerpColors(c1, c2, Math.random());
      colors.set([cc.r, cc.g, cc.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    plankton = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.13, map: glowTex, transparent: true, opacity: 0.45,
      vertexColors: true, depthWrite: false, sizeAttenuation: true,
    }));
    plankton.renderOrder = 5;
    scene.add(plankton);
  }
  {
    const N = 420;
    const positions = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 44;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      positions.set([x, getFloorY(x, z) + 0.18, z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sparkles = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xa5f3fc, size: 0.5, map: glowTex, transparent: true, opacity: 0.05,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    sparkles.renderOrder = 3;
    scene.add(sparkles);
  }
}

function spawnBubbleData(randomY) {
  return {
    x: rand(-48, 48), z: rand(-48, 48),
    y: randomY ? rand(-1, 18) : 0,
    speed: rand(0.9, 2.4), scale: rand(0.5, 1.9), phase: rand(0, 6.28),
  };
}
function buildBubbles() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xe8fbff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0,
    clearcoat: 1, iridescence: 0.65, iridescenceIOR: 1.3, envMapIntensity: 2.2, depthWrite: false,
  });
  const geo = new THREE.SphereGeometry(0.09, 12, 10);
  bubbleMesh = new THREE.InstancedMesh(geo, mat, 200);
  bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bubbleMesh.frustumCulled = false;
  bubbleMesh.renderOrder = 6;
  for (let i = 0; i < 200; i++) bubbleData.push(spawnBubbleData(true));
  scene.add(bubbleMesh);

  burstMesh = new THREE.InstancedMesh(geo, mat.clone(), 140);
  burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  burstMesh.frustumCulled = false;
  burstMesh.renderOrder = 6;
  for (let i = 0; i < 140; i++) burstData.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, maxLife: 1, scale: 1 });
  scene.add(burstMesh);

  foodMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 7, 6),
    stdMat({ color: 0x9a7a4a, roughness: 0.9 }), 70);
  foodMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  foodMesh.frustumCulled = false;
  for (let i = 0; i < 70; i++) foodData.push({ alive: false, pos: new THREE.Vector3(), phase: rand(0, 6), rot: rand(0, 6) });
  scene.add(foodMesh);

  const ringGeo = new THREE.RingGeometry(0.82, 1, 40);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xa5f3fc, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.visible = false;
    scene.add(m);
    rings.push({ mesh: m, t: 1e9 });
  }
}

let burstIdx = 0;
const _spawnOrigin = new THREE.Vector3(), _spawnOff = new THREE.Vector3();
function spawnBurst(origin, count = 22, spread = 1) {
  if (!burstData.length) return;
  _spawnOrigin.copy(origin);
  for (let i = 0; i < count; i++) {
    const b = burstData[burstIdx % burstData.length]; burstIdx++;
    b.alive = true;
    b.pos.copy(_spawnOrigin).add(_spawnOff.set(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)));
    b.vel.set(rand(-0.7, 0.7) * spread, rand(1.2, 2.6), rand(-0.7, 0.7) * spread);
    b.maxLife = rand(1.2, 2.6); b.life = b.maxLife;
    b.scale = rand(0.5, 1.5);
  }
}
function spawnFood(point) {
  feedPoint = point.clone();
  feedExpiry = simTime + 8;
  let placed = 0;
  for (const f of foodData) {
    if (placed >= 55) break;
    f.alive = true; placed++;
    f.pos.copy(point).add(_v3.set(rand(-1.6, 1.6), rand(0, 1.4), rand(-1.6, 1.6)));
  }
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function updateParticles(dt, t) {
  const cf = currentFactor();
  if (bubbleMesh) {
    bubbleMesh.visible = settings.bubbles;
    if (settings.bubbles) {
      for (let i = 0; i < bubbleData.length; i++) {
        const b = bubbleData[i];
        b.y += b.speed * dt * (0.7 + cf * 0.3);
        if (b.y > 19.4) { Object.assign(b, spawnBubbleData(false)); b.y = getFloorY(b.x, b.z) + rand(0.2, 1); }
        const wob = Math.sin(t * 2.2 + b.phase) * 0.25;
        _v1.set(b.x + wob, b.y, b.z + Math.cos(t * 1.7 + b.phase) * 0.18);
        const sc = b.scale * (1 + Math.sin(t * 3 + b.phase) * 0.08);
        _m4.compose(_v1, _q.identity(), _s.set(sc, sc * 1.15, sc));
        bubbleMesh.setMatrixAt(i, _m4);
      }
      bubbleMesh.instanceMatrix.needsUpdate = true;
    }
  }
  if (burstMesh) {
    for (let i = 0; i < burstData.length; i++) {
      const b = burstData[i];
      if (b.alive) {
        b.life -= dt;
        if (b.life <= 0 || b.pos.y > 19.5) b.alive = false;
        else {
          b.vel.y += dt * 1.6;
          b.vel.x *= (1 - dt * 0.6); b.vel.z *= (1 - dt * 0.6);
          b.pos.addScaledVector(b.vel, dt);
          b.pos.x += Math.sin(t * 6 + i) * dt * 0.5;
        }
      }
      const sc = b.alive ? b.scale * (1.6 - (b.life / b.maxLife) * 0.6) : 0;
      _m4.compose(b.pos, _q.identity(), _s.set(sc, sc * 1.2, sc));
      burstMesh.setMatrixAt(i, _m4);
    }
    burstMesh.instanceMatrix.needsUpdate = true;
  }
  if (foodMesh) {
    for (let i = 0; i < foodData.length; i++) {
      const f = foodData[i];
      let sc = 0;
      if (f.alive) {
        f.pos.y -= dt * 0.45;
        f.pos.x += Math.sin(t * 2 + f.phase) * dt * 0.5 + dt * 0.12 * cf;
        f.pos.z += Math.cos(t * 1.7 + f.phase) * dt * 0.5;
        const fy = getFloorY(f.pos.x, f.pos.z) + 0.12;
        if (f.pos.y <= fy) f.pos.y = fy;
        if (t > feedExpiry + 4) f.alive = false;
        sc = 1;
      }
      _q.setFromAxisAngle(_v1.set(0, 1, 0), f.rot + t * 0.4);
      _m4.compose(f.pos, _q, _s.set(sc, sc * 0.7, sc));
      foodMesh.setMatrixAt(i, _m4);
    }
    foodMesh.instanceMatrix.needsUpdate = true;
  }
  for (const r of rings) {
    if (r.t > 1.4) { r.mesh.visible = false; continue; }
    r.t += dt;
    const k = clamp(r.t / 1.4, 0, 1);
    r.mesh.visible = true;
    const s = 0.6 + k * 4.2;
    r.mesh.scale.set(s, s, s);
    r.mesh.material.opacity = (1 - k) * 0.55;
    r.mesh.lookAt(camera.position);
  }
}

function updatePlants(t) {
  const cf = currentFactor();
  const swayAmp = 0.25 + cf * 0.55;
  for (const b of animated.seaweed) {
    const posAttr = b.mesh.geometry.attributes.position;
    const arr = posAttr.array, base = b.base;
    for (let i = 0; i < posAttr.count; i++) {
      const y = base[i * 3 + 1];
      const yn = y / b.h;
      const bend = Math.pow(yn, 2) * swayAmp;
      arr[i * 3] = base[i * 3] + Math.sin(t * b.speed * cf + b.phase + yn * 2.2) * bend;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * b.speed * 0.8 * cf + b.phase + yn * 1.8) * bend * 0.45;
    }
    posAttr.needsUpdate = true;
  }
  for (const a of animated.anemones) {
    const pulse = Math.sin(t * 1.6 * cf + a.phase);
    a.tent.scale.set(1 + pulse * 0.05, 1 + pulse * 0.08, 1 + pulse * 0.05);
    a.group.rotation.z = Math.sin(t * 0.8 * cf + a.phase) * 0.04;
    a.group.rotation.x = Math.cos(t * 0.7 * cf + a.phase) * 0.03;
  }
  for (const f of animated.fans) {
    f.rotation.z = Math.sin(t * 0.9 * cf + f.userData.phase) * 0.09;
    f.rotation.x = Math.cos(t * 0.7 * cf + f.userData.phase) * 0.05;
  }
}

/* ---------------- fish school management ---------------- */
function setFishCount(n) {
  settings.fishCount = n;
  while (fishes.length < n) {
    const f = createFish(pickSpecies());
    fishes.push(f);
    scene.add(f.group);
  }
  while (fishes.length > n) {
    const f = fishes.pop();
    scene.remove(f.group);
  }
  document.getElementById('stat-fish').textContent = n;
}
const fishCtx = { getFloorY, currentFactor, feedPoint: null, feedActive: false, sharkPos: null, frame: 0 };

/* ---------------- camera modes ---------------- */
const tourCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(18, 6, 20), new THREE.Vector3(-6, 9, 24), new THREE.Vector3(-24, 5, 8),
  new THREE.Vector3(-16, 11, -18), new THREE.Vector3(4, 7, -24), new THREE.Vector3(22, 10, -10),
], true, 'catmullrom', 0.6);
let tourT = 0;
function updateCamera(dt, t) {
  if (settings.camMode === 'orbit') { controls.enabled = true; controls.update(); return; }
  controls.enabled = false;
  if (settings.camMode === 'tour') {
    tourT = (tourT + dt * 0.016) % 1;
    const p = tourCurve.getPointAt(tourT);
    p.y += (settings.camHeight - 7) * 0.35;
    camera.position.lerp(p, 1 - Math.exp(-dt * 1.6));
    const ahead = tourCurve.getPointAt((tourT + 0.07) % 1);
    _v1.copy(ahead).lerp(_v2.set(0, 2.5, 0), 0.45 + Math.sin(t * 0.15) * 0.2);
    camera.lookAt(_v1);
    controls.target.copy(_v1);
  } else if (settings.camMode === 'turtle' && turtle && turtle.group.visible) {
    const tp = turtle.group.position;
    _v1.set(0, 0, 1).applyQuaternion(turtle.group.quaternion);
    _v2.copy(tp).addScaledVector(_v1, -8.5);
    _v2.y += settings.camHeight * 0.45;
    const minY = getFloorY(_v2.x, _v2.z) + 1.2;
    if (_v2.y < minY) _v2.y = minY;
    camera.position.lerp(_v2, 1 - Math.exp(-dt * 2.2));
    _v3.copy(tp).addScaledVector(_v1, 5);
    camera.lookAt(_v3);
    controls.target.copy(_v3);
  }
}
function setCamMode(mode) {
  settings.camMode = mode;
  document.querySelectorAll('#cam-seg button').forEach((b) => b.classList.toggle('active', b.dataset.cam === mode));
  if (mode === 'orbit') controls.target.set(0, 2, 0);
  if (mode === 'turtle' && (!turtle || !turtle.group.visible)) {
    settings.turtle = true;
    if (turtle) turtle.group.visible = true;
    document.getElementById('btn-turtle').classList.add('active');
  }
}

/* ---------------- environment ---------------- */
const _sunDir = new THREE.Vector3(), _rayQuat = new THREE.Quaternion(), _sprPos = new THREE.Vector3();
function updateEnvironment(dt, t) {
  const k = 1 - Math.exp(-dt * 2.2);
  scene.fog.color.lerp(envTarget.fog, k);
  if (hasBgIntensity) scene.backgroundIntensity += (envTarget.bgI - scene.backgroundIntensity) * k;
  const clarityK = settings.clarity / 100;
  const targetDensity = THREE.MathUtils.lerp(0.030, 0.0035, clarityK) * envTarget.fogMul;
  scene.fog.density += (targetDensity - scene.fog.density) * k;

  const sunMul = settings.sunlight / 100;
  sun.color.lerp(envTarget.sunC, k);
  sun.intensity += (envTarget.sunI * (0.15 + sunMul * 1.1) - sun.intensity) * k;
  hemi.intensity += (envTarget.hemiI * (0.4 + sunMul * 0.7) - hemi.intensity) * k;
  fill.intensity += (envTarget.fillI - fill.intensity) * k;
  sun.position.lerp(envTarget.sunPos, k);
  renderer.toneMappingExposure += (envTarget.exposure - renderer.toneMappingExposure) * k;

  if (surfaceMesh) {
    surfaceMesh.material.color.lerp(envTarget.surfTint, k);
    const targetOp = envTarget.surfOp * (0.35 + sunMul * 0.9);
    surfaceMesh.material.opacity += (targetOp - surfaceMesh.material.opacity) * k;
  }
  TEX.waterSurface.offset.set((t * 0.004) % 1, (t * 0.0026) % 1);

  if (causticMat) {
    causticMat.uniforms.uTime.value = t;
    causticMat.uniforms.uColor.value.lerp(envTarget.sunC, k);
    const targetC = envTarget.caustic * (0.15 + sunMul * 1.15);
    causticMat.uniforms.uStrength.value += (targetC - causticMat.uniforms.uStrength.value) * k;
  }

  _sunDir.copy(sun.position).normalize();
  if (sunSprite) {
    _sprPos.copy(_sunDir).multiplyScalar(150);
    sunSprite.position.lerp(_sprPos, 1 - Math.exp(-dt * 1.5));
    sunSprite.material.color.copy(sun.color);
    const targetO = envTarget.ray * (0.15 + sunMul * 0.6) * 0.8;
    sunSprite.material.opacity += (targetO - sunSprite.material.opacity) * k;
  }

  const rayGroup = scene.getObjectByName('rays');
  if (rayGroup) {
    rayGroup.visible = settings.rays;
    _rayQuat.setFromUnitVectors(UP_Y, _sunDir);
    for (const r of animated.rays) {
      r.quaternion.copy(_rayQuat);
      r.material.uniforms.uTime.value = t;
      r.material.uniforms.uColor.value.copy(sun.color);
      r.material.uniforms.uOpacity.value = r.userData.base * envTarget.ray * (0.25 + sunMul * 1.1);
    }
  }
  envScaleCur += (envTarget.bgI - envScaleCur) * k;
  setCreatureEnvScale(envScaleCur);
  for (const m of jellyMats) {
    m.emissiveIntensity += (envTarget.jellyGlow - m.emissiveIntensity) * k;
    m.envMapIntensity = 0.7 * envScaleCur;
  }
  if (sparkles) sparkles.material.opacity = envTarget.sparkle * (0.4 + sunMul * 0.8) * (0.8 + Math.sin(t * 1.8) * 0.2);
  if (plankton) plankton.material.opacity = THREE.MathUtils.lerp(0.28, 0.75, 1 - clarityK * 0.6) * (settings.mode === 'night' ? 1.2 : 1);
}

/* instantly snap all lerped environment state to the current preset
   (used by ?still captures; normal mode transitions smoothly) */
function snapEnvironment() {
  const sunMul = settings.sunlight / 100;
  scene.fog.color.copy(envTarget.fog);
  scene.fog.density = THREE.MathUtils.lerp(0.030, 0.0035, settings.clarity / 100) * envTarget.fogMul;
  if (hasBgIntensity) scene.backgroundIntensity = envTarget.bgI;
  sun.color.copy(envTarget.sunC);
  sun.intensity = envTarget.sunI * (0.15 + sunMul * 1.1);
  hemi.intensity = envTarget.hemiI * (0.4 + sunMul * 0.7);
  fill.intensity = envTarget.fillI;
  sun.position.copy(envTarget.sunPos);
  renderer.toneMappingExposure = envTarget.exposure;
  if (causticMat) {
    causticMat.uniforms.uColor.value.copy(envTarget.sunC);
    causticMat.uniforms.uStrength.value = envTarget.caustic * (0.15 + sunMul * 1.15);
  }
  if (surfaceMesh) {
    surfaceMesh.material.color.copy(envTarget.surfTint);
    surfaceMesh.material.opacity = envTarget.surfOp * (0.35 + sunMul * 0.9);
  }
  if (sunSprite) {
    sunSprite.position.copy(envTarget.sunPos).normalize().multiplyScalar(150);
    sunSprite.material.color.copy(envTarget.sunC);
    sunSprite.material.opacity = envTarget.ray * (0.15 + sunMul * 0.6) * 0.8;
  }
  envScaleCur = envTarget.bgI;
  setCreatureEnvScale(envScaleCur);
  for (const m of jellyMats) {
    m.emissiveIntensity = envTarget.jellyGlow;
    m.envMapIntensity = 0.7 * envScaleCur;
  }
}

/* ---------------- UI ---------------- */
const $ = (id) => document.getElementById(id);
let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function callShark() {
  igniteShark(shark);
  showToast('🦈 A shark is patrolling the reef — fish scatter!');
}
function togglePause() {
  settings.paused = !settings.paused;
  $('btn-pause').textContent = settings.paused ? '▶ Resume' : '⏸ Pause';
  showToast(settings.paused ? '⏸ Simulation paused' : '▶ Simulation resumed');
}
function feedFish() {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const point = camera.position.clone().addScaledVector(dir, 13);
  point.y = clamp(point.y, 3, 15);
  const d = Math.hypot(point.x, point.z);
  if (d > 34) { point.x *= 34 / d; point.z *= 34 / d; }
  spawnFood(point);
  spawnBurst(point, 10, 0.5);
  showToast('🍞 Feeding time — watch the fish gather!');
}
function bindUI() {
  const segBind = (id, attr, fn) => {
    $(id).querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        $(id).querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        fn(btn.dataset[attr]);
      });
    });
  };
  segBind('mode-seg', 'mode', (m) => { applyPreset(m); showToast({ day: '☀️ Day dive — clear reef water', sunset: '🌅 Sunset glow through the shallows', night: '🌙 Into the deep — bioluminescence awakens' }[m]); });
  segBind('cam-seg', 'cam', (c) => { setCamMode(c); showToast({ orbit: '🎥 Orbit camera', tour: '🎥 Cinematic auto-tour', turtle: '🎥 Following the turtle' }[c]); });
  const slider = (id, labelId, fmt, fn) => {
    $(id).addEventListener('input', (e) => { $(labelId).textContent = fmt(+e.target.value); fn(+e.target.value); });
  };
  slider('clarity', 'val-clarity', (v) => v + '%', (v) => settings.clarity = v);
  slider('sunlight', 'val-light', (v) => v + '%', (v) => settings.sunlight = v);
  slider('current', 'val-current', (v) => v + '%', (v) => settings.current = v);
  slider('fish-count', 'val-fish', (v) => v, (v) => setFishCount(v));
  slider('cam-height', 'val-height', (v) => v + ' m', (v) => {
    settings.camHeight = v;
    if (settings.camMode === 'orbit') camera.position.y = v + 1;
  });
  $('btn-feed').addEventListener('click', feedFish);
  $('btn-bubbles').addEventListener('click', (e) => { settings.bubbles = !settings.bubbles; e.currentTarget.classList.toggle('active', settings.bubbles); });
  $('btn-rays').addEventListener('click', (e) => { settings.rays = !settings.rays; e.currentTarget.classList.toggle('active', settings.rays); });
  $('btn-turtle').addEventListener('click', (e) => {
    settings.turtle = !settings.turtle;
    if (turtle) turtle.group.visible = settings.turtle;
    e.currentTarget.classList.toggle('active', settings.turtle);
    if (!settings.turtle && settings.camMode === 'turtle') setCamMode('orbit');
  });
  $('btn-shark').addEventListener('click', callShark);
  $('btn-pause').addEventListener('click', togglePause);
  $('panel-toggle').addEventListener('click', (e) => {
    const p = $('panel');
    p.classList.toggle('collapsed');
    e.currentTarget.textContent = p.classList.contains('collapsed') ? '+' : '—';
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
    else if (e.key === 'f' || e.key === 'F') feedFish();
    else if (e.key === 'r' || e.key === 'R') { setCamMode('orbit'); camera.position.copy(CAM_HOME); showToast('🎥 Camera reset'); }
  });
}

const raycaster = new THREE.Raycaster();
let downPos = null, downTime = 0;
function bindPointer() {
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY]; downTime = performance.now(); });
  el.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dx = e.clientX - downPos[0], dy = e.clientY - downPos[1];
    downPos = null;
    if (Math.hypot(dx, dy) > 6 || performance.now() - downTime > 450) return;
    if (settings.paused) return;
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(floorMesh);
    let point = null;
    if (hits.length) point = hits[0].point.clone();
    else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -5);
      point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    }
    if (!point) return;
    const dc = Math.hypot(point.x, point.z);
    if (dc > 44) { point.x *= 44 / dc; point.z *= 44 / dc; point.y = getFloorY(point.x, point.z) + 2; }
    point.y = clamp(point.y + 0.4, getFloorY(point.x, point.z) + 0.6, 18);
    spawnBurst(point, 26, 1);
    spawnFood(point);
    const ring = rings.find((r) => r.t > 1.4) || rings[0];
    ring.t = 0; ring.mesh.position.copy(point); ring.mesh.visible = true;
  });
}

/* ---------------- HUD ---------------- */
let statTimer = 0;
function updateStats(dt, t, fps) {
  statTimer -= dt;
  if (statTimer > 0) return;
  statTimer = 0.4;
  const depth = clamp(20 - camera.position.y, 0, 32);
  $('stat-depth').textContent = '-' + depth.toFixed(1) + ' m';
  const temp = clamp(envTarget.temp - depth * 0.06 + Math.sin(t * 0.4) * 0.3, 2, 30);
  $('stat-temp').textContent = temp.toFixed(1) + '°C';
  $('stat-fps').textContent = Math.round(fps);
}

/* ---------------- build sequence ---------------- */
const loaderProgress = document.getElementById('loader-progress');
async function buildWorld() {
  const sub = document.querySelector('.loader-inner p');
  const stages = [
    [18, 'floor', () => { buildFloor(); buildSurfaceAndSun(); }],
    [36, 'rocks', () => { buildRocks(); }],
    [52, 'corals', () => { buildCorals(); }],
    [64, 'seaweed', () => { buildSeaweed(); }],
    [72, 'props', () => { buildProps(); buildParticles(); }],
    [82, 'rays+bubbles', () => { buildRays(); buildBubbles(); }],
    [94, 'creatures', () => {
      turtle = buildTurtle(); scene.add(turtle.group);
      shark = buildShark(); scene.add(shark.group);
      for (let i = 0; i < 4; i++) {
        const j = buildJellyfish(i);
        scene.add(j.group);
        animated.jellyfish.push(j);
        jellyMats.push(j.bellMat);
      }
      setFishCount(settings.fishCount);
    }],
  ];
  for (const [pct, name, fn] of stages) {
    if (sub) sub.textContent = 'Building ' + name + '…';
    fn();
    loaderProgress.style.width = pct + '%';
    await nextFrame(); await nextFrame();
  }
  if (sub) sub.textContent = 'Diving in…';
}

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
let simTime = 0, frameCount = 0, fpsFrames = 0, fpsTime = 0, fpsValue = 60;

function animate() {
  const rawDt = Math.min(clock.getDelta(), 0.05);
  const dt = settings.paused ? 0 : rawDt;
  simTime += dt;
  const t = simTime;
  frameCount++;

  fpsFrames++; fpsTime += rawDt;
  if (fpsTime >= 0.5) { fpsValue = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0; }

  if (dt > 0) {
    fishCtx.feedPoint = feedPoint;
    fishCtx.feedActive = !!feedPoint && t < feedExpiry;
    fishCtx.sharkPos = (shark && shark.active) ? shark.group.position : null;
    fishCtx.frame = frameCount;
    updateFishSchool(fishes, fishCtx, dt, t);
    updateTurtle(turtle, dt, t, { getFloorY, onBubble: (p, c) => spawnBurst(p, c, 0.5) });
    updateJellyfish(animated.jellyfish, dt, t, currentFactor);
    if (shark && shark.active && updateShark(shark, dt, t)) {
      showToast('🦈 The shark has moved on…');
    }
    updatePlants(t);
    updateParticles(dt, t);

    if (surfaceMesh) {
      const arr = surfaceMesh.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] = surfaceBase[i + 1] + Math.sin(surfaceBase[i] * 0.25 + t * 1.3) * 0.16 + Math.cos(surfaceBase[i + 2] * 0.22 + t * 1.05) * 0.16;
      }
      surfaceMesh.geometry.attributes.position.needsUpdate = true;
    }
    if (plankton) {
      const arr = plankton.geometry.attributes.position.array;
      const cf = currentFactor();
      for (let i = 0; i < planktonData.length; i++) {
        const p = planktonData[i];
        p.y -= p.fall * dt;
        p.x += (Math.sin(t * 0.5 + p.phase) * 0.15 + cf * 0.25) * dt;
        p.z += Math.cos(t * 0.4 + p.phase) * 0.12 * dt;
        if (p.y < getFloorY(p.x, p.z) + 0.3) p.y = 19;
        if (p.x > 56) p.x = -56; if (p.x < -56) p.x = 56;
        if (p.z > 56) p.z = -56; if (p.z < -56) p.z = 56;
        arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
      }
      plankton.geometry.attributes.position.needsUpdate = true;
    }
  }

  updateEnvironment(rawDt, t);
  updateCamera(settings.paused ? rawDt * 0.15 : rawDt, t);
  updateStats(rawDt, t, fpsValue);
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------- boot ---------------- */
(async function init() {
  try {
    await nextFrame();
    await buildWorld();
    applyPreset('day');
    bindUI();
    bindPointer();
    loaderProgress.style.width = '100%';
    await nextFrame();
    document.getElementById('loader').classList.add('done');
    const qs = new URLSearchParams(location.search);
    if (qs.has('still')) {
      /* headless/static capture: step a few frames synchronously, then let
         the normal loop present frames for the compositor/screenshot */
      const m = qs.get('mode');
      if (m && PRESETS[m]) {
        applyPreset(m);
        snapEnvironment();
        document.querySelectorAll('#mode-seg button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
      }
      if (qs.get('view') === 'close') {
        camera.position.set(5.5, 3.4, 10);
        controls.target.set(0, 2.2, 0);
      }
      for (let i = 0; i < 3; i++) animate();
    }
    renderer.setAnimationLoop(animate);
    setTimeout(() => showToast('🌊 Welcome underwater — drag to explore the reef!'), 600);
    setTimeout(() => { if (!settings.paused) callShark(); }, 30000);
  } catch (err) {
    console.error(err);
    document.title = 'ERR: ' + (err && err.message ? err.message : err);
    const p = document.querySelector('.loader-inner p');
    if (p) p.textContent = 'Error: ' + (err && err.message ? err.message : err);
  }
})();
