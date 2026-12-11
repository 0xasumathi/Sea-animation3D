import * as THREE from 'three';

/*
 * Animation state machine. Drives either:
 *  - the procedural rig (player.js parts) with blended sin-based cycles, or
 *  - a Mixamo GLB via AnimationMixer (player.js tryLoadGLBExplorer).
 * States: idle, walk, run, jump, fall, land, interact, victory.
 * Transitions crossfade (GLB: clip fadeIn/fadeOut; procedural: pose blending
 * via smoothed phase/amplitude — no pops on state change).
 */
export class CharacterAnimator {
  constructor(rig) {
    this.rig = rig;               // {group, bodyG, armL, armR, legL, legR,...} or GLB rig
    this.isGLB = !!rig.isGLB;
    this.state = 'idle';
    this.phase = 0;
    this.blend = 1;               // smoothed speed factor 0..1 (walk<->run)
    this.landTimer = 0;
    this.interactTimer = 0;
    this.victoryTimer = 0;
    this._currentAction = null;
    this._footstepAcc = 0;
    this.onFootstep = null;       // game hooks footstep SFX here
  }

  playInteract() { this.interactTimer = 0.9; }
  playVictory() { this.victoryTimer = 2.6; }
  triggerLand() { this.landTimer = 0.28; }

  _glbState(want) {
    const clips = this.rig.clips || {};
    const order = {
      idle: ['idle'], walk: ['walk', 'idle'], run: ['run', 'walk', 'idle'],
      jump: ['jump', 'fall', 'idle'], fall: ['fall', 'idle'],
      land: ['land', 'idle'], interact: ['interact', 'idle'], victory: ['victory', 'idle'],
    }[want] || ['idle'];
    for (const k of order) if (clips[k]) return clips[k];
    return null;
  }

  update(dt, info) {
    // info: { speed (horizontal m/s), grounded, vy }
    this.landTimer = Math.max(0, this.landTimer - dt);
    this.interactTimer = Math.max(0, this.interactTimer - dt);
    this.victoryTimer = Math.max(0, this.victoryTimer - dt);

    let want = 'idle';
    if (this.victoryTimer > 0) want = 'victory';
    else if (this.interactTimer > 0 && info.grounded) want = 'interact';
    else if (!info.grounded) want = info.vy > 1.5 ? 'jump' : 'fall';
    else if (this.landTimer > 0) want = 'land';
    else if (info.speed > 5.2) want = 'run';
    else if (info.speed > 0.6) want = 'walk';

    if (this.isGLB) this._updateGLB(dt, want, info);
    else this._updateProcedural(dt, want, info);
    this.state = want;
  }

  _updateGLB(dt, want, info) {
    const mixer = this.rig.mixer;
    if (!mixer) return;
    const speedScale = want === 'run' ? 1 : want === 'walk' ? Math.max(0.6, info.speed / 3.2) : 1;
    const action = this._glbState(want);
    if (action && action !== this._currentAction) {
      if (this._currentAction) this._currentAction.fadeOut(0.22);
      action.reset().fadeIn(0.22).setEffectiveTimeScale(speedScale).play();
      if (want === 'interact' || want === 'land' || want === 'victory') action.setLoop(THREE.LoopOnce, 1);
      else action.setLoop(THREE.LoopRepeat, Infinity);
      this._currentAction = action;
    } else if (action) {
      action.setEffectiveTimeScale(speedScale);
    }
    mixer.update(dt);
  }

  _updateProcedural(dt, want, info) {
    const r = this.rig;
    const speedNorm = THREE.MathUtils.clamp(info.speed / 7, 0, 1);
    this.blend += (speedNorm - this.blend) * Math.min(1, dt * 8);

    const strideFreq = want === 'run' ? 11 : 7.2;
    if (want === 'walk' || want === 'run') {
      const prevPhase = this.phase;
      this.phase += dt * strideFreq;
      // Footstep events at each half-cycle
      this._footstepAcc += info.speed * dt;
      if (this._footstepAcc > (want === 'run' ? 2.4 : 1.7)) {
        this._footstepAcc = 0;
        this.onFootstep?.();
      }
      void prevPhase;
    } else {
      this.phase += dt * 1.6; // gentle idle sway clock
    }

    const t = this.phase;
    const amp = (want === 'walk' || want === 'run') ? (0.55 + this.blend * 0.55) : 0;
    const breathe = Math.sin(t * 1.1) * 0.02;
    const bob = (want === 'walk' || want === 'run') ? Math.abs(Math.sin(t)) * 0.07 : Math.sin(t * 1.1) * 0.015;

    // Legs
    const legSwing = Math.sin(t) * amp;
    r.legL.hip.rotation.x = legSwing + (want === 'jump' ? 0.5 : want === 'fall' ? 0.25 : 0);
    r.legR.hip.rotation.x = -legSwing + (want === 'jump' ? -0.3 : want === 'fall' ? -0.15 : 0);
    r.legL.knee.rotation.x = Math.max(0, -Math.sin(t - 0.6)) * amp * 0.9 + (want === 'jump' ? 1.1 : want === 'fall' ? 0.5 : 0.06);
    r.legR.knee.rotation.x = Math.max(0, Math.sin(t - 0.6)) * amp * 0.9 + (want === 'jump' ? 0.9 : want === 'fall' ? 0.4 : 0.06);

    // Arms (opposite swing to legs; raised when jumping / celebrating)
    let armLx = -legSwing * 0.8, armRx = legSwing * 0.8;
    let armLx2 = -0.15 + breathe, armRx2 = -0.15 - breathe;
    if (want === 'jump') { armLx = -2.4; armRx = -2.1; armLx2 = -0.5; armRx2 = -0.7; }
    if (want === 'fall') { armLx = -0.9; armRx = -0.9; armLx2 = -0.4; armRx2 = -0.4; }
    if (want === 'interact') { armRx = -1.9 + Math.sin(t * 12) * 0.35; armRx2 = -0.2; }
    if (want === 'victory') {
      const bounce = Math.abs(Math.sin(t * 2.4));
      armLx = -2.9 + bounce * 0.35; armRx = -2.9 + bounce * 0.35;
      armLx2 = armRx2 = -0.3;
    }
    r.armL.shoulder.rotation.x = armLx; r.armR.shoulder.rotation.x = armRx;
    r.armL.elbow.rotation.x = armLx2; r.armR.elbow.rotation.x = armRx2;
    r.armL.shoulder.rotation.z = 0.12 + (want === 'victory' ? 0.35 : 0);
    r.armR.shoulder.rotation.z = -0.12 - (want === 'victory' ? 0.35 : 0);

    // Torso lean into the run + body bob / landing squash
    const lean = (want === 'run' ? 0.22 : want === 'walk' ? 0.08 : 0) + breathe;
    r.torso.rotation.x = lean;
    r.torso.rotation.y = (want === 'walk' || want === 'run') ? Math.sin(t) * 0.08 : 0;
    r.headG.rotation.y = (want === 'idle') ? Math.sin(t * 0.5) * 0.25 : 0;
    r.headG.rotation.x = want === 'run' ? -0.12 : 0;

    let squashY = 1, bodyY = bob;
    if (want === 'land') { const k = this.landTimer / 0.28; squashY = 1 - 0.22 * k; bodyY = -0.06 * k; }
    if (want === 'victory') bodyY += Math.abs(Math.sin(t * 2.4)) * 0.12;
    if (want === 'jump') bodyY += 0.04;
    r.bodyG.position.y = bodyY;
    r.bodyG.scale.set(2 - squashY > 1 ? 1 : 1 + (1 - squashY) * 0.4, squashY, 1 + (1 - squashY) * 0.4);
  }
}
