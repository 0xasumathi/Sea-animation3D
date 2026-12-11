/* Keyboard + touch input state. */
export class Controls {
  constructor() {
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0, active: false };
    this.touchRun = false;
    this._jumpQueued = false;
    this._interactQueued = false;
    this._pauseQueued = false;
    this._healQueued = false;
    this.onPause = null; // game hooks ESC handling here too
  }

  attach() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); this._jumpQueued = true; }
      if (e.code === 'KeyE' || e.code === 'Enter') this._interactQueued = true;
      if (e.code === 'KeyQ') this._healQueued = true;
      if (e.code === 'Escape') this._pauseQueued = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  get moveX() { // strafe: -1 left .. 1 right
    let x = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.touchMove.active) x += this.touchMove.x;
    return Math.max(-1, Math.min(1, x));
  }
  get moveZ() { // forward(-1) / back(1)
    let z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.touchMove.active) z += this.touchMove.y;
    return Math.max(-1, Math.min(1, z));
  }
  get running() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun;
  }
  queueJump() { this._jumpQueued = true; }
  queueInteract() { this._interactQueued = true; }
  consumeJump() { const v = this._jumpQueued; this._jumpQueued = false; return v; }
  consumeInteract() { const v = this._interactQueued; this._interactQueued = false; return v; }
  consumePause() { const v = this._pauseQueued; this._pauseQueued = false; return v; }
  consumeHeal() { const v = this._healQueued; this._healQueued = false; return v; }
  clearQueues() { this._jumpQueued = this._interactQueued = this._pauseQueued = this._healQueued = false; }
}
