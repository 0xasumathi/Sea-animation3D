import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/*
 * The explorer.
 * Default: a fully rigged procedural character (grouped body parts with
 * shoulder/elbow/hip/knee pivots) animated by src/animation.js — idle, walk,
 * run, jump, fall, land, turn, interact and victory poses, blended smoothly.
 *
 * Optional real-asset path: if `assets/characters/explorer.glb` exists (a
 * Blender-exported, Mixamo-rigged GLB with clips Idle/Walk/Run/Jump/Fall/
 * Land/Interact/Victory) it is loaded and driven by an AnimationMixer via
 * animation.js `GlbAnimator`. If the file is missing the procedural explorer
 * is used — the game never depends on a download.
 */
export function buildProceduralExplorer() {
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8b48c, roughness: 0.65 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0x8a6d3b, roughness: 0.85 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x5b4a33, roughness: 0.9 });
  const boots = new THREE.MeshStandardMaterial({ color: 0x3d2b18, roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xa8823c, roughness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x6b7d4f, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x241a10, roughness: 0.6 });

  const root = new THREE.Group();          // position on ground, rotates to face travel
  const bodyG = new THREE.Group();         // vertical bob / squash
  bodyG.position.y = 0;
  root.add(bodyG);

  const mk = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Torso (jacket over shirt)
  const torso = new THREE.Group(); torso.position.y = 0.95; bodyG.add(torso);
  mk(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.21, 0.34, 4, 12) : new THREE.BoxGeometry(0.44, 0.62, 0.28), jacket, torso, 0, 0.1, 0);
  mk(new THREE.BoxGeometry(0.24, 0.4, 0.05), shirt, torso, 0, 0.12, 0.2); // shirt panel
  mk(new THREE.BoxGeometry(0.46, 0.09, 0.3), boots, torso, 0, -0.22, 0);  // belt
  // Backpack
  const pack = mk(new THREE.BoxGeometry(0.36, 0.46, 0.18), packMat, torso, 0, 0.12, -0.24);
  pack.geometry.translate(0, 0, 0);
  mk(new THREE.BoxGeometry(0.3, 0.14, 0.05), dark, torso, 0, 0.28, -0.34); // pack flap
  // Compass pouch
  mk(new THREE.BoxGeometry(0.12, 0.12, 0.06), hatMat, torso, 0.26, -0.05, 0.16);

  // Head + explorer hat
  const headG = new THREE.Group(); headG.position.y = 0.52; torso.add(headG);
  const head = mk(new THREE.SphereGeometry(0.17, 20, 16), skin, headG, 0, 0.14, 0);
  head.scale.set(0.92, 1.08, 0.98);
  mk(new THREE.CylinderGeometry(0.3, 0.32, 0.035, 20), hatMat, headG, 0, 0.26, 0);      // brim
  mk(new THREE.CylinderGeometry(0.16, 0.185, 0.16, 20), hatMat, headG, 0, 0.35, 0);     // crown
  mk(new THREE.CylinderGeometry(0.188, 0.195, 0.05, 20), boots, headG, 0, 0.29, 0);     // hat band
  // Eyes (front = +Z local after yaw rotation face direction)
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 8);
  mk(eyeGeo, dark, headG, -0.065, 0.16, 0.155);
  mk(eyeGeo, dark, headG, 0.065, 0.16, 0.155);
  mk(new THREE.BoxGeometry(0.045, 0.02, 0.02), dark, headG, 0, 0.05, 0.165); // smile-ish mouth shadow

  // Arms: shoulder pivots -> upper arm -> elbow pivot -> forearm + hand
  function buildArm(side) { // side: -1 left, +1 right
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27, 0.32, 0);
    torso.add(shoulder);
    const upper = mk(new THREE.CapsuleGeometry(0.065, 0.2, 4, 10), jacket, shoulder, 0, -0.14, 0);
    upper.position.x = side * 0.02;
    const elbow = new THREE.Group(); elbow.position.y = -0.28; shoulder.add(elbow);
    mk(new THREE.CapsuleGeometry(0.055, 0.18, 4, 10), skin, elbow, 0, -0.12, 0);
    mk(new THREE.SphereGeometry(0.06, 10, 8), skin, elbow, 0, -0.28, 0); // hand
    return { shoulder, elbow };
  }
  const armL = buildArm(-1), armR = buildArm(1);

  // Legs: hip pivots -> thigh -> knee -> shin + boot
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.78, 0);
    bodyG.add(hip);
    mk(new THREE.CapsuleGeometry(0.085, 0.24, 4, 10), pants, hip, 0, -0.18, 0);
    const knee = new THREE.Group(); knee.position.y = -0.4; hip.add(knee);
    mk(new THREE.CapsuleGeometry(0.07, 0.22, 4, 10), pants, knee, 0, -0.16, 0);
    const boot = mk(new THREE.BoxGeometry(0.13, 0.09, 0.24), boots, knee, 0, -0.36, 0.05);
    boot.castShadow = true;
    return { hip, knee };
  }
  const legL = buildLeg(-1), legR = buildLeg(1);

  // Soft contact shadow blob (helps ground the character on all surfaces)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  root.add(blob);

  return {
    group: root, bodyG, torso, headG, armL, armR, legL, legR, blob,
    isGLB: false, mixer: null,
  };
}

const CLIP_ALIASES = {
  idle: ['Idle', 'idle', 'IdleA'],
  walk: ['Walk', 'walk', 'Walking'],
  run: ['Run', 'run', 'Running', 'Sprint'],
  jump: ['Jump', 'jump'],
  fall: ['Fall', 'fall', 'Falling'],
  land: ['Land', 'land', 'Landing'],
  interact: ['Interact', 'interact', 'Wave', 'PickUp'],
  victory: ['Victory', 'victory', 'Celebrate', 'Win'],
};

/** Try to load a real Blender/Mixamo GLB; resolves null when absent (default path).
 *  Gated by assets/characters/manifest.json ({"glb": "explorer.glb"}) so the
 *  optional file is never requested — and never 404s — unless it was added. */
export async function tryLoadGLBExplorer() {
  let glbName = null;
  try {
    const manifestRes = await fetch('assets/characters/manifest.json', { cache: 'no-cache' });
    if (manifestRes.ok) {
      const manifest = await manifestRes.json();
      if (typeof manifest.glb === 'string' && manifest.glb) glbName = manifest.glb;
    }
  } catch { return null; }
  if (!glbName) return null;
  return new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      `assets/characters/${glbName}`,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        const mixer = new THREE.AnimationMixer(model);
        const clips = {};
        const names = gltf.animations.map((a) => a.name);
        for (const [key, aliases] of Object.entries(CLIP_ALIASES)) {
          const found = aliases.find((a) => names.includes(a)) || names.find((n) => n.toLowerCase().includes(key));
          if (found) clips[key] = mixer.clipAction(gltf.animations.find((a) => a.name === found));
        }
        // Normalise height to ~1.8 m
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3(); box.getSize(size);
        if (size.y > 0.01) model.scale.setScalar(1.8 / size.y);
        const wrap = new THREE.Group();
        wrap.add(model);
        resolve({ group: wrap, mixer, clips, isGLB: true });
      },
      undefined,
      () => resolve(null), // 404 / missing -> procedural explorer
    );
  });
}
