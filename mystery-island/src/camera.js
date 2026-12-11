import * as THREE from 'three';

/* Smooth third-person follow camera: drag to orbit, wheel to zoom,
   gentle pull-in so it never clips through the ground or walls. */
export class ThirdPersonCamera {
  constructor(camera, dom, opts = {}) {
    this.camera = camera;
    this.dom = dom;
    this.yaw = Math.PI;       // behind player looking -Z at spawn
    this.pitch = 0.32;
    this.dist = 8;
    this.targetDist = 8;
    this.sensitivity = opts.sensitivity ?? 1;
    this.pos = new THREE.Vector3(0, 8, 18);
    this.look = new THREE.Vector3();
    this._dragging = false;
    this._lastX = 0; this._lastY = 0;
    this._touchCamId = null; this._touchLast = { x: 0, y: 0 };
    this._bind();
  }

  _bind() {
    const el = this.dom;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        // Touch camera: handled only on the right half, joystick owns the left.
        if (e.clientX < innerWidth * 0.45) return;
        this._touchCamId = e.pointerId;
        this._touchLast = { x: e.clientX, y: e.clientY };
      } else {
        this._dragging = true; this._lastX = e.clientX; this._lastY = e.clientY;
        try { el.setPointerCapture?.(e.pointerId); } catch { /* stale pointer */ }
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (this._dragging) {
        const dx = e.clientX - this._lastX, dy = e.clientY - this._lastY;
        this._lastX = e.clientX; this._lastY = e.clientY;
        this.yaw -= dx * 0.005 * this.sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004 * this.sensitivity, -0.15, 1.25);
      } else if (e.pointerId === this._touchCamId) {
        const dx = e.clientX - this._touchLast.x, dy = e.clientY - this._touchLast.y;
        this._touchLast = { x: e.clientX, y: e.clientY };
        this.yaw -= dx * 0.007 * this.sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.006 * this.sensitivity, -0.15, 1.25);
      }
    });
    const release = (e) => {
      if (e.pointerId === this._touchCamId) this._touchCamId = null;
      this._dragging = false;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.targetDist = THREE.MathUtils.clamp(this.targetDist + Math.sign(e.deltaY) * 1.1, 3.5, 15);
    }, { passive: false });
  }

  setBehindPlayer(playerYaw) {
    this.yaw = playerYaw + Math.PI;
  }

  update(targetPos, dt, groundAt, reduceMotion = false) {
    this.dist += (this.targetDist - this.dist) * (1 - Math.exp(-dt * 7));
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const desired = new THREE.Vector3(
      targetPos.x + Math.sin(this.yaw) * cp * this.dist,
      targetPos.y + 1.6 + sp * this.dist,
      targetPos.z + Math.cos(this.yaw) * cp * this.dist,
    );
    // Camera-ground collision: stay above terrain.
    if (groundAt) {
      const minY = groundAt(desired.x, desired.z) + 0.7;
      if (desired.y < minY) desired.y = minY;
    }
    const k = reduceMotion ? 1 - Math.exp(-dt * 3) : 1 - Math.exp(-dt * 9);
    this.pos.lerp(desired, k);
    this.camera.position.copy(this.pos);
    this.look.lerp(new THREE.Vector3(targetPos.x, targetPos.y + 1.5, targetPos.z), 1 - Math.exp(-dt * 12));
    this.camera.lookAt(this.look);
  }

  snapTo(targetPos, groundAt) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.pos.set(
      targetPos.x + Math.sin(this.yaw) * cp * this.dist,
      targetPos.y + 1.6 + sp * this.dist,
      targetPos.z + Math.cos(this.yaw) * cp * this.dist,
    );
    if (groundAt) this.pos.y = Math.max(this.pos.y, groundAt(this.pos.x, this.pos.z) + 0.7);
    this.camera.position.copy(this.pos);
    this.look.set(targetPos.x, targetPos.y + 1.5, targetPos.z);
    this.camera.lookAt(this.look);
  }
}
