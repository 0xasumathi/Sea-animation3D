import * as THREE from 'three';
import { SoundEngine } from './audio.js';
import { loadSave, writeSave, clearSave, defaultSave } from './saveSystem.js';
import { Inventory, keyLabel } from './inventory.js';
import { LEVELS, CAVE_PUZZLE, TEMPLE_PUZZLE, TREASURE_PUZZLE } from './missions.js';
import { Controls } from './controls.js';
import { ThirdPersonCamera } from './camera.js';
import { buildProceduralExplorer, tryLoadGLBExplorer } from './player.js';
import { CharacterAnimator } from './animation.js';
import { stepBody, surfaceAt, dist2D, PLAYER_RADIUS } from './physics.js';
import { buildLevel, disposeLevel } from './levels.js';
import { GameUI } from './ui.js';
import { makeBurst, updateBurst } from './world.js';

const $ = (id) => document.getElementById(id);
const WALK_SPEED = 4.3;
const RUN_SPEED = 7.4;
const TOTAL_COINS_POSSIBLE = 21; // 5 + 3 + 5 + 8 across the four levels

export class Game {
  constructor(container) {
    this.container = container;
    this.save = loadSave();
    this.settings = this.save.settings;

    /* Renderer / scene / camera */
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 600);

    this.hemi = new THREE.HemisphereLight(0xbfe8ff, 0x5d7a52, 0.85);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe9b8, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -55; this.sun.shadow.camera.right = 55;
    this.sun.shadow.camera.top = 55; this.sun.shadow.camera.bottom = -55;
    this.sun.shadow.camera.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    /* Systems */
    this.sound = new SoundEngine();
    this.sound.setVolume(this.settings.volume);
    this.sound.setMuted(this.settings.muted);
    this.controls = new Controls();
    this.controls.attach();
    this.cam = new ThirdPersonCamera(this.camera, this.renderer.domElement, { sensitivity: this.settings.sensitivity });
    this.ui = new GameUI();
    this.inv = new Inventory(5);

    this.state = 'boot'; // menu | cinematic | playing | paused | levelComplete | victory | treasureCine
    this.level = null;
    this.levelId = 1;
    this.health = 100;
    this.score = this.save.score || 0;
    this.scoreAtLevelStart = 0;
    this.mission = { idx: 0, text: LEVELS[0].missions[0], progress: '' };
    this.bursts = [];
    this.burstTimer = 0;
    this.hurtSfxTimer = 0;
    this.saveTimer = 0;
    this.cine = null;
    this.treasureCineT = 0;
    this.treasureChest = null;
    // Touch-first devices (phones/tablets) get touch UI at any screen width;
    // hybrid laptops only reveal it after the first real touch.
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    this._touchUsed = false;
    const enableTouchUI = () => {
      if (!this._touchUsed) {
        this._touchUsed = true;
        this.isTouch = true;
        document.body.classList.add('touch-on');
        this.updateTouchUIVisibility();
      }
    };
    addEventListener('touchstart', enableTouchUI, { passive: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') enableTouchUI(); }, { passive: true });
    if (this.isTouch) document.body.classList.add('touch-on');

    /* Player (procedural rig; optional Mixamo GLB swaps in when present) */
    this.rig = buildProceduralExplorer();
    this.playerGroup = this.rig.group;
    this.scene.add(this.playerGroup);
    this.animator = new CharacterAnimator(this.rig);
    this.animator.onFootstep = () => this.sound.play('footstep');
    this.body = {
      pos: new THREE.Vector3(0, 0, 26), vel: new THREE.Vector3(),
      yaw: Math.PI, grounded: true, speed: 0, vy: 0, standingOn: null,
    };
    tryLoadGLBExplorer().then((glb) => {
      if (!glb) return; // procedural explorer remains the shipped character
      this.scene.remove(this.playerGroup);
      this.playerGroup = glb.group;
      this.rig = glb;
      this.scene.add(this.playerGroup);
      this.playerGroup.position.copy(this.body.pos);
      this.animator = new CharacterAnimator(glb);
      this.animator.onFootstep = () => this.sound.play('footstep');
    }).catch(() => { /* keep procedural */ });

    /* API handed to level builders */
    this.api = {
      inv: this.inv,
      toast: (m, ms) => this.ui.toast(m, ms),
      banner: (t) => this.ui.banner(t),
      addScore: (n) => { this.score += n; this.refreshHUD(); },
      setMission: (idx, text) => this.setMission(idx, text),
      playSound: (n) => this.sound.play(n),
      playAnimation: (n) => { if (n === 'interact') this.animator.playInteract(); if (n === 'victory') this.animator.playVictory(); },
      giveItem: (id, msg) => this.giveItem(id, msg),
      heal: (n) => this.heal(n),
      damage: (n) => this.damage(n),
      onCoin: () => this.onCoin(),
      onKey: (id) => this.onKey(id),
      onCrystal: () => this.onCrystal(),
      onGem: (id, label) => this.onGem(id, label),
      onFruit: () => this.onFruit(),
      onFinalKey: () => this.onKey('finalKey'),
      openCavePuzzle: (cb) => this.openSymbol(CAVE_PUZZLE, cb),
      openTemplePuzzle: (cb) => this.openSymbol(TEMPLE_PUZZLE, cb),
      openTreasurePuzzle: (cb) => this.openDial(TREASURE_PUZZLE, cb),
      startTreasureVictory: (chest, pos, light) => this.startTreasureVictory(chest, pos, light),
    };

    this.bindUI();
    this.bindTouch();
    this.applyQuality(this.settings.quality, false);
    addEventListener('resize', () => this.onResize());
    addEventListener('beforeunload', () => this.persist());

    window.__MYSTERY_DEBUG__ = {
      game: this,
      state: () => ({ state: this.state, level: this.levelId, health: this.health, score: this.score, mission: this.mission, pos: this.body.pos.toArray() }),
      teleportToExit: () => { if (this.level) { this.body.pos.copy(this.level.exit.pos); this.body.vel.set(0, 0, 0); } },
      collectAllForLevel: () => this.debugCollectAll(),
      finishLevel: () => this.finishLevel(),
    };
  }

  /* ================= persistence ================= */
  persist() {
    this.save.score = this.score;
    this.save.currentLevel = this.levelId;
    this.save.settings = { ...this.settings };
    writeSave(this.save);
  }
  /** Pick a graphics tier from the device: cores, memory, coarse pointer, screen. */
  detectTier() {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4; // GB, where reported
    const coarse = matchMedia('(pointer: coarse)').matches;
    const smallScreen = Math.min(innerWidth, innerHeight) < 500;
    if (coarse && (smallScreen || cores <= 4 || mem <= 3)) return 'low';
    if (coarse) return cores >= 6 ? 'medium' : 'low';
    return cores >= 8 && mem >= 8 ? 'high' : 'medium';
  }
  applyQuality(q, persistIt = true) {
    this.settings.quality = q;
    const tier = q === 'auto' ? this.detectTier() : q;
    this._qualityTier = tier;
    const dpr = devicePixelRatio || 1;
    if (tier === 'low') { this.renderer.setPixelRatio(1); this.setShadowSize(512); }
    else if (tier === 'high') { this.renderer.setPixelRatio(Math.min(dpr, 2)); this.setShadowSize(2048); }
    else { this.renderer.setPixelRatio(Math.min(dpr, 1.5)); this.setShadowSize(1024); }
    if (persistIt) this.persist();
  }
  /** Runtime FPS governor: step rendering cost down if the device struggles. */
  governPerformance(dt) {
    this._perfFrames = (this._perfFrames || 0) + 1;
    this._perfTime = (this._perfTime || 0) + dt;
    if (this._perfFrames < 240 || this._perfTime < 4) return;
    const fps = this._perfFrames / this._perfTime;
    this._perfFrames = 0; this._perfTime = 0;
    if (fps >= 27 || this._qualityTier === 'low') return;
    if (this._qualityTier === 'high') {
      this._qualityTier = 'medium';
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      this.setShadowSize(1024);
    } else {
      this._qualityTier = 'low';
      this.renderer.setPixelRatio(1);
      this.setShadowSize(512);
    }
    this.ui.toast('⚙ Graphics adjusted automatically for smoother gameplay');
  }
  updateTouchUIVisibility() {
    const show = this.isTouch && !document.getElementById('hud').classList.contains('hidden')
      && ['playing', 'cinematic'].includes(this.state);
    if (show) this.ui.show('touch-ui');
    else this.ui.hide('touch-ui');
  }
  setShadowSize(size) {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  /* ================= UI wiring ================= */
  bindUI() {
    const ui = this.ui;
    const anyClickInitAudio = () => { this.sound.init(); };
    document.addEventListener('pointerdown', anyClickInitAudio, { once: false });

    $('btn-new').addEventListener('click', () => {
      this.sound.play('click');
      const hasProgress = this.save.hasSave && (this.save.score > 0 || this.save.completed.some(Boolean) || this.save.unlocked.some((u, i) => u && i > 0));
      if (hasProgress) {
        ui.confirm('Start a New Game?', 'Your saved progress (unlocked levels, score, coins) will be erased. This cannot be undone.', () => this.newGame());
      } else this.newGame();
    });
    $('btn-continue').addEventListener('click', () => {
      this.sound.init(); this.sound.play('click');
      this.score = this.save.score || 0;
      const lvl = Math.min(4, Math.max(1, this.save.currentLevel || 1));
      this.startLevel(lvl, { cinematic: true });
    });
    $('btn-levels').addEventListener('click', () => { this.sound.play('click'); this.refreshLevelCards(); ui.togglePanel('panel-levels'); });
    $('btn-howto').addEventListener('click', () => { this.sound.play('click'); ui.togglePanel('panel-howto'); });
    $('btn-settings').addEventListener('click', () => { this.sound.play('click'); ui.togglePanel('panel-settings'); });
    $('btn-credits').addEventListener('click', () => { this.sound.play('click'); ui.togglePanel('panel-credits'); });
    document.querySelectorAll('.back-btn').forEach((b) => b.addEventListener('click', () => { this.sound.play('click'); ui.closePanels(); }));
    document.querySelectorAll('.level-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = Number(card.dataset.level);
        if (!this.save.unlocked[id - 1]) { this.ui.toast('🔒 Locked — complete the previous level first!'); return; }
        this.sound.init();
        this.startLevel(id, { cinematic: true });
      });
    });

    // Settings (menu)
    const syncFromSettings = () => {
      $('set-volume').value = Math.round(this.settings.volume * 100);
      $('set-vol-label').textContent = Math.round(this.settings.volume * 100) + '%';
      $('set-mute').checked = this.settings.muted;
      $('set-sens').value = Math.round(this.settings.sensitivity * 100);
      $('set-sens-label').textContent = this.settings.sensitivity.toFixed(1) + '×';
      $('set-quality').value = this.settings.quality;
      $('set-reduce-motion').checked = !!this.settings.reduceMotion;
      $('pause-volume').value = Math.round(this.settings.volume * 100);
      $('pause-vol-label').textContent = Math.round(this.settings.volume * 100) + '%';
      $('pause-mute').checked = this.settings.muted;
      this.ui.setMutedIcon(this.settings.muted);
    };
    this._syncSettingsUI = syncFromSettings;
    $('set-volume').addEventListener('input', (e) => this.setVolume(e.target.value / 100));
    $('pause-volume').addEventListener('input', (e) => this.setVolume(e.target.value / 100));
    $('set-mute').addEventListener('change', (e) => this.setMuted(e.target.checked));
    $('pause-mute').addEventListener('change', (e) => this.setMuted(e.target.checked));
    $('set-sens').addEventListener('input', (e) => {
      this.settings.sensitivity = e.target.value / 100;
      this.cam.sensitivity = this.settings.sensitivity;
      syncFromSettings(); this.persist();
    });
    $('set-quality').addEventListener('change', (e) => { this.applyQuality(e.target.value); syncFromSettings(); });
    $('set-reduce-motion').addEventListener('change', (e) => { this.settings.reduceMotion = e.target.checked; this.persist(); });
    $('btn-reset-save').addEventListener('click', () => {
      ui.confirm('Reset all saved progress?', 'Unlocked levels, score and coins will be erased.', () => {
        clearSave();
        this.save = defaultSave();
        this.save.settings = { ...this.settings };
        this.score = 0;
        this.refreshMenuButtons();
        ui.toast('🗑 Saved progress erased.');
      });
    });
    syncFromSettings();

    // HUD buttons
    $('btn-mute-hud').addEventListener('click', () => this.setMuted(!this.settings.muted));
    $('btn-pause-hud').addEventListener('click', () => { if (this.state === 'playing') this.pauseGame(); });
    $('btn-skip-cine').addEventListener('click', () => this.finishCinematic());

    // Puzzle close
    $('puzzle-close').addEventListener('click', () => { this.sound.play('click'); this.ui.closePuzzle(); });

    // Pause menu
    $('btn-resume').addEventListener('click', () => this.resumeGame());
    $('btn-pause-settings').addEventListener('click', () => { this.sound.play('click'); ui.togglePanelSafe('pause-settings-inline'); });
    $('btn-restart-level').addEventListener('click', () => { this.ui.hide('pause-menu'); this.restartLevel(); });
    $('btn-pause-menu').addEventListener('click', () => { this.persist(); this.toMenu(); });

    // Level complete
    $('btn-next-level').addEventListener('click', () => { this.sound.play('click'); this.ui.hide('level-complete'); this.startLevel(Math.min(4, this.levelId + 1), { cinematic: true }); });
    $('btn-replay-level').addEventListener('click', () => { this.ui.hide('level-complete'); this.restartLevel(); });
    $('btn-complete-menu').addEventListener('click', () => { this.persist(); this.toMenu(); });

    // Victory
    $('btn-play-again').addEventListener('click', () => {
      this.ui.hide('victory');
      this.newGame();
    });
    $('btn-victory-menu').addEventListener('click', () => { this.persist(); this.toMenu(); });
  }

  refreshMenuButtons() {
    $('btn-continue').disabled = !this.save.hasSave;
    $('menu-note').textContent = this.save.hasSave
      ? `Continue from Level ${this.save.currentLevel} · Score ${this.save.score} · ${this.save.completed.filter(Boolean).length}/4 levels complete`
      : 'Your adventure awaits, explorer…';
    this.refreshLevelCards();
  }
  refreshLevelCards() {
    document.querySelectorAll('.level-card').forEach((card) => {
      const id = Number(card.dataset.level);
      const locked = !this.save.unlocked[id - 1];
      card.disabled = locked;
      const done = this.save.completed[id - 1];
      card.querySelector('strong').textContent =
        `Level ${id} · ${LEVELS[id - 1].name}` + (done ? ' ✓' : locked ? ' 🔒' : '');
    });
  }

  setVolume(v) {
    this.settings.volume = Math.max(0, Math.min(1, v));
    this.sound.setVolume(this.settings.volume);
    this._syncSettingsUI?.();
    this.persist();
  }
  setMuted(m) {
    this.settings.muted = m;
    this.sound.setMuted(m);
    this._syncSettingsUI?.();
    this.ui.setMutedIcon(m);
    this.persist();
  }

  bindTouch() {
    const joy = $('joystick'), knob = $('joystick-knob');
    let joyId = null;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
    joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch { /* synthetic/stale pointer */ } move(e); });
    const move = (e) => {
      if (e.pointerId !== joyId) return;
      const r = joy.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy), max = 46;
      if (len > max) { dx *= max / len; dy *= max / len; }
      setKnob(dx, dy);
      this.controls.touchMove = { x: dx / max, y: dy / max, active: true };
    };
    const end = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null;
      this.controls.touchMove = { x: 0, y: 0, active: false };
      setKnob(0, 0);
    };
    joy.addEventListener('pointermove', move);
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);

    $('btn-touch-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); this.controls.queueJump(); });
    $('btn-touch-interact').addEventListener('pointerdown', (e) => { e.preventDefault(); this.controls.queueInteract(); });
    const runBtn = $('btn-touch-run');
    runBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.controls.touchRun = !this.controls.touchRun;
      runBtn.style.background = this.controls.touchRun ? 'rgba(232,182,76,.65)' : '';
    });
  }

  /* ================= flow ================= */
  boot() {
    this.state = 'menu';
    this.loadLevel(1, { menuBackdrop: true });
    this.ui.show('menu');
    this.refreshMenuButtons();
    $('loader').classList.add('done');
    setTimeout(() => $('loader').remove(), 900);
  }

  newGame() {
    const settings = { ...this.settings };
    clearSave();
    this.save = defaultSave();
    this.save.settings = settings;
    this.score = 0;
    this.persist();
    this.startLevel(1, { cinematic: true });
  }

  toMenu() {
    this.ui.hide('hud'); this.ui.hide('pause-menu'); this.ui.hide('level-complete');
    this.ui.hide('victory'); this.ui.hide('puzzle-modal'); this.ui.closePanels();
    this.ui.hide('touch-ui');
    document.body.classList.remove('cinematic');
    this.sound.stopAmbience();
    this.state = 'menu';
    this.loadLevel(1, { menuBackdrop: true });
    this.ui.show('menu');
    this.refreshMenuButtons();
    this.controls.clearQueues();
  }

  startLevel(id, { cinematic = true } = {}) {
    this.sound.init();
    this.ui.hide('menu'); this.ui.hide('pause-menu'); this.ui.hide('level-complete'); this.ui.hide('victory');
    this.ui.closePanels();
    this.loadLevel(id, {});
    this.ui.show('hud');
    this.updateTouchUIVisibility();
    this.scoreAtLevelStart = this.score;
    this.save.currentLevel = id;
    this.save.hasSave = true;
    this.persist();
    this.setMission(0, LEVELS[id - 1].missions[0]);
    this.refreshHUD();
    if (cinematic && !this.settings.reduceMotion) this.beginCinematic();
    else { this.state = 'playing'; this.cam.snapTo(this.body.pos, (x, z) => this.groundForCamera(x, z)); }
    this.onResize(); // apply correct FOV for current orientation/aspect
    this.updateTouchUIVisibility(); // now that state + HUD are settled
    this.sound.startAmbience(LEVELS[id - 1].ambience);
    this.ui.banner(`LEVEL ${id} — ${LEVELS[id - 1].name.toUpperCase()}`);
  }

  restartLevel() {
    this.score = this.scoreAtLevelStart;
    this.startLevel(this.levelId, { cinematic: false });
    this.ui.toast('↻ Level restarted');
  }

  loadLevel(id, { menuBackdrop = false } = {}) {
    if (this.level) {
      this.scene.remove(this.level.group);
      disposeLevel(this.level);
    }
    this.levelId = id;
    this.level = buildLevel(id, this.api);
    this.scene.add(this.level.group);
    this.applyEnv(this.level.env);

    const coinTotal = this.level.collectibles.filter((c) => c.type === 'coin').length;
    this.inv.reset(menuBackdrop ? coinTotal : coinTotal);
    this.health = 100;
    this.body.pos.copy(this.level.spawn);
    this.body.vel.set(0, 0, 0);
    this.body.yaw = this.level.spawnYaw;
    this.body.grounded = true;
    this.body.standingOn = null;
    this.lastSafePos = this.level.spawn.clone();
    this.playerGroup.position.copy(this.body.pos);
    this.playerGroup.rotation.set(0, this.body.yaw, 0);
    this.cam.yaw = this.level.spawnYaw + Math.PI;
    this.cam.pitch = 0.32;
    this.cam.targetDist = 8;
    this.cam.snapTo(this.body.pos, (x, z) => this.groundForCamera(x, z));
    this.bursts.forEach((b) => this.scene.remove(b));
    this.bursts = [];
    if (!menuBackdrop) this.refreshHUD();
  }

  applyEnv(env) {
    if (!env) return;
    this.scene.background = env.bg.clone();
    this.scene.fog = new THREE.FogExp2(env.fog.clone(), env.fogDensity);
    this.sun.color.copy(env.sun && env.sun.isColor ? env.sun : new THREE.Color(env.sun ?? 0xffe9b8));
    this.sun.intensity = env.sunI ?? 2;
    this.sun.position.copy(env.sunPos ?? new THREE.Vector3(-20, 34, 14));
    this.sun.target.position.set(0, 0, 0);
    this.hemi.color.copy(env.hemiSky && env.hemiSky.isColor ? env.hemiSky : new THREE.Color(env.hemiSky ?? 0xbfe8ff));
    this.hemi.groundColor.copy(env.hemiGround && env.hemiGround.isColor ? env.hemiGround : new THREE.Color(env.hemiGround ?? 0x5d7a52));
    this.hemi.intensity = env.hemiI ?? 0.7;
  }

  groundForCamera(x, z) {
    if (!this.level) return 0;
    return surfaceAt(x, z, this.level, 999).y;
  }

  /* ================= cinematic ================= */
  beginCinematic() {
    this.state = 'cinematic';
    this.cine = { t: 0, dur: 5.2 };
    document.body.classList.add('cinematic');
    $('btn-skip-cine').classList.remove('hidden');
    this.ui.hide('touch-ui');
  }
  finishCinematic() {
    if (!this.cine) return;
    this.cine = null;
    document.body.classList.remove('cinematic');
    $('btn-skip-cine').classList.add('hidden');
    this.cam.yaw = this.level.spawnYaw + Math.PI;
    this.cam.snapTo(this.body.pos, (x, z) => this.groundForCamera(x, z));
    this.state = 'playing';
    this.controls.clearQueues();
    this.updateTouchUIVisibility();
    this.recomputeMission();
  }
  updateCinematic(dt, t) {
    const c = this.cine;
    c.t += dt;
    const k = Math.min(1, c.t / c.dur);
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const spawn = this.level.spawn;
    const endYaw = this.level.spawnYaw + Math.PI;
    const startYaw = endYaw + 2.3;
    const yaw = startYaw + (endYaw - startYaw) * ease;
    const radius = THREE.MathUtils.lerp(30, 8.5, ease);
    const height = THREE.MathUtils.lerp(16, 3.4, ease);
    const cx = spawn.x + Math.sin(yaw) * radius;
    const cz = spawn.z + Math.cos(yaw) * radius;
    const cy = Math.max(spawn.y + height, this.groundForCamera(cx, cz) + 1.2);
    // Look target sweeps from island centre to the player
    const look = new THREE.Vector3(
      THREE.MathUtils.lerp(0, spawn.x, ease),
      spawn.y + 1.6,
      THREE.MathUtils.lerp(-6, spawn.z, ease),
    );
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(look);
    this.cam.yaw = yaw;
    this.cam.pos.copy(this.camera.position);
    this.cam.look.copy(look);
    if (k >= 1) this.finishCinematic();
    void t;
  }

  /* ================= pause ================= */
  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.ui.show('pause-menu');
    this.ui.hide('touch-ui');
    this.ui.hide('pause-settings-inline');
    this.controls.clearQueues();
  }
  resumeGame() {
    if (this.state !== 'paused') return;
    this.ui.hide('pause-menu');
    this.state = 'playing';
    this.updateTouchUIVisibility();
    this.controls.clearQueues();
  }

  /* ================= missions / inventory events ================= */
  setMission(idx, text) {
    this.mission = { idx, text, progress: this.mission.progress };
    this.refreshHUD();
  }
  recomputeMission() {
    if (!this.level) return;
    const inv = this.inv;
    const L = LEVELS[this.levelId - 1];
    let idx = 0, text = L.missions[0], progress = '';
    const doors = this.level.doors || [];
    if (this.levelId === 1) {
      if (doors[0]?.target > 0) { idx = 4; text = '🚪 Walk through the gate to finish the Lost Forest!'; }
      else if (inv.hasKey('key1')) { idx = 4; text = '🚪 Unlock the forest exit gate (north) with your key'; }
      else if (inv.hasItem('ancientMap')) { idx = 3; text = '🔑 Find the First Key — search the west ruin stones'; }
      else if (inv.levelCoins >= inv.levelCoinsTotal) { idx = 2; text = '🗺️ Read the Ancient Map at the stone table (south-east grove)'; progress = `🪙 ${inv.levelCoins}/${inv.levelCoinsTotal} coins`; }
      else { idx = 1; text = '🪙 Collect the 5 hidden coins'; progress = `🪙 ${inv.levelCoins}/${inv.levelCoinsTotal} coins`; }
    } else if (this.levelId === 2) {
      const secretOpen = doors.some((d) => d.target > 0 && Math.abs(d.pos.x - 21) < 2);
      const exitOpen = doors.some((d) => d.target > 0 && Math.abs(d.pos.z + 32) < 2);
      if (exitOpen) { idx = 4; text = '🚪 Escape through the cave exit (north)!'; }
      else if (inv.hasKey('key2')) { idx = 4; text = '🚪 Open the cave exit door (far north) with the Second Key'; }
      else if (secretOpen) { idx = 3; text = '🔑 Claim the Second Key inside the hidden passage (east)'; }
      else if (inv.crystals >= 3) { idx = 2; text = '🔮 Solve the symbol puzzle at the rune pedestal (centre)'; progress = `💎 ${inv.crystals}/3 crystals`; }
      else { idx = 1; text = '💎 Find the 3 crystal pieces'; progress = `💎 ${inv.crystals}/3 crystals`; }
    } else if (this.levelId === 3) {
      const exitOpen = doors[0]?.target > 0;
      const gems = (inv.hasItem('gemPink') ? 1 : 0) + (inv.hasItem('gemBlue') ? 1 : 0);
      const platformsOn = (this.level.platforms || []).some((p) => p.active);
      if (exitOpen) { idx = 4; text = '🚪 Step through the ancient door!'; }
      else if (inv.hasKey('key3')) { idx = 4; text = '🚪 Unlock the ancient door (far north) with the Third Key'; }
      else if (platformsOn) { idx = 2; text = '🛗 Ride the moving platforms — claim the Third Key at the west altar'; }
      else if (gems >= 2) { idx = 1; text = '🏛️ Solve the sequence puzzle at the tablet (centre hall)'; progress = '💎 Both gems found'; }
      else { idx = 1; text = '💎 Find the hidden gems — Pink west shrine, Blue east shrine'; progress = `💎 ${gems}/2 gems`; }
    } else if (this.levelId === 4) {
      if (this.treasureChest) { idx = 4; text = '🏆 The Lost Treasure is yours!'; }
      else if (this.level.flags?.dialSolved?.()) { idx = 3; text = '🧰 Press E at the treasure chest (north dais) — claim the treasure!'; }
      else if (inv.hasKey('finalKey')) { idx = 2; text = '🌞🌙⭐ Solve the dial puzzle at the east pedestal (7–3–5)'; }
      else { idx = 1; text = '🔑 Find the Final Key on the west pedestal'; }
    }
    this.mission = { idx, text, progress };
    this.refreshHUD();
  }

  giveItem(id, msg) {
    this.inv.addItem(id);
    this.score += 150;
    this.sound.play('mission');
    if (msg) this.ui.toast(msg, 4200);
    this.recomputeMission();
    this.persist();
  }
  onCoin() {
    this.inv.addCoin();
    this.save.totalCoins++;
    this.score += 25;
    this.sound.play('coin');
    this.ui.setStatus(`🪙 Coin! ${this.inv.levelCoins}/${this.inv.levelCoinsTotal}`);
    this.recomputeMission();
    this.persist();
  }
  onKey(id) {
    this.inv.addKey(id);
    this.score += 200;
    this.sound.play('key');
    const names = { key1: 'First Mysterious Key', key2: 'Second Key', key3: 'Third Temple Key', finalKey: 'Final Key' };
    this.ui.toast(`🔑 ${names[id] || keyLabel(id)} acquired!`);
    this.ui.setStatus(`🔑 ${keyLabel(id)} — find its lock`);
    this.recomputeMission();
    this.persist();
  }
  onCrystal() {
    this.inv.addCrystal();
    this.score += 100;
    this.sound.play('crystal');
    this.ui.toast(`💎 Crystal piece ${this.inv.crystals}/3`);
    this.recomputeMission();
  }
  onGem(id, label) {
    this.inv.addItem(id);
    this.score += 150;
    this.sound.play('crystal');
    this.ui.toast(`💠 ${label} found!`);
    this.recomputeMission();
  }
  onFruit() {
    this.inv.addFruit();
    this.heal(20);
    this.sound.play('fruit');
    this.ui.toast('🍎 Healing fruit! +20 HP — press Q to eat a stored fruit');
    this.refreshHUD();
  }
  heal(n) {
    this.health = Math.min(100, this.health + n);
    this.refreshHUD();
  }
  damage(n) {
    if (this.state !== 'playing') return;
    this.health -= n;
    if (this.hurtTimer === undefined) this.hurtTimer = 0;
    if (this.hurtTimer <= 0) { this.sound.play('hurt'); this.hurtTimer = 0.9; }
    if (this.health <= 0) {
      this.health = 100;
      this.score = Math.max(0, this.score - 50);
      this.body.pos.copy(this.lastSafePos || this.level.spawn);
      this.body.vel.set(0, 0, 0);
      this.ui.toast('💫 You blacked out and dragged yourself to safety… (-50 score)');
      this.sound.play('hurt');
    }
    this.refreshHUD();
  }

  openSymbol(cfg, cb) {
    if (this.ui.puzzleOpen) return;
    this.sound.play('click');
    this.ui.openSymbolPuzzle(cfg, cb, (n) => this.sound.play(n));
  }
  openDial(cfg, cb) {
    if (this.ui.puzzleOpen) return;
    this.sound.play('click');
    this.ui.openDialPuzzle(cfg, cb, (n) => this.sound.play(n));
  }

  /* ================= level complete / victory ================= */
  finishLevel() {
    if (this.state !== 'playing' && this.state !== 'cinematic') return;
    const id = this.levelId;
    this.score += 250 + Math.round(this.health);
    this.save.completed[id - 1] = true;
    if (id < 4) this.save.unlocked[id] = true;
    this.save.hasSave = true;
    this.persist();
    this.sound.play('mission');
    this.ui.setStatus('🏁 Level complete!');
    if (id >= 4) { this.showVictory(); return; }
    this.state = 'levelComplete';
    this.ui.hide('touch-ui');
    $('complete-title').textContent = `Level ${id} Complete! 🎉`;
    $('complete-stats').innerHTML =
      `${LEVELS[id - 1].name} cleared!<br>⭐ Score: <b>${this.score}</b> · 🪙 Coins this level: <b>${this.inv.levelCoins}</b><br>` +
      (id < 4 ? `🔓 Level ${id + 1} — ${LEVELS[id].name} unlocked!` : '');
    $('btn-next-level').textContent = `Next: ${LEVELS[id].name} ▶`;
    this.ui.show('level-complete');
  }

  startTreasureVictory(chest, pos, light) {
    this.treasureChest = { group: chest, pos: pos.clone(), light };
    this.state = 'treasureCine';
    this.treasureCineT = 0;
    this.sound.play('chest');
    this.animator.playVictory();
    document.body.classList.add('cinematic');
    this.ui.toast('🏆 THE LOST TREASURE CHEST OPENS…', 3000);
  }

  showVictory() {
    document.body.classList.remove('cinematic');
    this.state = 'victory';
    this.score += 1000;
    this.save.completed[3] = true;
    this.save.unlocked = [true, true, true, true];
    this.save.hasSave = true;
    this.persist();
    this.sound.play('victory');
    this.animator.playVictory();
    const completion = Math.round(
      (this.save.completed.filter(Boolean).length / 4) * 60 +
      Math.min(1, this.save.totalCoins / TOTAL_COINS_POSSIBLE) * 40,
    );
    $('victory-stats').innerHTML = `
      <div class="vstat"><b>${this.score}</b><span>FINAL SCORE</span></div>
      <div class="vstat"><b>${this.save.totalCoins}</b><span>COINS COLLECTED</span></div>
      <div class="vstat"><b>${this.save.completed.filter(Boolean).length} / 4</b><span>LEVELS COMPLETED</span></div>
      <div class="vstat"><b>${completion}%</b><span>COMPLETION</span></div>`;
    this.ui.hide('touch-ui');
    this.ui.hide('hud');
    this.ui.show('victory');
    this.burstTimer = 0;
  }

  /* ================= HUD ================= */
  refreshHUD() {
    this.ui.updateHUD({
      health: this.health,
      score: this.score,
      inv: this.inv,
      levelShort: this.level ? LEVELS[this.levelId - 1].short : '',
      missionText: this.mission.text,
      missionProgress: this.mission.progress || '',
    });
  }

  /* ================= main loop ================= */
  update(dt, t) {
    this.hurtTimer = Math.max(0, (this.hurtTimer || 0) - dt);
    if (this.state === 'playing' || this.state === 'cinematic') this.governPerformance(dt);
    const inGame = ['playing', 'cinematic', 'levelComplete', 'victory', 'treasureCine'].includes(this.state);

    // Level world animation always runs (menu backdrop too), paused excepted
    if (this.level && this.state !== 'paused') {
      this.level.update(t, dt, this.body.pos, this.api);
    }
    // Doors ease open/closed
    if (this.level?.doors) {
      for (const d of this.level.doors) {
        if (d.openT !== d.target) {
          const dir = Math.sign(d.target - d.openT);
          d.openT = THREE.MathUtils.clamp(d.openT + dir * dt * 0.55, 0, 1);
          if (d.pivot) d.pivot.rotation.y = -d.openT * 1.85;
        }
        if (d.collider) d.collider.disabled = d.openT > 0.55;
      }
    }
    // Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      if (!updateBurst(this.bursts[i], dt)) {
        this.scene.remove(this.bursts[i]);
        this.bursts.splice(i, 1);
      }
    }

    if (this.state === 'menu') {
      this.updateMenuCamera(t);
      this.animator.update(dt, { speed: 0, grounded: true, vy: 0 });
      this.playerGroup.position.copy(this.body.pos);
      this.playerGroup.rotation.y = this.body.yaw;
      return;
    }
    if (this.state === 'boot' || this.state === 'paused') return;

    if (this.state === 'cinematic') {
      this.updateCinematic(dt, t);
      this.animator.update(dt, { speed: 0, grounded: true, vy: 0 });
      this.playerGroup.position.copy(this.body.pos);
      this.playerGroup.rotation.y = this.body.yaw;
      return;
    }

    if (this.state === 'treasureCine') {
      this.treasureCineT += dt;
      const a = t * 0.45;
      const center = this.treasureChest.pos;
      this.camera.position.set(center.x + Math.cos(a) * 7.5, center.y + 3.2 + Math.sin(t * 0.7) * 0.6, center.z + Math.sin(a) * 7.5);
      this.camera.lookAt(center.x, center.y + 1.2, center.z);
      this.animator.update(dt, { speed: 0, grounded: true, vy: 0 });
      this.playerGroup.position.copy(this.body.pos);
      // Face the chest
      this.playerGroup.rotation.y = Math.atan2(center.x - this.body.pos.x, center.z - this.body.pos.z);
      if (this.treasureCineT > 0.5 && Math.random() < dt * 2.2) {
        this.spawnBurst(new THREE.Vector3(center.x + rand(-2, 2), center.y + 1.6, center.z + rand(-1.5, 1.5)), 0xffd97a);
      }
      if (this.treasureCineT > 2.8) this.showVictory();
      return;
    }

    if (this.state === 'victory') {
      this.animator.update(dt, { speed: 0, grounded: true, vy: 0 });
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstTimer = 0.55;
        const c = this.treasureChest?.pos || this.body.pos;
        this.spawnBurst(new THREE.Vector3(c.x + (Math.random() - 0.5) * 7, c.y + 1.8, c.z + (Math.random() - 0.5) * 5),
          [0xffd97a, 0x6ee7b7, 0xf9a8d4][Math.floor(Math.random() * 3)]);
      }
      return;
    }

    if (this.state === 'levelComplete') {
      this.animator.update(dt, { speed: 0, grounded: true, vy: 0 });
      return;
    }

    /* ---- playing ---- */
    const puzzleOpen = this.ui.puzzleOpen;

    // ESC / pause handling
    if (this.controls.consumePause()) {
      if (puzzleOpen) this.ui.closePuzzle();
      else this.pauseGame();
      return;
    }
    if (puzzleOpen) {
      // World keeps living behind the puzzle; player frozen.
      this.animator.update(dt, { speed: 0, grounded: this.body.grounded, vy: this.body.vel.y });
      this.playerGroup.position.copy(this.body.pos);
      this.playerGroup.rotation.y = this.body.yaw;
      this.cam.update(this.body.pos, dt, (x, z) => this.groundForCamera(x, z), this.settings.reduceMotion);
      return;
    }

    // Heal with stored fruit (Q)
    if (this.controls.consumeHeal()) {
      if (this.inv.useFruit()) { this.heal(35); this.sound.play('fruit'); this.ui.toast('🍎 Yummy! +35 HP'); this.refreshHUD(); }
      else this.ui.toast('No stored fruit — pick a 🍎 healing fruit first!');
    }

    // Movement input (camera-relative)
    const mx = this.controls.moveX, mz = this.controls.moveZ;
    const yaw = this.cam.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);   // forward (away from camera)
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);    // right
    let dx = fx * -mz + rx * mx;
    let dz = fz * -mz + rz * mx;
    const dlen = Math.hypot(dx, dz);
    if (dlen > 1) { dx /= dlen; dz /= dlen; }
    const wantRun = this.controls.running;
    const speed = dlen > 0.05 ? (wantRun ? RUN_SPEED : WALK_SPEED) * Math.min(1, dlen) : 0;
    const moveDir = new THREE.Vector3(dx, 0, dz);
    const wantJump = this.controls.consumeJump();

    const events = stepBody(this.body, moveDir, speed, dt, this.level, wantJump);
    if (events.jumped) this.sound.play('jump');
    if (events.landed) { this.animator.triggerLand(); this.sound.play('land'); }
    this.body.vy = this.body.vel.y;

    // Safe-position tracking + kill plane
    if (this.body.grounded && this.body.pos.y > -1) {
      let inHazard = false;
      for (const hz of this.level.hazards || []) {
        if (dist2D(this.body.pos, hz) < hz.r) { inHazard = true; break; }
      }
      if (!inHazard) this.lastSafePos.copy(this.body.pos);
    }
    if (this.level.killY !== undefined && this.body.pos.y < this.level.killY) {
      this.damage(15);
      this.body.pos.copy(this.lastSafePos);
      this.body.vel.set(0, 0, 0);
      this.ui.toast('🕳️ You scrambled out of the chasm!');
    }
    // Hazard damage-over-time
    for (const hz of this.level.hazards || []) {
      if (this.body.grounded && dist2D(this.body.pos, hz) < hz.r) {
        this.hurtSfxTimer -= dt;
        this.damage(hz.dps * dt);
        this.ui.setStatus(hz.label || '⚠️ Dangerous ground!');
      }
    }

    // Player transform + animation
    this.playerGroup.position.copy(this.body.pos);
    this.playerGroup.rotation.y = this.body.yaw;
    this.animator.update(dt, { speed: this.body.speed, grounded: this.body.grounded, vy: this.body.vel.y });

    // Interactables prompt + use
    this.updateInteract();

    // Collectibles
    this.updateCollectibles(t, dt);

    // Exit check
    const exit = this.level.exit;
    if (exit && exit.ready() && dist2D(this.body.pos, exit.pos) < exit.radius) {
      this.finishLevel();
      if (this.state === 'levelComplete') return;
    }

    // Camera follow
    this.cam.update(this.body.pos, dt, (x, z) => this.groundForCamera(x, z), this.settings.reduceMotion);

    // HUD / minimap / autosave tick
    this.body.pos._yaw = this.body.yaw;
    this.ui.drawMinimap(this.level, this.body.pos, performance.now());
    this.saveTimer += dt;
    if (this.saveTimer > 6) {
      this.saveTimer = 0;
      this.save.stats.playSeconds += 6;
      this.persist();
    }
    void inGame;
  }

  updateMenuCamera(t) {
    const a = t * 0.07;
    const cx = Math.cos(a) * 30, cz = -4 + Math.sin(a) * 30;
    const cy = 11 + Math.sin(t * 0.13) * 1.6;
    this.camera.position.lerp(new THREE.Vector3(cx, Math.max(cy, this.groundForCamera(cx, cz) + 2), cz), 0.04);
    this.camera.lookAt(0, 2.5, -4);
  }

  nearestInteractive() {
    let best = null, bestD = Infinity;
    for (const it of this.level.interactives || []) {
      const p = it.pos;
      const d = Math.hypot(this.body.pos.x - p.x, this.body.pos.z - p.z);
      const dy = Math.abs((this.body.pos.y + 1.2) - p.y);
      if (d < it.radius && dy < 3.2 && d < bestD) { best = it; bestD = d; }
    }
    return best;
  }

  updateInteract() {
    const it = this.nearestInteractive();
    let prompt = null;
    if (it) {
      try { prompt = it.prompt?.(this.api) ?? null; } catch { prompt = null; }
    }
    this.ui.setPrompt(prompt);
    if (this.controls.consumeInteract() && it) {
      this.animator.playInteract();
      it.onUse(this.api);
      this.refreshHUD();
      this.persist();
    }
  }

  updateCollectibles(t, dt) {
    for (const c of this.level.collectibles) {
      if (c.taken) continue;
      // Idle spin/bob for coins & gems (keys are animated by their levels)
      if (c.type === 'coin' || c.type === 'gem') {
        c.mesh.rotation.y += dt * 2.4;
        c.mesh.position.y = c.pos.y + Math.sin(t * 2.2 + c.pos.x) * 0.12;
      } else if (c.type === 'crystal') {
        c.mesh.rotation.y += dt * 1.8;
        c.mesh.position.y = c.pos.y + Math.sin(t * 2 + c.pos.z) * 0.1;
      } else if (c.type === 'fruit') {
        c.mesh.rotation.y += dt * 1.2;
      }
      if (c.hiddenUntil && !c.hiddenUntil()) { c.mesh.visible = false; continue; }
      c.mesh.visible = true;
      const d = dist2D(this.body.pos, c.pos);
      const dy = Math.abs((this.body.pos.y + 1) - c.pos.y);
      const collectR = c.type.includes('key') || c.type === 'finalKey' ? 1.7 : 1.45;
      if (d < collectR && dy < 2.4) {
        c.taken = true;
        c.mesh.visible = false;
        this.spawnBurst(c.pos.clone().add(new THREE.Vector3(0, 0.3, 0)),
          c.type === 'fruit' ? 0x86efac : c.type === 'crystal' ? 0x7dd3fc : 0xffd97a);
        c.onCollect(this.api);
        this.persist();
      }
    }
  }

  spawnBurst(origin, color = 0xffd97a) {
    const b = makeBurst(origin, color, 34, 3.2);
    this.scene.add(b);
    this.bursts.push(b);
    if (this.bursts.length > 24) {
      const old = this.bursts.shift();
      this.scene.remove(old);
    }
  }

  debugCollectAll() {
    if (!this.level) return;
    for (const c of this.level.collectibles) {
      if (c.taken) continue;
      c.taken = true; c.mesh.visible = false;
      c.onCollect(this.api);
    }
    this.ui.toast('🛠 Debug: collected everything in this level');
  }

  onResize() {
    const aspect = innerWidth / innerHeight;
    this.camera.aspect = aspect;
    // Wider FOV in portrait so the explorer stays framed on phones.
    this.camera.fov = aspect < 0.8 ? 72 : aspect < 1.1 ? 66 : aspect < 1.5 ? 61 : 58;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.updateTouchUIVisibility();
  }
}

function rand(a, b) { return a + Math.random() * (b - a); }
export { PLAYER_RADIUS };
