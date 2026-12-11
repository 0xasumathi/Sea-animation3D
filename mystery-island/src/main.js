/* Entry point: create the game, show the cinematic island menu, run the loop. */
import { Game } from './game.js';

const container = document.getElementById('scene-container');
const game = new Game(container);

// Loader progress is cosmetic here (everything is procedural/instant), but we
// sequence it so the title reveal feels cinematic rather than abrupt.
const bar = document.getElementById('loader-progress');
const label = document.getElementById('loader-text');
const stages = ['Charting the island…', 'Raising the jungle…', 'Hiding the treasure…', 'Waking the explorer…'];
let stage = 0;
bar.style.width = '12%';
const tick = setInterval(() => {
  stage++;
  bar.style.width = Math.min(100, 12 + stage * 30) + '%';
  if (stages[stage]) label.textContent = stages[stage];
  if (stage >= 3) {
    clearInterval(tick);
    bar.style.width = '100%';
    setTimeout(() => game.boot(), 350);
  }
}, 260);

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  try {
    game.update(dt, t);
  } catch (err) {
    console.error('[MysteryIsland] frame error:', err);
  }
  game.renderer.render(game.scene, game.camera);
}
requestAnimationFrame(loop);
