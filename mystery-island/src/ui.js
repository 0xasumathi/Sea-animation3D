import { PUZZLE_SYMBOLS } from './missions.js';

/* All DOM UI: HUD, minimap, toasts, banners, puzzle modals, confirm dialogs. */
const $ = (id) => document.getElementById(id);

export class GameUI {
  constructor(callbacks) {
    this.cb = callbacks; // { onPuzzleSolved... } not needed; game passes handlers per-call
    this._toastTimer = null;
    this._bannerTimer = null;
    this.puzzleOpen = false;
    this._puzzleOnClose = null;
    this._lastMinimap = 0;
  }

  /* ---------- generic show/hide ---------- */
  show(id) { $(id)?.classList.remove('hidden'); }
  hide(id) { $(id)?.classList.add('hidden'); }
  togglePanel(id) {
    const el = $(id);
    const wasHidden = el.classList.contains('hidden');
    document.querySelectorAll('.menu-panel').forEach((p) => p.classList.add('hidden'));
    if (wasHidden) el.classList.remove('hidden');
  }
  closePanels() { document.querySelectorAll('.menu-panel').forEach((p) => p.classList.add('hidden')); }
  togglePanelSafe(id) { $(id)?.classList.toggle('hidden'); }

  toast(msg, ms = 3400) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }
  banner(text) {
    const wrap = $('objective-banner');
    $('objective-banner-text').textContent = text;
    wrap.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => wrap.classList.add('hidden'), 3400);
  }

  /* ---------- HUD ---------- */
  updateHUD({ health, score, inv, levelShort, missionText, missionProgress }) {
    const fill = $('health-fill');
    const pct = Math.max(0, Math.min(100, health));
    fill.style.width = pct + '%';
    $('health-text').textContent = Math.round(health);
    $('hud-score').textContent = score;
    $('hud-coins').textContent = inv.levelCoins;
    if (levelShort) $('hud-level').textContent = levelShort;
    if (missionText !== undefined) $('mission-text').textContent = missionText;
    if (missionProgress !== undefined) $('mission-progress').textContent = missionProgress;
    const invEl = $('inventory');
    invEl.innerHTML = inv.chips().map((c) => `<span class="inv-chip">${c.icon} ${c.label}</span>`).join('');
    $('btn-mute-hud').textContent = this._muted ? '🔇' : '🔊';
  }
  setMutedIcon(m) { this._muted = m; $('btn-mute-hud').textContent = m ? '🔇' : '🔊'; }
  setStatus(text) { $('hud-status').textContent = text; }
  setPrompt(text) {
    const el = $('prompt');
    if (!text) { el.classList.add('hidden'); return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  drawMinimap(level, playerPos, now) {
    if (now - this._lastMinimap < 120) return; // ~8 fps minimap
    this._lastMinimap = now;
    const cv = $('minimap');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.fillStyle = '#08241a';
    ctx.fillRect(0, 0, W, H);
    // World → map: use level bounds-ish range
    const range = level.id === 1 ? 58 : 46;
    const toMap = (x, z) => [W / 2 + (x / range) * (W / 2 - 6), H / 2 + (z / range) * (H / 2 - 6)];
    // Collectibles remaining
    for (const c of level.collectibles) {
      if (c.taken) continue;
      if (c.hiddenUntil && c.hiddenUntil()) { /* still show */ }
      const [mx, my] = toMap(c.pos.x, c.pos.z);
      ctx.fillStyle = c.type.startsWith('key') || c.type === 'finalKey' ? '#ffd97a' : c.type === 'coin' ? '#e8b64c' : '#7dd3fc';
      ctx.beginPath(); ctx.arc(mx, my, c.type.startsWith('key') ? 3.4 : 2.4, 0, 6.29); ctx.fill();
    }
    // Exit
    if (level.exit) {
      const [ex, ey] = toMap(level.exit.pos.x, level.exit.pos.z);
      const ready = level.exit.ready?.();
      ctx.fillStyle = ready ? '#4ade80' : '#64748b';
      ctx.beginPath(); ctx.arc(ex, ey, ready ? 4.5 : 3.2, 0, 6.29); ctx.fill();
      ctx.strokeStyle = ready ? '#bbf7d0' : '#94a3b8';
      ctx.lineWidth = 1.4; ctx.stroke();
    }
    // Player arrow
    const [px, py] = toMap(playerPos.x, playerPos.z);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(playerPos._yaw || 0);
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '9px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(level.id === 1 ? '▲ N' : 'EXPLORE', W / 2, 11);
  }

  /* ---------- Symbol sequence puzzle ---------- */
  openSymbolPuzzle(cfg, onSolved, playSound) {
    this.puzzleOpen = true;
    this.show('puzzle-modal');
    $('puzzle-title').textContent = cfg.title;
    $('puzzle-clue').innerText = cfg.clue;
    const body = $('puzzle-body');
    body.innerHTML = '';
    const progress = $('puzzle-progress');
    const feedback = $('puzzle-feedback');
    feedback.textContent = 'Tap the symbols in the carved order.';
    feedback.className = '';
    let idx = 0;
    const renderProgress = () => {
      progress.textContent = cfg.solution.map((_, i) => (i < idx ? '●' : '○')).join(' ');
    };
    renderProgress();
    const btns = new Map();
    for (const sid of cfg.symbols) {
      const s = PUZZLE_SYMBOLS[sid] || { icon: '?', label: sid };
      const btn = document.createElement('button');
      btn.className = 'symbol-btn';
      btn.innerHTML = `<span>${s.icon}</span><small>${s.label}</small>`;
      btn.addEventListener('click', () => {
        playSound?.('symbol');
        if (sid === cfg.solution[idx]) {
          idx++;
          btn.classList.add('picked');
          renderProgress();
          if (idx >= cfg.solution.length) {
            feedback.textContent = '✨ Correct! The ancient mechanism accepts your offering!';
            feedback.className = 'ok';
            playSound?.('puzzleOk');
            setTimeout(() => { this.closePuzzle(); onSolved?.(); }, 900);
          } else {
            feedback.textContent = '✓ That rune glows… keep going.';
            feedback.className = 'ok';
          }
        } else {
          playSound?.('puzzleBad');
          btn.classList.add('wrong');
          feedback.textContent = '✗ Wrong rune — the stones reset. Re-read the carving!';
          feedback.className = 'error';
          idx = 0;
          document.querySelectorAll('.symbol-btn.picked').forEach((b) => b.classList.remove('picked'));
          renderProgress();
          setTimeout(() => btn.classList.remove('wrong'), 450);
        }
      });
      body.appendChild(btn);
      btns.set(sid, btn);
    }
    this._puzzleOnClose = null;
  }

  /* ---------- Dial puzzle (treasure) ---------- */
  openDialPuzzle(cfg, onSolved, playSound) {
    this.puzzleOpen = true;
    this.show('puzzle-modal');
    $('puzzle-title').textContent = cfg.title;
    $('puzzle-clue').innerText = cfg.clue;
    const body = $('puzzle-body');
    body.innerHTML = '';
    const feedback = $('puzzle-feedback');
    feedback.textContent = 'Turn each dial with + / −.';
    feedback.className = '';
    $('puzzle-progress').textContent = '';
    const values = cfg.solution.map(() => 0);
    const row = document.createElement('div');
    row.className = 'dial-row';
    const valEls = [];
    cfg.dialLabels.forEach((label, i) => {
      const dial = document.createElement('div');
      dial.className = 'dial';
      dial.innerHTML = `<button data-dir="1">＋</button><div class="dial-val">0</div><button data-dir="-1">－</button><small>${label}</small>`;
      const valEl = dial.querySelector('.dial-val');
      valEls.push(valEl);
      dial.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => {
          const dir = Number(b.dataset.dir);
          values[i] = (values[i] + dir + 10) % 10;
          valEl.textContent = values[i];
          dial.querySelector('.dial-val').animate(
            [{ transform: 'scale(0.85)' }, { transform: 'scale(1)' }], { duration: 160 },
          );
          playSound?.('click');
        });
      });
      row.appendChild(dial);
    });
    body.appendChild(row);
    const check = document.createElement('button');
    check.className = 'menu-btn small primary';
    check.style.marginTop = '14px';
    check.textContent = '🔑 Check the Dials';
    check.addEventListener('click', () => {
      const ok = values.every((v, i) => v === cfg.solution[i]);
      if (ok) {
        feedback.textContent = '✨ Click! The chest lock surrenders…';
        feedback.className = 'ok';
        playSound?.('puzzleOk');
        setTimeout(() => { this.closePuzzle(); onSolved?.(); }, 900);
      } else {
        playSound?.('puzzleBad');
        feedback.textContent = '✗ The dials grind uselessly. Count the riddle again: 7 – 3 – 5.';
        feedback.className = 'error';
      }
    });
    body.appendChild(check);
    this._puzzleOnClose = null;
  }

  closePuzzle() {
    this.hide('puzzle-modal');
    this.puzzleOpen = false;
    this._puzzleOnClose?.();
    this._puzzleOnClose = null;
  }

  /* ---------- Confirm ---------- */
  confirm(title, text, onYes) {
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    this.show('confirm-modal');
    const yes = $('confirm-yes'), no = $('confirm-no');
    const cleanup = () => { this.hide('confirm-modal'); yes.onclick = no.onclick = null; };
    yes.onclick = () => { cleanup(); onYes?.(); };
    no.onclick = () => cleanup();
  }
}
