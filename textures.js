/* ============================================================
   Procedural texture library — all surfaces are painted onto
   canvases at runtime (no external assets):
   sand, rock, coral pits, brain coral, wood, rust, sponge,
   leaf blades, fin membranes, turtle shell/skin, shark skin,
   water surface, equirect environment/background, fish skins
   with overlapping scale patterns and countershading.
   ============================================================ */
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* hex (#rrggbb) + alpha -> rgba string */
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
function toTex(canvas, { srgb = true, wrap = THREE.ClampToEdgeWrapping, rx = 1, ry = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}
/* paired color + bump textures sharing one painted canvas */
function texPair(w, h, draw, rx = 1, ry = 1) {
  const c = makeCanvas(w, h, draw);
  return {
    map: toTex(c, { wrap: THREE.RepeatWrapping, rx, ry }),
    bump: toTex(c, { srgb: false, wrap: THREE.RepeatWrapping, rx, ry }),
  };
}

function speckle(ctx, w, h, count, colors, sMin, sMax, aMin, aMax) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rgba(pick(colors), rand(aMin, aMax));
    const s = rand(sMin, sMax);
    ctx.fillRect(rand(0, w), rand(0, h), s, s * rand(0.5, 1));
  }
}
function blotches(ctx, w, h, count, colors, rMin, rMax, aMin, aMax) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, w), y = rand(0, h), r = rand(rMin, rMax);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = pick(colors);
    g.addColorStop(0, rgba(col, rand(aMin, aMax)));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  }
}

/* ------------------------------- individual painters ------------------------------- */
function paintSand(ctx, w, h) {
  ctx.fillStyle = '#b39a72'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 90, ['#a58c64', '#c2aa80', '#97835f', '#b7a075'], 40, 170, 0.10, 0.3);
  blotches(ctx, w, h, 40, ['#7d7355', '#6f7a52'], 20, 90, 0.05, 0.16); // algae-tinted patches
  speckle(ctx, w, h, 9000, ['#cbb488', '#9c8660', '#8a7550', '#d6c096', '#77644a'], 1, 2.6, 0.25, 0.8);
  // tiny pebbles + shell fragments
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rgba(pick(['#8d8578', '#a79b88', '#e8dcc4', '#d9c3a5', '#6e675c']), rand(0.5, 0.95));
    ctx.beginPath(); ctx.ellipse(rand(0, w), rand(0, h), rand(1.5, 4.5), rand(1, 3), rand(0, 3), 0, 6.29); ctx.fill();
  }
  // faint ripple bands
  ctx.strokeStyle = 'rgba(120,100,70,0.10)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    ctx.beginPath();
    const y0 = rand(0, h);
    ctx.moveTo(0, y0);
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y0 + Math.sin(x * 0.02 + i) * 7);
    ctx.stroke();
  }
}

function paintRock(ctx, w, h) {
  ctx.fillStyle = '#79736a'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 130, ['#6a655c', '#8a8478', '#5d594f', '#948d7e', '#6f6a5e'], 25, 130, 0.15, 0.45);
  blotches(ctx, w, h, 50, ['#5c6a4c', '#4d5f43', '#77683f'], 12, 60, 0.08, 0.3); // algae film
  speckle(ctx, w, h, 7000, ['#8f897e', '#605b52', '#9c968a', '#57534c', '#a8a294'], 1, 3, 0.2, 0.7);
  // cracks
  ctx.strokeStyle = 'rgba(38,36,32,0.5)';
  for (let i = 0; i < 42; i++) {
    ctx.lineWidth = rand(0.6, 1.8);
    let x = rand(0, w), y = rand(0, h);
    ctx.beginPath(); ctx.moveTo(x, y);
    const seg = 3 + Math.floor(rand(0, 5));
    for (let s = 0; s < seg; s++) { x += rand(-46, 46); y += rand(-30, 30); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // mineral flecks
  speckle(ctx, w, h, 500, ['#b5ae9f', '#c2bba9', '#4a463f'], 1, 2, 0.3, 0.8);
}

function paintCoralBump(ctx, w, h) {
  ctx.fillStyle = '#7f7f7f'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const x = rand(0, w), y = rand(0, h), r = rand(1.5, 5);
    const shade = Math.floor(rand(70, 185));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  }
  speckle(ctx, w, h, 4000, ['#5a5a5a', '#a8a8a8', '#8c8c8c'], 1, 2, 0.3, 0.8);
}

function paintBrain(ctx, w, h) {
  ctx.fillStyle = '#cbb99b'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 60, ['#bfae8d', '#d6c6a8', '#b3a17f'], 30, 120, 0.2, 0.5);
  // meandering ridges: dark groove with a light crest beside it
  for (let i = 0; i < 46; i++) {
    const y0 = (i / 46) * h + rand(-6, 6);
    const amp = rand(4, 14), per = rand(0.008, 0.02), phase = rand(0, 9);
    for (const [off, col, lw] of [[0, 'rgba(84,66,44,0.75)', 4], [4, 'rgba(232,216,182,0.65)', 3]]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + off + Math.sin(x * per + phase) * amp + Math.sin(x * per * 2.7 + phase * 2) * amp * 0.3;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  speckle(ctx, w, h, 1500, ['#a8916e', '#e0d0ac'], 1, 2.5, 0.2, 0.5);
}

function paintWood(ctx, w, h) {
  ctx.fillStyle = '#6e4a26'; ctx.fillRect(0, 0, w, h);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y0 = (r / rows) * h, rh = h / rows;
    ctx.fillStyle = rgba(pick(['#7a5230', '#654322', '#75502e', '#5d3d20']), 0.55);
    ctx.fillRect(0, y0, w, rh);
    // grain streaks
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rgba(pick(['#4c3319', '#8a6238', '#3d2812']), rand(0.15, 0.5));
      ctx.lineWidth = rand(0.6, 2);
      const gy = y0 + rand(2, rh - 2);
      ctx.beginPath(); ctx.moveTo(0, gy);
      for (let x = 0; x <= w; x += 24) ctx.lineTo(x, gy + Math.sin(x * 0.03 + i) * 2.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,12,5,0.8)'; ctx.fillRect(0, y0 + rh - 2, w, 2);
  }
  blotches(ctx, w, h, 40, ['#5f6a4a', '#4d5c3e'], 15, 70, 0.08, 0.3); // algae film
  speckle(ctx, w, h, 2000, ['#54381c', '#86603a'], 1, 3, 0.2, 0.6);
}

function paintRust(ctx, w, h) {
  ctx.fillStyle = '#565049'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 110, ['#7a4a2c', '#8a5a34', '#4a423b', '#6b3f24', '#5d564c'], 12, 80, 0.2, 0.6);
  speckle(ctx, w, h, 6000, ['#96603a', '#3f3833', '#a87140', '#2e2a26'], 1, 3.5, 0.25, 0.85);
}

function paintSponge(ctx, w, h) {
  ctx.fillStyle = '#d6cfc0'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 220; i++) { // vertical fibres
    ctx.strokeStyle = rgba(pick(['#b3aa97', '#e6dfd0', '#9c9482']), rand(0.25, 0.6));
    ctx.lineWidth = rand(0.7, 2.2);
    const x = rand(0, w);
    ctx.beginPath(); ctx.moveTo(x, rand(-10, h * 0.4));
    ctx.lineTo(x + rand(-6, 6), rand(h * 0.5, h + 10)); ctx.stroke();
  }
  speckle(ctx, w, h, 2500, ['#a89f8b', '#efe9da'], 1, 2.5, 0.2, 0.6);
}

function paintShell(ctx, w, h) {
  ctx.fillStyle = '#5f6b3d'; ctx.fillRect(0, 0, w, h);
  // scute mosaic: jittered rows of rounded plates
  const cols = 7, rowsC = 6;
  for (let r = 0; r < rowsC; r++) {
    for (let c = 0; c < cols; c++) {
      const cw = w / cols, ch = h / rowsC;
      const x = c * cw + rand(-4, 4), y = r * ch + rand(-4, 4);
      ctx.fillStyle = rgba(pick(['#6d7c48', '#57663a', '#75855a', '#4e5f36', '#7d8a5e']), rand(0.75, 1));
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, cw - 6, ch - 6, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,36,20,0.75)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = 'rgba(230,228,180,0.16)';
      ctx.beginPath(); ctx.ellipse(x + cw * 0.4, y + ch * 0.36, cw * 0.22, ch * 0.14, -0.4, 0, 6.29); ctx.fill();
    }
  }
  speckle(ctx, w, h, 2200, ['#49552f', '#8a9768', '#3c4628'], 1, 3, 0.25, 0.7);
}

function paintSkin(ctx, w, h) {
  ctx.fillStyle = '#77875c'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 90, ['#677a4e', '#87986a', '#5d6e47', '#93a173'], 15, 70, 0.25, 0.6);
  // faint scale arcs
  ctx.lineWidth = 1.2;
  for (let y = 0; y < h; y += 10) {
    for (let x = (y / 10) % 2 ? 6 : 0; x < w; x += 12) {
      ctx.strokeStyle = 'rgba(40,52,30,0.28)';
      ctx.beginPath(); ctx.arc(x, y, 6, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }
  speckle(ctx, w, h, 1800, ['#9aa87e', '#55663f', '#aeb894'], 1, 2.5, 0.2, 0.6);
}

function paintSharkSkin(ctx, w, h) {
  ctx.fillStyle = '#ccd1d5'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 50, ['#bcc3c8', '#d8dde0', '#b2bcc2'], 20, 90, 0.2, 0.5);
  speckle(ctx, w, h, 5000, ['#a9b2b8', '#e2e6e9', '#98a4ab'], 1, 2, 0.25, 0.6); // dermal denticles
}

function paintLeaf(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  // blade silhouette: tapered, wavy serrated edges, pointed tip at top
  const ptsL = [], ptsR = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const yn = i / N;                       // 0 base -> 1 tip
    const y = h - yn * h;
    const width = Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + yn * 0.95)), 0.75) * (w * 0.34) * (1 - yn * 0.25);
    const serr = Math.sin(yn * 46) * 4 * Math.min(1, yn * 3);
    const cx = w / 2 + Math.sin(yn * 5.2) * w * 0.05 * yn;
    ptsL.push([cx - width + serr, y]);
    ptsR.push([cx + width - serr * 0.7, y]);
  }
  const path = () => {
    ctx.beginPath();
    ptsL.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    for (let i = ptsR.length - 1; i >= 0; i--) ctx.lineTo(ptsR[i][0], ptsR[i][1]);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, '#38684a'); g.addColorStop(0.5, '#5d8f57'); g.addColorStop(1, '#87ab6e');
  path(); ctx.fillStyle = g; ctx.fill();
  ctx.save(); path(); ctx.clip();
  // veins + lengthwise tonal streaks
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = rgba(pick(['#335f38', '#6b9a5c', '#2a4f31']), rand(0.2, 0.5));
    ctx.lineWidth = rand(1, 3);
    const x = rand(0, w);
    ctx.beginPath(); ctx.moveTo(x, h);
    ctx.bezierCurveTo(x + rand(-14, 14), h * 0.66, x + rand(-14, 14), h * 0.33, x + rand(-10, 10), 0);
    ctx.stroke();
  }
  // central rib (approx along the blade's gentle curve)
  ctx.strokeStyle = 'rgba(205,227,176,0.55)'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const yn = i / N, y = h - yn * h, cx = w / 2 + Math.sin(yn * 5.2) * w * 0.05 * yn;
    i === 0 ? ctx.moveTo(cx, y) : ctx.lineTo(cx, y);
  }
  ctx.stroke();
  blotches(ctx, w, h, 26, ['#37543a', '#7fa065'], 12, 46, 0.1, 0.3);
  ctx.restore();
}

function paintFin(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fillRect(0, 0, w, h);
  // rays fanning from base-left centre
  const bx = 0, by = h / 2;
  for (let i = 0; i <= 22; i++) {
    const a = -Math.PI / 2.4 + (i / 22) * Math.PI * 1.15;
    ctx.strokeStyle = `rgba(255,255,255,${i % 2 ? 0.5 : 0.85})`;
    ctx.lineWidth = i % 2 ? 1.4 : 2.6;
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a) * w * 1.25, by + Math.sin(a) * h * 1.25);
    ctx.stroke();
  }
  // faint cross-banding + speckles
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  for (let i = 1; i < 7; i++) { ctx.beginPath(); ctx.arc(bx, by, (w / 7) * i, -0.7, 0.7); ctx.stroke(); }
  speckle(ctx, w, h, 500, ['#ffffff', '#d9d9d9'], 1, 2.5, 0.15, 0.45);
}

function paintFanLattice(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  for (let x = -h; x < w + h; x += 15) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + h, 0); ctx.lineTo(x, h); ctx.stroke();
  }
}

function paintJelly(ctx, w, h) {
  ctx.fillStyle = '#f2f4f6'; ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 26) { // meridional canals
    ctx.strokeStyle = 'rgba(165,178,190,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 3, 0); ctx.lineTo(x + 3, h); ctx.stroke();
  }
  blotches(ctx, w, h, 30, ['#dde3e8', '#ffffff'], 14, 60, 0.15, 0.4);
}

function paintWaterSurface(ctx, w, h) {
  ctx.fillStyle = '#a8d8e4'; ctx.fillRect(0, 0, w, h);
  blotches(ctx, w, h, 160, ['#cdeef5', '#8fc9da', '#ffffff', '#7fbcd2'], 18, 90, 0.12, 0.4);
  // bright surface sparkle cells
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rgba(pick(['#ffffff', '#e8f8fb']), rand(0.2, 0.8));
    ctx.beginPath(); ctx.ellipse(rand(0, w), rand(0, h), rand(1, 5), rand(0.6, 2), rand(0, 3), 0, 6.29); ctx.fill();
  }
}

function paintBackground(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#8fc3d4');
  g.addColorStop(0.28, '#3d7f97');
  g.addColorStop(0.52, '#1a5a71');
  g.addColorStop(0.72, '#0e4157');
  g.addColorStop(1.0, '#072a3a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // sun glow toward the bright upper region
  const sunG = ctx.createRadialGradient(w * 0.68, h * 0.10, 0, w * 0.68, h * 0.10, w * 0.30);
  sunG.addColorStop(0, 'rgba(255,252,230,0.95)');
  sunG.addColorStop(0.25, 'rgba(214,240,245,0.45)');
  sunG.addColorStop(1, 'rgba(214,240,245,0)');
  ctx.fillStyle = sunG; ctx.fillRect(0, 0, w, h * 0.55);
  // glittering surface sparkle near the top
  for (let i = 0; i < 900; i++) {
    const y = Math.pow(Math.random(), 1.6) * h * 0.4;
    ctx.fillStyle = rgba('#ffffff', rand(0.15, 0.7) * (1 - y / (h * 0.45)));
    ctx.fillRect(rand(0, w), y, rand(1, 4), rand(0.6, 1.8));
  }
  // distant reef silhouettes along the horizon
  ctx.fillStyle = 'rgba(7,38,52,0.22)';
  ctx.beginPath(); ctx.moveTo(0, h * 0.66);
  for (let x = 0; x <= w; x += 16) {
    ctx.lineTo(x, h * 0.66 - Math.abs(Math.sin(x * 0.011)) * h * 0.045 - Math.sin(x * 0.043) * h * 0.012);
  }
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  // gentle large-scale mottling for depth variation
  blotches(ctx, w, h, 60, ['#2e6d84', '#0d4358', '#4b8ea3'], 60, 220, 0.05, 0.16);
}

export function makeGlowTexture() {
  const c = makeCanvas(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  return new THREE.CanvasTexture(c);
}

/* ------------------------------- field textures bundle ------------------------------- */
export function createFieldTextures() {
  const background = toTex(makeCanvas(1024, 512, paintBackground));
  background.mapping = THREE.EquirectangularReflectionMapping;
  const coralBumpC = makeCanvas(256, 256, paintCoralBump);
  return {
    background,
    sand: texPair(1024, 1024, paintSand, 9, 9),
    rock: texPair(512, 512, paintRock, 2, 1),
    brain: texPair(512, 512, paintBrain, 2, 2),
    wood: texPair(512, 512, paintWood, 1, 1),
    rust: texPair(256, 256, paintRust, 1, 1),
    sponge: texPair(256, 256, paintSponge, 2, 1),
    shell: texPair(512, 512, paintShell, 1, 1),
    skin: texPair(256, 256, paintSkin, 2, 2),
    sharkSkin: texPair(256, 256, paintSharkSkin, 3, 1),
    leaf: toTex(makeCanvas(256, 512, paintLeaf), { wrap: THREE.RepeatWrapping }),
    fin: toTex(makeCanvas(256, 256, paintFin), { wrap: THREE.RepeatWrapping }),
    fan: toTex(makeCanvas(256, 256, paintFanLattice), { wrap: THREE.RepeatWrapping, rx: 3, ry: 3 }),
    jelly: toTex(makeCanvas(256, 256, paintJelly), { wrap: THREE.RepeatWrapping }),
    waterSurface: toTex(makeCanvas(512, 512, paintWaterSurface), { wrap: THREE.RepeatWrapping, rx: 5, ry: 5 }),
    coralBump: toTex(coralBumpC, { srgb: false, wrap: THREE.RepeatWrapping, rx: 3, ry: 3 }),
  };
}

/* ============================================================
   FISH SPECIES — natural muted reef colours
   Skin texture UV: u wraps the body (0 = belly seam, 0.25/0.75 =
   flanks, 0.5 = back), v runs nose(0) -> tail(1).
   ============================================================ */
export const SPECIES = [
  { name: 'Fusilier',   top: '#5f8299', flank: '#9db4c0', belly: '#dde5e6', fin: '#b49a3a', iris: '#6b5a33', metal: 0.45, depthR: 0.20, widthMul: 1.05, speed: 2.3, turn: 2.0, band: [4.5, 10],  dorsalH: 0.13, eyeScale: 1.0,  tailSpanMul: 1.15, lateralStripe: '#b49a3a', weight: 4 },
  { name: 'Chromis',    top: '#2f545e', flank: '#4e7a82', belly: '#a8bfba', fin: '#5d7f8a', iris: '#394047', metal: 0.25, depthR: 0.23, widthMul: 0.92, speed: 1.9, turn: 2.4, band: [2.5, 6],   dorsalH: 0.16, eyeScale: 1.0,  tailSpanMul: 1.2 },
  { name: 'Anthias ♀',  top: '#a96a58', flank: '#c68b6b', belly: '#e2bda6', fin: '#bd7f63', iris: '#5a4632', metal: 0.10, depthR: 0.23, widthMul: 0.82, speed: 1.7, turn: 2.6, band: [1.2, 3.8], dorsalH: 0.30, eyeScale: 1.05, tailSpanMul: 1.3 },
  { name: 'Anthias ♂',  top: '#6d5a72', flank: '#8a6d84', belly: '#bda3b0', fin: '#7d5f78', iris: '#4a3b4d', metal: 0.10, depthR: 0.24, widthMul: 0.84, speed: 1.7, turn: 2.6, band: [1.5, 4.2], dorsalH: 0.34, eyeScale: 1.05, tailSpanMul: 1.3 },
  { name: 'Damselfish', top: '#39536b', flank: '#5b7a8e', belly: '#aebfca', fin: '#54616e', iris: '#2f3b46', metal: 0.20, depthR: 0.22, widthMul: 0.95, speed: 1.5, turn: 2.8, band: [0.7, 2.4],  dorsalH: 0.15, eyeScale: 1.1,  tailSpanMul: 1.0, tailSpot: true, eyeBand: true, weight: 3 },
  { name: 'Wrasse',     top: '#5b6a41', flank: '#7c8a5c', belly: '#c4c7a0', fin: '#77815c', iris: '#6e5a33', metal: 0.15, depthR: 0.17, widthMul: 1.18, speed: 1.8, turn: 2.2, band: [0.4, 1.8],  dorsalH: 0.11, eyeScale: 1.0,  tailSpanMul: 0.9, lateralStripe: '#cfd2ac', spots: [{ v: 0.38 }, { v: 0.58 }], spotColor: '#3f4a33', weight: 3 },
  { name: 'Cardinalfish', top: '#8a5140', flank: '#a66c50', belly: '#cda789', fin: '#9a6a52', iris: '#7a5a30', metal: 0.10, depthR: 0.21, widthMul: 0.9, speed: 1.3, turn: 2.0, band: [0.8, 2.8], dorsalH: 0.17, eyeScale: 1.3,  tailSpanMul: 0.95, bars: [0.2, 0.54], barColor: '#5e4638', barAlpha: 0.5, weight: 2 },
  { name: 'Surgeonfish', top: '#42586e', flank: '#5f7488', belly: '#b6c2c2', fin: '#b49a3a', iris: '#4a4233', metal: 0.25, depthR: 0.26, widthMul: 0.8, speed: 2.0, turn: 1.9, band: [1.5, 5],  dorsalH: 0.13, eyeScale: 1.0,  tailSpanMul: 0.85, lateralStripe: '#c2a44a', weight: 2 },
  { name: 'Sweeper',    top: '#7e97a5', flank: '#b4c3cb', belly: '#e6ecec', fin: '#93a5ae', iris: '#55606a', metal: 0.60, depthR: 0.19, widthMul: 0.72, speed: 1.6, turn: 2.3, band: [2, 7],    dorsalH: 0.15, eyeScale: 1.15, tailSpanMul: 1.05, weight: 3 },
];
SPECIES.forEach((s) => { if (!s.weight) s.weight = 3; });

const speciesSkinCache = new Map();
export function makeFishSkin(sp) {
  const key = sp.name;
  if (speciesSkinCache.has(key)) return speciesSkinCache.get(key);
  const W = 512, H = 256;
  const tex = toTex(makeCanvas(W, H, (ctx) => {
    // countershading across u: belly (edges) -> flank -> back (centre)
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0.0, sp.belly);
    g.addColorStop(0.18, sp.flank);
    g.addColorStop(0.38, sp.flank);
    g.addColorStop(0.5, sp.top);
    g.addColorStop(0.62, sp.flank);
    g.addColorStop(0.82, sp.flank);
    g.addColorStop(1.0, sp.belly);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // subtle lengthwise toning (canvas top = tail, bottom = head, due to flipY)
    const lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(12,22,28,0.20)');
    lg.addColorStop(0.18, 'rgba(12,22,28,0)');
    lg.addColorStop(0.82, 'rgba(12,22,28,0)');
    lg.addColorStop(1, 'rgba(12,22,28,0.14)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);

    const flankWeight = (u) => {
      const a = Math.exp(-Math.pow((u - 0.25) / 0.17, 2));
      const b = Math.exp(-Math.pow((u - 0.75) / 0.17, 2));
      return Math.min(1, a + b);
    };
    const Y = (v) => (1 - v) * H; // v: 0 nose -> 1 tail

    // vertical bars (wrap the flanks, fade over back/belly)
    if (sp.bars) {
      for (const v0 of sp.bars) {
        const half = 0.038;
        const y0 = Y(v0 + half), y1 = Y(v0 - half);
        for (let x = 0; x < W; x += 5) {
          const a = (sp.barAlpha ?? 0.5) * flankWeight(x / W);
          if (a < 0.02) continue;
          ctx.fillStyle = rgba(sp.barColor, a);
          ctx.fillRect(x, y0, 5, y1 - y0);
        }
      }
    }
    // eye band
    if (sp.eyeBand) {
      const y0 = Y(0.17), y1 = Y(0.09);
      for (let x = 0; x < W; x += 5) {
        const a = 0.5 * flankWeight(x / W);
        if (a < 0.02) continue;
        ctx.fillStyle = rgba('#22303c', a);
        ctx.fillRect(x, y0, 5, y1 - y0);
      }
    }
    // lateral stripe along each flank
    if (sp.lateralStripe) {
      for (const u of [0.25, 0.75]) {
        const x0 = (u - 0.035) * W, x1 = (u + 0.035) * W;
        const lg2 = ctx.createLinearGradient(0, Y(0.9), 0, Y(0.12));
        lg2.addColorStop(0, rgba(sp.lateralStripe, 0));
        lg2.addColorStop(0.25, rgba(sp.lateralStripe, 0.55));
        lg2.addColorStop(0.75, rgba(sp.lateralStripe, 0.55));
        lg2.addColorStop(1, rgba(sp.lateralStripe, 0));
        ctx.fillStyle = lg2;
        ctx.fillRect(x0, Y(0.9), x1 - x0, Y(0.12) - Y(0.9));
      }
    }
    // spots along the flanks
    if (sp.spots) {
      for (const spot of sp.spots) {
        for (const u of [0.25, 0.75]) {
          ctx.fillStyle = rgba(sp.spotColor || '#2c3844', 0.55);
          ctx.beginPath();
          ctx.ellipse(u * W, Y(spot.v), 7, 12, 0, 0, 6.29);
          ctx.fill();
        }
      }
    }
    // dark tail-base spot (damselfish)
    if (sp.tailSpot) {
      for (const u of [0.25, 0.75]) {
        ctx.fillStyle = 'rgba(18,28,38,0.75)';
        ctx.beginPath(); ctx.ellipse(u * W, Y(0.9), 10, 14, 0, 0, 6.29); ctx.fill();
      }
    }

    // overlapping scale pattern
    const sw = 9, sh = 7;
    ctx.lineWidth = 1.1;
    for (let row = 0, y = 0; y < H + sh; y += sh, row++) {
      const off = row % 2 ? sw / 2 : 0;
      for (let x = -sw + off; x < W + sw; x += sw) {
        ctx.strokeStyle = 'rgba(18,28,34,0.20)';
        ctx.beginPath(); ctx.arc(x, y, sw * 0.52, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.beginPath(); ctx.arc(x, y - 1.2, sw * 0.52, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      }
    }
    // lateral line dashes
    ctx.lineWidth = 2;
    for (const u of [0.25, 0.75]) {
      ctx.strokeStyle = 'rgba(16,26,32,0.35)';
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(u * W, Y(0.1)); ctx.lineTo(u * W, Y(0.92)); ctx.stroke();
    }
    ctx.setLineDash([]);
    // soft iridescent sheen patches
    blotches(ctx, W, H, 36, ['#bfe0e8', '#ffffff'], 18, 70, 0.04, 0.1);
  }), { wrap: THREE.RepeatWrapping });
  tex.wrapT = THREE.ClampToEdgeWrapping;
  speciesSkinCache.set(key, tex);
  return tex;
}
