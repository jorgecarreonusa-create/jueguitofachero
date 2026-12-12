// Núcleo del juego: arranque, menús, sesión (solo/en línea), guardado y modos.
import * as THREE from 'three';
import { Audio } from '../core/audio.js';
import { Input } from '../core/input.js';
import { Session } from '../core/session.js';
import { UI } from '../ui/ui.js';
import { h, isIOS } from '../core/util.js';
import * as store from '../core/storage.js';
import { createWorld, encodeWorld } from '../../shared/state.js';
import { Atlas, makeWaterTexture } from '../world/textures.js';
import { Island } from './island.js';
import { Screens } from '../ui/screens.js';
import { levelFromXp, ACHIEVEMENTS, questsFor } from './progression.js';
import { dayKey } from '../../shared/rng.js';
import '../minigames/index.js';
import { MODES } from '../minigames/registry.js';

const QUALITY = {
  baja: { pr: 1, fogFar: 85, particles: 0.4, aa: false, label: 'Baja' },
  media: { pr: 1.4, fogFar: 115, particles: 0.7, aa: false, label: 'Media' },
  alta: { pr: 2, fogFar: 150, particles: 1, aa: true, label: 'Alta' },
};

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.uiRoot = document.getElementById('ui');
    this.profile = store.loadProfile();
    const q = this.profile?.settings.quality || 'auto';
    this.qualityKey = q === 'auto' ? this.guessQuality() : q;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: QUALITY[this.qualityKey].aa, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0xffe8f3, 1);
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.08, 800);
    this.audio = new Audio();
    this.ui = new UI(this.uiRoot, this.audio);
    this.input = new Input(this.uiRoot);
    this.input.setJoyVisible(false);
    this.session = new Session();
    this.screens = new Screens(this);
    this.island = null;
    this.mode = null;
    this.dirty = false;
    this.lastSave = 0;
    this.fpsAcc = [];
    this.autoQualityChecked = false;
    this.timer = new THREE.Timer();
    this.timer.connect?.(document); // ignora el tiempo con la pestaña oculta
    this.applyQuality();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
    this.resize();
    this.wireSession();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.saveNow();
    });
    window.addEventListener('pagehide', () => this.saveNow());
    window.__isla = this; // útil para pruebas automáticas
    this.modes = MODES;
  }

  guessQuality() {
    const mem = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIOS();
    if (!mobile) return 'alta';
    if (mem <= 3 || cores <= 4) return 'baja';
    return 'media';
  }

  get quality() {
    return QUALITY[this.qualityKey];
  }

  applyQuality() {
    const q = QUALITY[this.qualityKey];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    this.island?.applyQuality(q);
    this.resize();
  }

  setQuality(key) {
    this.profile.settings.quality = key;
    this.qualityKey = key === 'auto' ? this.guessQuality() : key;
    this.applyQuality();
    this.saveProfile();
  }

  resize() {
    const w = window.innerWidth, hgt = window.innerHeight;
    this.renderer.setSize(w, hgt, false);
    this.camera.aspect = w / hgt;
    this.camera.updateProjectionMatrix();
    if (this.mode?.camera) {
      this.mode.camera.aspect = w / hgt;
      this.mode.camera.updateProjectionMatrix();
    }
    this.input.showJoyHint(this.input.joyVisible !== false);
  }

  setBootMsg(t) {
    const el = document.getElementById('boot-msg');
    if (el) el.textContent = t;
  }

  async boot() {
    this.setBootMsg('Pintando texturas pastel…');
    await new Promise((r) => setTimeout(r, 30));
    this.atlas = new Atlas();
    this.waterTex = makeWaterTexture();
    this.world = store.loadWorld();
    store.requestPersist();
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !location.hostname.match(/^(localhost|127\.)/)) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const boot = document.getElementById('boot');
    boot.classList.add('fade-out');
    setTimeout(() => boot.remove(), 600);
    if (this.profile) this.applySettings();
    this.renderer.setAnimationLoop((t) => this.frame(t));
    if (!this.profile) this.screens.who();
    else this.screens.main();
    this.audio.music('menu');
  }

  applySettings() {
    const s = this.profile.settings;
    this.audio.setVolumes(s.music, s.sfx);
    this.input.sens = s.sens;
    this.input.invertY = s.invertY;
  }

  createProfile(who, name) {
    this.profile = store.defaultProfile(who, name);
    this.saveProfile();
    this.applySettings();
  }

  saveProfile() {
    if (this.profile) store.saveProfile(this.profile);
  }

  ensureWorld() {
    if (!this.world) {
      this.world = createWorld();
      store.saveWorld(this.world);
    }
    return this.world;
  }

  markDirty() {
    this.dirty = true;
  }

  saveNow() {
    if (this.world && (this.dirty || this.session.mode !== 'none')) {
      store.saveWorld(this.world);
      this.dirty = false;
    }
    this.saveProfile();
    this.lastSave = performance.now();
  }

  // Si una copia más nueva de la isla reemplaza la mía, reenvía lo que escribí
  // yo sin conexión (notitas, frasco y regalos) para que no se pierda.
  rescueMine(old, w) {
    const me = this.profile.clientId;
    const od = old.data || {}, nd = w.data || {};
    const has = (arr, id) => (arr || []).some((x) => x.id === id);
    const cutoff = (nd.notes || []).length >= 40 ? Math.min(...nd.notes.map((x) => x.ts || 0)) : 0;
    const ops = [];
    for (const n of od.notes || []) {
      if (n.by !== me || n.jar || n.gift || (n.ts || 0) < cutoff || has(nd.notes, n.id)) continue;
      ops.push({ t: 'note', id: n.id, from: n.from, by: me, text: n.text });
    }
    for (const n of od.jar || []) {
      if (n.by !== me || has(nd.jar, n.id) || has(nd.notes, 'f-' + n.id)) continue;
      ops.push({ t: 'jarAdd', id: n.id, from: n.from, by: me, text: n.text });
    }
    for (const gf of od.gifts || []) {
      if (gf.by !== me || has(nd.gifts, gf.id) || has(nd.notes, 'g-' + gf.id)) continue;
      ops.push({ t: 'gift', id: gf.id, from: gf.from, by: me, item: gf.item, n: gf.n, text: gf.text });
    }
    if (ops.length) setTimeout(() => ops.forEach((op) => this.session.sendOp(op)), 600);
  }

  // ---------- Sesión ----------
  wireSession() {
    const s = this.session;
    s.on('op', (op, mine, ts) => {
      this.dirty = true;
      this.island?.onOp(op, mine, ts);
      this.mode?.onOp?.(op, mine);
    });
    s.on('snap', (w, old) => {
      if (old && w !== old && (old.worldId !== w.worldId || old.updatedAt > w.updatedAt)) {
        store.backupWorld(old);
        if (old.worldId !== w.worldId && this.island) this.ui.toast('Se cargó la isla compartida (tu copia anterior quedó respaldada)', '', 4200);
      }
      this.world = w;
      store.saveWorld(w);
      this.island?.setWorld(w);
      if (old && w !== old && old.worldId === w.worldId) this.rescueMine(old, w);
    });
    s.on('synced', () => {
      if (this.pendingEnter && this.session.mode === 'online') {
        this.enterIsland();
        if (this.createdRoom) {
          this.createdRoom = false;
          setTimeout(() => this.island?.showRoomCode(true), 400);
        }
      }
    });
    s.on('members', (members, host) => {
      this.island?.onMembers(members, host);
      this.mode?.onMembers?.(members, host);
    });
    s.on('st', (from, st) => this.island?.onRemoteState(from, st));
    s.on('rl', (from, d) => this.onRelay(from, d));
    s.on('left', (id) => {
      this.island?.onLeft(id);
      this.mode?.onLeft?.(id);
    });
    s.on('status', (st) => {
      this.screens.onStatus(st);
      this.island?.hud?.setStatus(st);
    });
    s.on('roomSaved', () => this.saveProfile());
    s.on('room', () => this.screens.onRoom?.());
    s.on('error', (e) => {
      this.ui.toast(e.msg || 'Ups, algo falló', '', 4000);
      if (e.code === 'noRoom' || e.code === 'full') {
        if (e.code === 'noRoom' && this.profile.lastRoom) this.profile.lastRoom = null;
        this.saveProfile();
        this.leaveToMenu(false);
      }
    });
  }

  onRelay(from, d) {
    if (!d || typeof d.k !== 'string') return;
    // mensajes del minijuego en curso
    if (d.k === 'mg' || d.k === 'mgEnd') {
      this.mode?.onRelay?.(from, d);
      return;
    }
    // invitaciones, emotes y lo demás de la isla
    this.island?.onRelay(from, d);
  }

  startSolo() {
    this.ensureWorld();
    this.session.startSolo(this.world, this.profile);
    this.enterIsland();
  }

  startOnline(create, code) {
    this.ensureWorld();
    this.pendingEnter = true;
    this.createdRoom = !!create;
    this.screens.connecting();
    this.session.startOnline({ create, code, world: this.world, profile: this.profile });
  }

  enterIsland() {
    this.pendingEnter = false;
    this.ui.clearScreen();
    if (this.island) {
      this.island.dispose();
      this.island = null;
    }
    this.island = new Island(this);
    this.island.applyQuality(this.quality);
    this.input.setJoyVisible(true);
    this.island.start();
  }

  leaveToMenu(stopSession = true) {
    this.saveNow();
    if (this.mode) this.endMode();
    if (stopSession) this.session.stop();
    else this.session.stop();
    this.ui.closeAll();
    if (this.island) {
      this.island.dispose();
      this.island = null;
    }
    this.input.setJoyVisible(false);
    this.screens.main();
    this.audio.music('menu');
  }

  // ---------- Modos (minijuegos) ----------
  startMode(ModeClass, opts = {}) {
    if (this.mode) this.endMode();
    this.ui.closeAll();
    this.input.reset();
    this.island?.pause(ModeClass);
    try {
      this.mode = new ModeClass(this, opts);
      this.pendingMode = null;
      document.body.classList.add('in-mode');
    } catch (e) {
      console.error(e);
      try {
        this.pendingMode?.dispose();
      } catch {}
      this.pendingMode = null;
      this.mode = null;
      this.input.setJoyVisible(!!this.island);
      this.input.lookEnabled = true;
      this.island?.resume(null);
      this.ui.toast('Ups, no se pudo abrir el minijuego');
      return;
    }
    this.resize();
  }

  // Reemplaza la isla (importar respaldo, restaurar copia o isla nueva).
  importWorld(world, profile, fresh = false) {
    const old = this.world;
    if (old && old !== world) store.backupWorld(old);
    world.updatedAt = Math.max(Date.now(), this.session.now(), (old?.updatedAt || 0) + 1) + 2000;
    if (profile && typeof profile === 'object' && !fresh) {
      const p = this.profile;
      for (const k of ['inv', 'hotbar', 'xp', 'look', 'pet', 'emotes', 'seen']) if (profile[k] !== undefined) p[k] = profile[k];
      this.saveProfile();
    }
    this.world = world;
    store.saveWorld(world);
    this.session.world = world;
    if (this.session.isOnline) this.session.raw({ t: 'upload', world: encodeWorld(world) });
    if (this.island) {
      this.island.setWorld(world);
      if (profile) {
        this.island.applyLook();
        this.island.applyPet();
      }
    }
    this.ui.toast(fresh ? '🌱 ¡Isla nueva lista!' : '💾 Isla cargada', 'mint', 2600);
  }

  endMode(result) {
    const m = this.mode;
    if (!m) return;
    this.mode = null;
    document.body.classList.remove('in-mode');
    try {
      m.dispose();
    } catch (e) {
      console.error(e);
    }
    this.input.reset();
    this.input.lookEnabled = true;
    this.island?.resume(result);
    this.resize();
  }

  // ---------- Progreso ----------
  addStars(n, why = '') {
    if (!n) return;
    this.session.sendOp({ t: 'stars', n: Math.round(n), why });
    this.addXp(Math.round(n));
  }
  addXp(n) {
    const before = levelFromXp(this.profile.xp);
    this.profile.xp += n;
    const after = levelFromXp(this.profile.xp);
    if (after > before) {
      this.ui.banner(`¡Nivel ${after}!`, 2200, `${this.profile.name} subió de nivel`);
      this.audio.sfx('levelup');
    }
  }
  stat(k, n = 1) {
    this.session.sendOp({ t: 'stat', k, n });
  }
  record(k, v, low = false) {
    this.session.sendOp({ t: 'rec', k, v, low });
  }
  album(id) {
    if (!this.world.data.album[id]) this.session.sendOp({ t: 'album', id });
  }

  // El anfitrión revisa logros y misiones (para no duplicar)
  checkProgress() {
    if (!this.world || !this.session.isHost()) return;
    const d = this.world.data;
    for (const a of ACHIEVEMENTS) {
      if (!d.ach[a.id] && a.test(d)) this.session.sendOp({ t: 'ach', id: a.id, stars: a.stars });
    }
    const q = questsFor();
    if (d.quests.day !== q.day || d.quests.week !== q.week) this.session.sendOp({ t: 'qroll', day: q.day, week: q.week });
    const today = dayKey();
    const together = this.session.isOnline && this.session.partnerOnline();
    if (!d.days[today] || (together && !d.together[today])) this.session.sendOp({ t: 'day', day: today, together });
  }

  // ---------- Bucle ----------
  frame(time) {
    this.timer.update(time);
    let dt = this.timer.getDelta();
    if (dt > 0.1) dt = 0.1;
    this.fps(dt);
    try {
      if (this.mode) {
        if (this.mode.usesIsland && this.island) this.island.update(dt, this.mode);
        this.mode.update(dt);
        const sc = this.mode.scene || this.island?.scene;
        const cam = this.mode.camera || this.camera;
        if (sc) this.renderer.render(sc, cam);
      } else if (this.island) {
        this.island.update(dt);
        this.renderer.render(this.island.scene, this.camera);
      } else {
        this.screens.renderBackdrop?.(dt);
      }
    } catch (e) {
      console.error(e);
    }
    this.input.endFrame();
    if (performance.now() - this.lastSave > 8000 && (this.dirty || this.profileDirty)) {
      this.profileDirty = false;
      this.saveNow();
    }
  }

  fps(dt) {
    if (!this.island || this.autoQualityChecked || this.profile?.settings.quality !== 'auto') return;
    this.fpsAcc.push(dt);
    if (this.fpsAcc.length < 30) return;
    if (this.fpsAcc.length === 30) {
      this.fpsAcc = [dt]; // descarta el arranque
      this.fpsWarm = true;
      return;
    }
    if (this.fpsAcc.length >= 180) {
      const avg = this.fpsAcc.reduce((a, b) => a + b, 0) / this.fpsAcc.length;
      const fps = 1 / avg;
      this.autoQualityChecked = true;
      if (fps < 40 && this.qualityKey !== 'baja') {
        this.qualityKey = this.qualityKey === 'alta' ? 'media' : 'baja';
        this.applyQuality();
        this.ui.toast(`Calidad ajustada a ${this.quality.label} para ir más fluido`);
      }
    }
  }
}
