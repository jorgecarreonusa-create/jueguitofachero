// La isla principal: mundo de bloques, jugador, pareja, construir, interactuar,
// día/noche, eventos, foto y el rincón especial.
import * as THREE from 'three';
import { WORLD_X, WORLD_Y, WORLD_Z, SPAWN, HEART, POS_HZ, isProtected, STATIONS } from '../../shared/constants.js';
import { BLOCKS, ID, isModel } from '../../shared/blocks.js';
import { VoxelWorld } from '../world/voxel.js';
import { Sky } from '../world/sky.js';
import { Decor } from '../world/decor.js';
import { Stations } from '../world/stations.js';
import { WoodenHeart, HEART_POS, HEART_SEAT, HEART_WORDS, HEART_HALF_DEPTH, HEART_HALF_WIDTH } from '../world/heart.js';
import { Particles } from '../world/particles.js';
import { furnitureGeometry, toonVC } from '../world/models.js';
import { PlayerController } from '../player/controller.js';
import { Avatar, blobShadow } from '../player/avatar.js';
import { Pet } from '../player/pet.js';
import { CameraRig } from '../player/camera.js';
import { RemotePlayer } from '../player/remote.js';
import { Hud } from '../ui/hud.js';
import * as P from '../ui/panels.js';
import { h, fmtTime, damp, dampAngle } from '../core/util.js';
import { HeartMoment } from './heartscene.js';
import { Celebrations } from './celebrations.js';
import { capturePhoto, showPhoto } from './photo.js';
import { IslandEvents } from './events.js';
import { Invites } from './invites.js';
import { Tutorial } from './tutorial.js';
import { dayKey } from '../../shared/rng.js';
import { FIRST_KISS } from './love.js';

const REACH = 6.2;
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();

// Iconos de muebles (se dibujan una vez con el mismo renderer y se guardan).
const modelIcons = new Map();
function modelIcon(renderer, id) {
  if (modelIcons.has(id)) return modelIcons.get(id);
  const b = BLOCKS[id];
  const geo = furnitureGeometry(b.key);
  let url = '';
  if (geo) {
    const size = 96;
    const rt = new THREE.WebGLRenderTarget(size, size);
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0xffd6e8, 1.7));
    const dl = new THREE.DirectionalLight(0xffffff, 1.5);
    dl.position.set(2, 4, 3);
    sc.add(dl);
    const mesh = new THREE.Mesh(geo, toonVC());
    sc.add(mesh);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const c = bb.getCenter(new THREE.Vector3());
    const s = bb.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    cam.position.set(c.x + r * 1.55, c.y + r * 1.25, c.z + r * 1.9);
    cam.lookAt(c);
    const prevTarget = renderer.getRenderTarget();
    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(sc, cam);
    const buf = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevColor, prevAlpha);
    rt.dispose();
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(img, 0, 0);
    url = cv.toDataURL();
  }
  modelIcons.set(id, url);
  return url;
}

export class Island {
  constructor(game) {
    this.game = game;
    const g = game;
    const w = g.world;
    this.scene = new THREE.Scene();
    this.voxel = new VoxelWorld({
      X: WORLD_X, Y: WORLD_Y, Z: WORLD_Z, blocks: w.blocks, meta: w.meta, atlas: g.atlas, waterTex: g.waterTex, scene: this.scene,
      extraLights: [{ x: HEART.x, y: HEART.y + 1, z: HEART.z, level: 12 }],
    });
    this.sky = new Sky(this.scene, { center: new THREE.Vector3(WORLD_X / 2, 0, WORLD_Z / 2), seaY: -14 });
    this.mainVoxel = this.voxel; // la isla de verdad (this.voxel cambia en expediciones)
    this.away = null; // mundo aparte activo: { voxel, key, respawn }
    this.decor = new Decor(this.scene, this.voxel, w.data);
    this.stations = new Stations(this.scene);
    this.heart = new WoodenHeart(this.scene);
    this.particles = new Particles(this.scene, g.quality.particles);
    this.ctrl = new PlayerController(this.voxel);
    this.avatar = new Avatar(g.profile.look, g.profile.name);
    this.scene.add(this.avatar.root);
    this.shadow = blobShadow(0.9);
    this.scene.add(this.shadow);
    this.pet = new Pet(g.profile.pet, this.scene);
    this.rig = new CameraRig(g.camera);
    this.rig.mode = g.profile.settings.camera === 'first' ? 'first' : 'third';
    this.remotes = new Map();
    this.sel = 0;
    this.cine = null;
    this.paused = false;
    this.sitting = null;
    this.photoUI = null;
    this.portraitOn = false;
    this.emoteIdx = 0;
    this.lastEmote = '';
    this.tool = '';
    this.dizzy = false;
    this.timers = { st: 0, hud: 0, prog: 2, inter: 0, step: 0, act: 0, alt: 0, heart: 0, host: 20, water: 0, stKeep: 0 };
    this.lastStKey = '';
    this.target = null;
    this.wasNight = null;
    this.started = false;
    this.knownOnline = new Map();

    // resaltado del bloque apuntado y "fantasma" para colocar
    this.hl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0x5a4668, transparent: true, opacity: 0.6 }));
    this.hl.visible = false;
    this.scene.add(this.hl);
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
    this.ghost.visible = false;
    this.scene.add(this.ghost);

    this.hud = new Hud(this);
    this.events = new IslandEvents(this);
    this.celebrations = new Celebrations(this);
    this.invites = new Invites(this);
    this.fpsEl = null;

    const inp = g.input;
    this.unsub = [
      inp.on('tap', (e) => this.onTap(e)),
      inp.on('slot', (i) => this.selectSlot(i)),
      inp.on('wheel', (d) => this.selectSlot((this.sel + d + 7) % 7)),
      inp.on('press', (name) => this.onPress(name)),
    ];

    // aparecer
    const lp = g.profile.lastPos;
    if (lp && lp.w === w.worldId && Number.isFinite(lp.x) && lp.y > 0) this.ctrl.teleport(lp.x, lp.y, lp.z);
    else this.spawn();
    this.unstuck();
    this.rig.yaw = 0;
    if (g.session.isOnline) for (const m of g.session.members) if (m.id !== g.session.myId) this.ensureRemote(m);
  }

  get world() {
    return this.game.world;
  }
  get data() {
    return this.game.world.data;
  }

  spawn() {
    const x = SPAWN.x + (Math.random() - 0.5) * 2, z = SPAWN.z + (Math.random() - 0.5) * 2;
    const gy = this.voxel.groundBelow(x, WORLD_Y - 1, z);
    this.ctrl.teleport(x, gy > 0 ? gy : SPAWN.y, z);
  }

  unstuck() {
    let n = 0;
    while (this.ctrl.collides(this.ctrl.pos.x, this.ctrl.pos.y, this.ctrl.pos.z) && n++ < WORLD_Y) this.ctrl.pos.y = Math.floor(this.ctrl.pos.y) + 1;
    this.ctrl.renderY = this.ctrl.pos.y;
  }

  start() {
    const g = this.game;
    this.voxel.rebuildAll();
    this.started = true;
    this.applyCameraMode();
    g.audio.music(this.isNight() ? 'night' : 'day');
    const d = this.data;
    const name = g.profile.name;
    g.ui.toast(g.session.isOnline ? `¡Bienvenid@ a su isla, ${name}! 💞` : `¡Hola, ${name}! Tu isla te esperaba ☁️`, 'pink', 3000);
    const gifts = (d.gifts || []).filter((x) => x.by !== g.profile.clientId).length;
    const unread = this.unreadNotes() - gifts;
    if (gifts) setTimeout(() => g.ui.toast(`🎁 ¡Tienes ${gifts > 1 ? gifts + ' regalos' : 'un regalo'} en el buzón!`, 'pink', 4200), 1800);
    else if (unread) setTimeout(() => g.ui.toast(`💌 Tienes ${unread} notita${unread > 1 ? 's' : ''} nueva${unread > 1 ? 's' : ''} en el buzón`, 'pink', 4000), 1800);
    setTimeout(() => this.started && this.checkJar(), 6500);
    if (!g.profile.tutorial.done) this.tutorial = new Tutorial(this);
    g.checkProgress();
    if (d.streak.count >= 3 && !d.album['pa:racha']) g.album('pa:racha');
    if (this.celebrations.day) setTimeout(() => this.started && this.celebrations.greet(), 2600);
    this.hud.update();
    this.sendState(true);
  }

  // ---------- reloj de la isla ----------
  cycle() {
    const s = this.data.settings;
    const dayMs = s.dayMin * 60000, nightMs = s.nightMin * 60000;
    const total = dayMs + nightMs;
    const t = this.game.session.now() % total;
    return { phase: t / total, dayFrac: dayMs / total, night: t >= dayMs, left: t >= dayMs ? total - t : dayMs - t };
  }
  isNight() {
    return this.cycle().night;
  }
  timeLabel() {
    const c = this.cycle();
    return `${c.night ? '🌙' : '☀️'} ${fmtTime(c.left / 1000)}`;
  }

  // ---------- entrada ----------
  onPress(name) {
    const g = this.game;
    if (this.paused || this.cine || g.mode) return;
    if (name === 'interact') this.interact();
    else if (name === 'camera') this.toggleCamera();
    else if (name === 'emote') this.hud.toggleEmotes();
    else if (name === 'menu') {
      if (this.photoUI) this.closePhotoMode();
      else if (g.ui.modalOpen) g.ui.modals.at(-1)?.close();
      else this.openPanel('menu');
    }
  }

  onTap(e) {
    const g = this.game;
    if (this.paused || this.cine || this.photoUI || this.portraitOn || g.ui.modalOpen || this.sitting) return;
    if (g.mode && g.mode.onTap) return; // el minijuego lo maneja
    if (this.hud.emoteWheel) {
      this.hud.toggleEmotes();
      return;
    }
    ndc.set((e.x / window.innerWidth) * 2 - 1, -(e.y / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, g.camera);
    const hit = this.pick(ray.ray.origin, ray.ray.direction);
    if (!hit) return;
    this.useTool(e.button === 2, hit);
  }

  pick(origin, dir) {
    const max = this.rig.mode === 'first' ? REACH : this.rig.curDist + REACH + 1;
    const hit = this.voxel.raycast(origin, dir, max);
    if (!hit) return null;
    const p = this.ctrl.pos;
    const dx = hit.x + 0.5 - p.x, dy = hit.y + 0.5 - (p.y + 1.1), dz = hit.z + 0.5 - p.z;
    if (dx * dx + dy * dy + dz * dz > REACH * REACH) return null;
    return hit;
  }

  centerTarget() {
    const cam = this.game.camera;
    cam.getWorldDirection(tmpV);
    return this.pick(cam.position, tmpV);
  }

  // ---------- construir ----------
  useTool(forceBreak, hit) {
    if (!hit) return;
    const id = this.game.profile.hotbar[this.sel];
    if (forceBreak || !id) this.doBreak(hit);
    else this.doPlace(hit, id);
  }

  magicMsg(x, y, z) {
    const now = performance.now();
    this.particles.sparkle(x + 0.5, y + 0.6, z + 0.5, 8, '#fff1b0');
    if (now - (this.lastMagic || 0) > 2500) {
      this.lastMagic = now;
      this.game.ui.toast('✨ Este rincón es mágico: aquí no se puede construir ni romper', '', 2600);
      this.game.audio.sfx('sparkle');
    }
  }

  doBreak(hit) {
    const g = this.game;
    const { x, y, z, id } = hit;
    const b = BLOCKS[id];
    if (!b || !b.breakable || b.pass === 'water') return false;
    if (isProtected(x, y, z)) {
      this.magicMsg(x, y, z);
      return false;
    }
    if (!g.session.sendOp({ t: 'b', x, y, z, id: 0 })) return false;
    this.collectDrop(id);
    if (b.sign) g.session.sendOp({ t: 'sign', k: `${x},${y},${z}`, text: '' });
    // las plantitas de arriba se caen
    const above = this.voxel.get(x, y + 1, z);
    if (above && BLOCKS[above].pass === 'cross' && !isProtected(x, y + 1, z)) {
      if (g.session.sendOp({ t: 'b', x, y: y + 1, z, id: 0 })) this.collectDrop(above);
    }
    this.particles.blockBreak(x, y, z, b.color);
    g.audio.sfx(b.pass === 'cross' ? 'pop' : 'break');
    this.avatar.act();
    this.tutorial?.on('break', id);
    return true;
  }

  collectDrop(id) {
    const b = BLOCKS[id];
    if (!b) return;
    let drop = b.drop;
    if (b.key === 'hojas' || b.key === 'hojas_rosas' || b.key === 'hojas_lavanda') {
      if (Math.random() < 0.14) this.gain(ID.brote, 1);
      if (Math.random() < 0.5) drop = 0;
    }
    if (drop) this.gain(drop, 1);
  }

  gain(id, n = 1) {
    const g = this.game, p = g.profile;
    if (!BLOCKS[id] || n <= 0) return;
    const had = p.inv[id] > 0;
    p.inv[id] = (p.inv[id] || 0) + n;
    g.profileDirty = true;
    if (!this.data.album['b:' + id] && BLOCKS[id].key !== 'replica_corazon') g.album('b:' + id);
    if (!had && !p.hotbar.includes(id)) {
      const free = p.hotbar.findIndex((v, i) => i > 0 && (!v || !(p.inv[v] > 0)));
      if (free > 0) p.hotbar[free] = id;
    }
  }

  cellHitsBody(x, y, z, pos) {
    const W = 0.3;
    return pos.x + W > x && pos.x - W < x + 1 && pos.z + W > z && pos.z - W < z + 1 && pos.y + 1.45 > y && pos.y < y + 1;
  }

  doPlace(hit, id) {
    const g = this.game, p = g.profile;
    if (!(p.inv[id] > 0)) {
      g.ui.toast('Ya no te quedan de esos… ¡fabrica más en el Taller! 🔨', '', 2200);
      g.audio.sfx('error');
      return false;
    }
    let x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    const hb = BLOCKS[hit.id];
    if (hb.key === 'pasto_alto') {
      x = hit.x;
      y = hit.y;
      z = hit.z;
    }
    if (!this.voxel.inBounds(x, y, z)) return false;
    const cur = this.voxel.get(x, y, z);
    if (cur && cur !== ID.agua && cur !== ID.pasto_alto) return false;
    if (isProtected(x, y, z)) {
      this.magicMsg(x, y, z);
      return false;
    }
    const nb = BLOCKS[id];
    if (nb.pass === 'cross') {
      const below = BLOCKS[this.voxel.get(x, y - 1, z)];
      if (!below || !below.opaque) {
        g.ui.toast('Las plantitas necesitan tierra o pasto abajo 🌱', '', 2000);
        return false;
      }
    }
    if (nb.solid) {
      if (this.cellHitsBody(x, y, z, this.ctrl.pos)) return false;
      for (const r of this.remotes.values()) if (r.online && r.hasState && this.cellHitsBody(x, y, z, r.pos)) return false;
    }
    const r = isModel(id) ? ((Math.round(this.rig.yaw / (Math.PI / 2)) % 4) + 4) % 4 : 0;
    if (!g.session.sendOp({ t: 'b', x, y, z, id, r })) return false;
    p.inv[id] -= 1;
    g.profileDirty = true;
    g.audio.sfx('pop');
    this.particles.burst(x + 0.5, y + 0.5, z + 0.5, nb.color, 6, { speed: 1.5, life: 0.4, up: 1 });
    this.avatar.act();
    if (nb.sign) setTimeout(() => this.editSign(x, y, z), 200);
    this.tutorial?.on('place', id);
    return true;
  }

  async editSign(x, y, z) {
    const g = this.game;
    const k = `${x},${y},${z}`;
    const text = await g.ui.prompt('¿Qué dice el letrero?', { value: this.data.signs[k] || '', max: 60, placeholder: 'Casita de Sheggy y Nayo', ok: 'Escribir' });
    if (text === null) return;
    g.session.sendOp({ t: 'sign', k, text: text.trim() });
  }

  selectSlot(i) {
    if (i < 0 || i > 6) return;
    this.sel = i;
    this.game.audio.sfx('ui');
    this.hud.refreshHotbar();
  }

  assignSlot(id) {
    const p = this.game.profile;
    const j = p.hotbar.indexOf(id);
    if (id && j >= 0 && j !== this.sel) p.hotbar[j] = p.hotbar[this.sel];
    p.hotbar[this.sel] = id;
    this.game.profileDirty = true;
    this.hud.refreshHotbar();
  }

  iconFor(id) {
    if (!id) return '';
    if (isModel(id)) return modelIcon(this.game.renderer, id);
    return this.game.atlas.blockIcon(id);
  }

  craft(r) {
    const g = this.game, p = g.profile;
    if (!r.need.every(([id, n]) => (p.inv[id] || 0) >= n)) {
      g.audio.sfx('error');
      return;
    }
    for (const [id, n] of r.need) p.inv[id] -= n;
    this.gain(r.out, r.n);
    g.stat('crafted', 1);
    g.audio.sfx('ding');
    g.ui.toast(`🔨 ¡Fabricaste ${r.n}× ${BLOCKS[r.out].name}!`, 'mint', 1800);
    g.saveProfile();
    this.tutorial?.on('craft', r.out);
  }

  buy(it, cb) {
    const g = this.game, d = this.data;
    if (d.stars < it.cost) {
      g.ui.toast('Te faltan estrellitas ⭐ ¡Juega minijuegos y cumple misiones!', '', 2400);
      g.audio.sfx('error');
      return;
    }
    if (it.bundle) {
      g.session.sendOp({ t: 'stars', n: -it.cost, why: 'compra' });
      this.gain(it.blockId, it.bundle);
      g.ui.toast(`🛒 ¡${it.bundle}× ${BLOCKS[it.blockId].name} a tu mochila!`, 'mint');
    } else {
      g.session.sendOp({ t: 'buy', item: it.key, cost: it.cost });
      g.ui.toast(`🎉 ¡${it.name} desbloqueado!${it.type === 'recipe' ? ' Ya está en el Taller 🔨' : ''}`, 'mint', 2600);
    }
    g.audio.sfx('coin');
    this.particles.confetti(this.ctrl.pos.x, this.ctrl.pos.y + 1.5, this.ctrl.pos.z, 20);
    g.saveProfile();
    setTimeout(() => cb && cb(), 350);
  }

  claimQuest(x, kind) {
    const g = this.game;
    g.session.sendOp({ t: 'qclaim', id: x.id, kind, stars: x.stars });
    g.addXp(x.stars);
    g.audio.sfx('coin');
    this.particles.confetti(this.ctrl.pos.x, this.ctrl.pos.y + 1.5, this.ctrl.pos.z, 30);
    g.ui.toast(`📜 ¡Misión cumplida! +${x.stars} ⭐`, 'yellow');
  }

  unreadNotes() {
    const me = this.game.profile.clientId;
    return this.data.notes.filter((n) => n.by !== me && !n.read?.[me]).length + (this.data.gifts || []).filter((x) => x.by !== me).length;
  }

  // Una notita del frasco al día (la escribió la pareja).
  checkJar() {
    const g = this.game, p = g.profile, d = this.data;
    if (!this.started || this.away || this.cine || g.mode || g.ui.modals.length || this.tutorial) return;
    const today = dayKey();
    if (p.seen?.jarDay === today) return;
    const n = (d.jar || []).find((x) => x.by !== p.clientId);
    if (!n) return;
    p.seen = p.seen || {};
    p.seen.jarDay = today;
    g.saveProfile();
    g.session.sendOp({ t: 'jarTake', id: n.id, who: p.clientId });
    g.audio.sfx('fanfare');
    this.particles.sparkle(this.ctrl.pos.x, this.ctrl.pos.y + 1.8, this.ctrl.pos.z, 14, '#ffb3c7', 1);
    g.ui.modal({
      title: '🫙 Una notita del frasco',
      narrow: true,
      render: (body, t, api) => {
        body.append(
          h('div', { class: 'note', style: { borderLeftColor: '#ff7fa8', background: '#fff3f8' } },
            h('div', { class: 'who' }, `De ${n.from || 'tu pareja'} 💗`),
            h('div', { class: 'txt', style: { fontSize: '19px' } }, n.text)
          ),
          h('button', { class: 'btn pink wide', style: { marginTop: '12px' }, onclick: () => api.close() }, '💗 Gracias')
        );
      },
    });
  }

  // Abrir un regalo de la pareja.
  openGift(gf, done) {
    const g = this.game, p = g.profile;
    if (!(this.data.gifts || []).some((x) => x.id === gf.id)) return;
    g.session.sendOp({ t: 'giftOpen', id: gf.id, who: p.clientId });
    this.gain(gf.item, gf.n);
    g.saveProfile();
    g.audio.sfx('fanfare');
    this.particles.confetti(this.ctrl.pos.x, this.ctrl.pos.y + 1.6, this.ctrl.pos.z, 40);
    const name = BLOCKS[gf.item]?.name || 'Regalo';
    g.ui.modal({
      title: '🎁 ¡Un regalo para ti!',
      narrow: true,
      render: (body, t, api) => {
        body.append(
          h('div', { class: 'center' },
            h('img', { src: this.iconFor(gf.item), style: { width: '96px', height: '96px' } }),
            h('div', { style: { fontSize: '20px', fontWeight: '800', marginTop: '6px' } }, `${gf.n > 1 ? gf.n + ' × ' : ''}${name}`),
            h('div', { class: 'muted', style: { fontSize: '14px' } }, `De ${gf.from || 'tu pareja'} · ya está en tu inventario`)
          ),
          gf.text ? h('div', { class: 'note', style: { marginTop: '10px', borderLeftColor: '#ff7fa8', background: '#fff3f8' } }, h('div', { class: 'txt' }, gf.text)) : null,
          h('button', { class: 'btn pink wide', style: { marginTop: '12px' }, onclick: () => api.close() }, '💗 ¡Me encanta!')
        );
      },
      onClose: done,
    });
  }

  // ---------- paneles ----------
  openPanel(name) {
    const g = this.game;
    if (this.cine) return;
    if (this.hud.emoteWheel) this.hud.toggleEmotes();
    g.audio.sfx('open');
    switch (name) {
      case 'menu': return P.menuPanel(this);
      case 'inventario': return P.inventoryPanel(this, 'inventario');
      case 'taller': return P.inventoryPanel(this, 'taller');
      case 'tienda': return P.shopPanel(this);
      case 'misiones': return P.questsPanel(this);
      case 'album': return P.albumPanel(this);
      case 'logros': return P.achievementsPanel(this);
      case 'personalizar': return P.customizePanel(this);
      case 'buzon': return P.mailboxPanel(this);
      case 'lucero': return P.luceroPanel(this);
      case 'guia': return P.guidePanel(this);
      default: return null;
    }
  }

  // atajo de la guía: aparece frente a una estación
  travelTo(key) {
    const st = STATIONS[key];
    if (!st || this.away || this.game.mode) return;
    const v = this.mainVoxel;
    const c = this.ctrl;
    const fx = st.x + 0.5, fz = st.z + st.r + 2.5;
    const y = v.groundBelow(fx, 30, fz);
    this.particles.burst(c.pos.x, c.pos.y + 0.8, c.pos.z, '#ffffff', 14);
    c.teleport(fx, y + 0.05, fz);
    this.unstuck();
    this.rig.yaw = 0; // mirando hacia la estación (-z)
    this.particles.sparkle(fx, y + 1, fz, 14, '#ffe08a', 0.8);
    this.game.audio.sfx('portal', { vol: 0.5 });
  }

  showRoomCode(highlight = false) {
    P.roomPanel(this, highlight);
  }

  // ---------- interacción ----------
  computeInteract() {
    const g = this.game;
    const p = this.ctrl.pos;
    if (this.sitting) return { label: '⬆️ Levantarse', fn: () => this.standUp() };
    if (g.profile.seen?.heart && this.nearHeartSeat(p)) return { label: '🤎 Sentarse en el corazón', fn: () => this.sitHeart() };
    const ev = this.events.interactAt(p) || this.celebrations.interactAt(p);
    if (ev) return ev;
    const st = this.stations.nearest(p);
    if (st) return { label: st.action, fn: () => this.useStation(st.key) };
    const seats = this.decor.seatsNear(p, 1.9);
    if (seats.length) {
      const s = seats[0];
      if (s.b.sign) return { label: '✏️ Escribir letrero', fn: () => this.editSign(s.it.x, s.it.y, s.it.z) };
      return { label: s.b.swing ? '🌸 Columpiarse' : '🪑 Sentarse', fn: () => this.sit(s) };
    }
    return null;
  }

  interact() {
    if (this.paused || this.cine) return;
    const it = this.computeInteract();
    if (it) {
      this.game.audio.sfx('ui');
      it.fn();
    }
  }

  useStation(key) {
    if (key === 'buzon') return this.openPanel('buzon');
    if (key === 'lucero') return this.openPanel('lucero');
    if (key === 'campana') {
      this.game.audio.sfx('bell');
      return this.invites.propose('defensa');
    }
    this.invites.propose(key === 'portal' ? 'expedicion' : key);
  }

  sit(s) {
    const g = this.game;
    const it = s.it, b = s.b;
    const th = (it.r * Math.PI) / 2;
    const spots = b.seat >= 2 ? [-0.42, 0.42] : [0];
    const ax = Math.cos(th), az = -Math.sin(th);
    let best = null;
    for (const ox of spots) {
      const px = it.x + 0.5 + ax * ox, pz = it.z + 0.5 + az * ox;
      const taken = [...this.remotes.values()].some((r) => r.sitting && Math.hypot(r.pos.x - px, r.pos.z - pz) < 0.35);
      if (!taken) {
        best = { x: px, z: pz };
        break;
      }
    }
    if (!best) {
      g.ui.toast('Ese lugar ya está ocupado 💕');
      return;
    }
    const seatY = b.swing ? 0 : b.key === 'cojin' ? 0.02 : b.key === 'cama' ? 0.32 : 0.22;
    this.sitting = { i: s.i, it, b, x: best.x, z: best.z, y: it.y + seatY, yaw: th, swing: !!b.swing, together: false };
    if (b.swing) this.decor.setSwingOccupied(s.i, true);
    this.ctrl.vel.set(0, 0, 0);
    this.ctrl.pos.set(best.x, it.y + seatY, best.z);
    this.ctrl.yaw = th;
    g.audio.sfx('pop');
    this.checkSitTogether();
  }

  checkSitTogether() {
    if (!this.sitting || this.sitting.together) return;
    const g = this.game;
    for (const r of this.remotes.values()) {
      if (r.online && r.sitting && Math.hypot(r.pos.x - this.sitting.x, r.pos.z - this.sitting.z) < 2.6) {
        this.sitting.together = true;
        g.stat('sitTogether', 1);
        g.album('pa:banca');
        if (this.sitting.heart) {
          // los dos sentados en la tabla del corazón: un besito
          this.heartKiss();
          if (!this.cine) g.ui.toast(`🤎 ${HEART_WORDS}`, 'pink', 4200);
          return;
        }
        this.particles.heartsUp(this.sitting.x, this.sitting.y + 1.4, this.sitting.z, 6);
        g.audio.sfx('giggle');
      }
    }
  }

  // ---------- la tabla del corazón ----------
  nearHeartSeat(p) {
    return p.z > HEART_SEAT.z && Math.hypot(p.x - HEART_SEAT.x, p.z - HEART_SEAT.z) < 2.4 && Math.abs(p.y - (HEART_POS.y - 1.6)) < 1.6;
  }

  // prefer: -1 lado izquierdo, 1 lado derecho, 0 el más cercano
  sitHeart(prefer = 0) {
    const g = this.game;
    if (this.sitting?.heart) return true;
    if (this.sitting) this.standUp();
    const p = this.ctrl.pos;
    let order = [...HEART_SEAT.spots];
    if (prefer) order.sort((a, b) => (Math.sign(a) === prefer ? -1 : 0) - (Math.sign(b) === prefer ? -1 : 0));
    else order.sort((a, b) => Math.abs(HEART_SEAT.x + a - p.x) - Math.abs(HEART_SEAT.x + b - p.x));
    let best = null;
    for (const ox of order) {
      const px = HEART_SEAT.x + ox;
      const taken = [...this.remotes.values()].some((r) => r.online && r.sitting && Math.hypot(r.pos.x - px, r.pos.z - HEART_SEAT.z) < 0.3);
      if (!taken) {
        best = ox;
        break;
      }
    }
    if (best === null) {
      g.ui.toast('Ese lugar ya está ocupado 💕');
      return false;
    }
    const y = HEART_SEAT.top - 0.25;
    if (!this.kissToast) {
      this.kissToast = true;
      setTimeout(() => this.sitting?.heart && g.ui.toast(`💋 Aquí fue su primer beso · ${FIRST_KISS.label}`, 'pink', 4200), 1400);
    }
    this.sitting = { heart: true, side: Math.sign(best), x: HEART_SEAT.x + best, z: HEART_SEAT.z, y, yaw: 0, it: { y: HEART_POS.y - 1.64 }, swing: false, together: false, kiss: 0, kissUntil: 0 };
    this.ctrl.vel.set(0, 0, 0);
    this.ctrl.pos.set(this.sitting.x, y, this.sitting.z);
    this.ctrl.yaw = 0;
    g.audio.sfx('pop');
    this.checkSitTogether();
    return true;
  }

  // Besito en la tabla del corazón (se sientan juntos y se acercan).
  heartKiss({ relay = false } = {}) {
    const g = this.game;
    if (!this.sitting?.heart) {
      const r = this.partner();
      const rid = r ? [...this.remotes.entries()].find(([, v]) => v === r)?.[0] : null;
      const left = rid ? String(g.session.myId) < String(rid) : true;
      if (!this.sitHeart(left ? -1 : 1)) return;
    }
    const s = this.sitting;
    s.together = true;
    if (performance.now() < s.kissUntil - 500) {
      if (relay) g.session.relay({ k: 'heartKiss' });
      return;
    }
    s.kissUntil = performance.now() + 3600;
    this.doEmote('beso', { silent: true, dur: 3.4 });
    g.audio.sfx('kiss');
    this.particles.heartsUp(HEART_SEAT.x, HEART_SEAT.top + 1.1, HEART_SEAT.z + 0.1, 10, '#ff8fb1');
    this.particles.sparkle(HEART_SEAT.x, HEART_SEAT.top + 1.0, HEART_SEAT.z + 0.1, 8, '#ffe2b0', 0.9);
    g.stat('heartKisses', 1);
    if (relay) g.session.relay({ k: 'heartKiss' });
  }

  onHeartKissRelay() {
    const g = this.game;
    if (g.mode || this.cine || this.paused) return;
    if (this.ctrl.pos.distanceTo(HEART_POS) > 5) return;
    if (this.sitting?.heart && this.sitting.together) return;
    this.heartKiss();
  }

  standUp() {
    if (!this.sitting) return;
    const s = this.sitting;
    if (s.swing) this.decor.setSwingOccupied(s.i, false);
    this.sitting = null;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    this.ctrl.teleport(s.x + fx * 0.9, s.it.y, s.z + fz * 0.9);
    this.unstuck();
  }

  // ---------- emotes ----------
  doEmote(key, { silent = false, dur = 2.4 } = {}) {
    const g = this.game;
    if (key === 'sentarse') dur = 6;
    this.avatar.playEmote(key, dur);
    this.lastEmote = key;
    this.emoteIdx++;
    this.myEmote = { key, at: performance.now() };
    this.sendState(true);
    const p = this.ctrl.pos;
    if (!silent) {
      const sfx = { saludo: 'giggle', corazon: 'sparkle', abrazo: 'hug', chocala: 'highfive', risa: 'giggle', baile: 'pop', celebrar: 'win', dormir: 'pop', sentarse: 'pop' }[key];
      if (sfx) g.audio.sfx(sfx);
    }
    if (key === 'corazon') this.particles.heartsUp(p.x, p.y + 1.6, p.z, 6);
    if (key === 'celebrar') this.particles.confetti(p.x, p.y + 1.6, p.z, 24);
    // ¿lo hicimos juntos?
    const r = this.partner();
    if (r && r.pos.distanceTo(p) < 3.8 && performance.now() - r.emoteAt < 4500) {
      g.stat('emotesTogether', 1);
      if (key === 'abrazo' && r.emote === 'abrazo') {
        g.stat('hugs', 1);
        g.album('pa:abrazo');
      }
      if (key === 'chocala' && r.emote === 'chocala') {
        g.stat('highfives', 1);
        g.album('pa:chocala');
      }
      this.togetherFx(key, r);
    } else if (r && (key === 'abrazo' || key === 'chocala') && r.pos.distanceTo(p) < 3.8) {
      this.faceTowards(r.pos);
    }
    this.tutorial?.on('emote', key);
  }

  togetherFx(key, r) {
    const g = this.game, p = this.ctrl.pos;
    const mid = tmpV2.copy(p).add(r.pos).multiplyScalar(0.5);
    this.faceTowards(r.pos);
    if (key === 'abrazo') {
      this.particles.heartsUp(mid.x, mid.y + 1.5, mid.z, 14);
      g.audio.sfx('hug');
    } else if (key === 'chocala') {
      this.particles.sparkle(mid.x, mid.y + 1.9, mid.z, 16, '#fff1a8', 0.6);
      g.audio.sfx('highfive');
    } else {
      this.particles.heartsUp(mid.x, mid.y + 1.5, mid.z, 5);
    }
  }

  faceTowards(pos) {
    if (!pos) return;
    const p = this.ctrl.pos;
    this.ctrl.yaw = Math.atan2(pos.x - p.x, pos.z - p.z);
  }

  partner() {
    for (const r of this.remotes.values()) if (r.online && r.hasState) return r;
    return null;
  }
  partnerPos() {
    return this.partner()?.pos || null;
  }
  coupleNames() {
    const me = this.game.profile.name;
    const r = this.partner();
    return r ? `${me} y ${r.name}` : me;
  }

  // ---------- red ----------
  ensureRemote(m) {
    let r = this.remotes.get(m.id);
    if (!r) {
      r = new RemotePlayer(this.scene, m);
      this.remotes.set(m.id, r);
    } else r.setMember(m);
    return r;
  }

  onMembers(members) {
    const g = this.game;
    const me = g.session.myId;
    const ids = new Set();
    for (const m of members) {
      if (m.id === me) continue;
      ids.add(m.id);
      this.ensureRemote(m);
      const was = this.knownOnline.get(m.id);
      if (was !== undefined && was !== m.online && this.started) {
        if (m.online) {
          g.ui.toast(`💞 ${m.name} llegó a la isla`, 'pink', 3000);
          g.audio.sfx('bell');
        } else g.ui.toast(`${m.name} salió un ratito de la isla`, '', 2500);
      } else if (was === undefined && m.online && this.started) {
        g.ui.toast(`💞 ${m.name} llegó a la isla`, 'pink', 3000);
        g.audio.sfx('bell');
      }
      this.knownOnline.set(m.id, m.online);
    }
    for (const [id, r] of this.remotes) {
      if (!ids.has(id)) {
        r.dispose();
        this.remotes.delete(id);
        this.knownOnline.delete(id);
      }
    }
    if (this.started) this.sendState(true);
  }

  onRemoteState(from, st) {
    if (from === this.game.session.myId) return;
    const r = this.remotes.get(from) || this.ensureRemote({ id: from, name: 'Pareja', online: true });
    const prevEi = r.lastEi;
    r.push(st);
    if (prevEi !== -1 && r.lastEi !== prevEi && st.em) this.onPartnerEmote(r, st.em);
    if (st.sit) this.checkSitTogether();
  }

  onPartnerEmote(r, key) {
    const p = this.ctrl.pos;
    if (this.myEmote && performance.now() - this.myEmote.at < 4500 && r.pos.distanceTo(p) < 3.8) this.togetherFx(key, r);
  }

  onLeft(id) {
    const r = this.remotes.get(id);
    if (r) r.online = false;
  }

  onRelay(from, d) {
    if (d && d.k === 'heartKiss') return this.onHeartKissRelay();
    if (d && d.k === 'cake') return this.celebrations.onRelay(d);
    this.invites.onRelay(from, d);
  }

  sendState(force = false) {
    const g = this.game;
    if (!g.session.isOnline) return;
    const c = this.ctrl;
    const s = this.sitting;
    const px = c.pos.x, py = c.pos.y, pz = c.pos.z;
    const mode = g.mode;
    const st = {
      p: [Math.round(px * 100) / 100, Math.round(py * 100) / 100, Math.round(pz * 100) / 100],
      yw: Math.round(c.yaw * 100) / 100,
      sp: s ? 0 : Math.round(c.speed * 10) / 10,
      g: s ? true : c.onGround,
      sit: s ? 1 : 0,
      em: this.lastEmote,
      ei: this.emoteIdx,
      dz: this.dizzy ? 1 : 0,
      tl: this.tool,
      mg: mode && !mode.usesIsland ? mode.key || 'mg' : '',
      aw: this.away ? this.away.key : '',
      x: mode?.stateExtra ? mode.stateExtra() : undefined,
    };
    const key = JSON.stringify(st);
    if (!force && key === this.lastStKey && this.timers.stKeep > 0) return;
    this.lastStKey = key;
    this.timers.stKeep = 1;
    st.ts = Math.round(g.session.now());
    g.session.sendState(st);
  }

  // ---------- operaciones de la isla ----------
  onOp(op, mine) {
    const g = this.game;
    switch (op.t) {
      case 'b': {
        this.mainVoxel.changed(op.x, op.y, op.z);
        this.decor.onChange(op.x, op.y, op.z);
        if (!mine && !this.away) {
          const d2 = (op.x + 0.5 - this.ctrl.pos.x) ** 2 + (op.z + 0.5 - this.ctrl.pos.z) ** 2;
          if (d2 < 400) {
            if (op.id === 0) this.particles.burst(op.x + 0.5, op.y + 0.5, op.z + 0.5, '#e8dcff', 6, { speed: 2, life: 0.4 });
            if (d2 < 150) g.audio.sfx(op.id === 0 ? 'break' : 'pop', { vol: 0.5 });
          }
          if (this.ctrl.collides(this.ctrl.pos.x, this.ctrl.pos.y, this.ctrl.pos.z)) this.unstuck();
        }
        break;
      }
      case 'sign':
        this.decor.refreshSigns();
        break;
      case 'ach': {
        const a = P.achievementName(op.id);
        g.ui.banner(`🏆 ${a}`, 2600, '¡Nuevo logro!');
        g.audio.sfx('win');
        break;
      }
      case 'album':
        if (mine && op.id.startsWith('b:')) g.ui.toast(`📖 Nuevo en el álbum: ${BLOCKS[Number(op.id.slice(2))]?.name || ''}`, '', 1800);
        else if (mine && !op.id.startsWith('especial')) g.ui.toast('📖 ¡Un nuevo momento en el álbum!', 'lav', 2000);
        break;
      case 'note':
        if (!mine) {
          g.ui.toast(`💌 ${op.from || 'Alguien'} te dejó una notita`, 'pink', 3500);
          g.audio.sfx('bell');
        }
        break;
      case 'hint':
        g.audio.sfx('bell');
        g.ui.toast('💌 Apareció una notita misteriosa en el buzón…', 'lav', 3500);
        break;
      case 'set':
        if (op.k === 'defense' && !mine) g.ui.toast(op.v ? '🌙 Noches de defensa activadas' : '🌙 Noches de defensa apagadas');
        break;
      default:
        break;
    }
    this.events.onOp?.(op, mine);
  }

  setWorld(w) {
    this.mainVoxel.setBlocks(w.blocks, w.meta);
    this.decor.setData(w.data);
    this.decor.scan();
    if (!this.away) this.unstuck();
    this.events.reset?.();
  }

  // ---------- cámara ----------
  applyCameraMode() {
    const first = this.rig.mode === 'first';
    this.hud.camBtn.textContent = first ? '🎥' : '👁️';
  }
  setCameraMode(k) {
    this.rig.mode = k === 'first' ? 'first' : 'third';
    if (this.rig.mode === 'third') this.rig.pitch = Math.min(Math.max(this.rig.pitch, -0.45), 1.3);
    this.applyCameraMode();
  }
  toggleCamera() {
    const k = this.rig.mode === 'first' ? 'third' : 'first';
    this.setCameraMode(k);
    this.game.profile.settings.camera = k;
    this.game.profileDirty = true;
    this.game.ui.toast(k === 'first' ? '🎥 Primera persona (ideal para construir)' : '👁️ Tercera persona', '', 1600);
  }

  portrait(on) {
    this.portraitOn = on;
    this.hud.show(!on);
  }
  applyLook() {
    const p = this.game.profile;
    this.avatar.setLook(p.look);
    this.avatar.setName(p.name);
  }
  applyPet() {
    this.pet.setConfig(this.game.profile.pet);
  }

  // ---------- foto ----------
  photoMode() {
    const g = this.game;
    if (this.photoUI) return this.closePhotoMode();
    if (this.hud.emoteWheel) this.hud.toggleEmotes();
    this.hud.show(false);
    const shot = h('button', { class: 'abtn act pe', style: { position: 'absolute', right: 'calc(24px + var(--sar))', bottom: 'calc(30px + var(--sab))', width: '92px', height: '92px', fontSize: '40px' } }, '📸');
    const close = h('button', { class: 'round-btn pe', style: { position: 'absolute', right: 'calc(14px + var(--sar))', top: 'calc(10px + var(--sat))' } }, '✖');
    const emo = h('button', { class: 'round-btn pe', style: { position: 'absolute', right: 'calc(70px + var(--sar))', top: 'calc(10px + var(--sat))' } }, '😊');
    const frame = h('div', { style: { position: 'absolute', inset: '14px', border: '3px dashed rgba(255,255,255,0.75)', borderRadius: '22px', pointerEvents: 'none' } });
    const tip = h('div', { class: 'center-msg' }, '📷 Encuadra arrastrando el dedo y toca 📸');
    this.photoUI = h('div', { class: 'pass', style: { position: 'absolute', inset: 0, zIndex: 6 } }, frame, tip, shot, close, emo);
    shot.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.takePhoto();
    });
    close.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closePhotoMode();
    });
    emo.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.hud.show(true);
      this.hud.toggleEmotes();
      this.hud.top.style.visibility = 'hidden';
      this.hud.pad.style.visibility = 'hidden';
      this.hud.hotbar.style.visibility = 'hidden';
    });
    g.uiRoot.appendChild(this.photoUI);
    g.audio.sfx('camera');
  }

  closePhotoMode() {
    if (!this.photoUI) return;
    this.photoUI.remove();
    this.photoUI = null;
    if (this.hud.emoteWheel) this.hud.toggleEmotes();
    this.hud.top.style.visibility = '';
    this.hud.pad.style.visibility = '';
    this.hud.hotbar.style.visibility = '';
    this.hud.show(true);
  }

  takePhoto() {
    const g = this.game;
    if (this.hud.emoteWheel) this.hud.toggleEmotes();
    this.hl.visible = this.ghost.visible = false;
    const tags = [this.avatar.tag, ...[...this.remotes.values()].map((r) => r.avatar.tag)].filter(Boolean);
    tags.forEach((t) => (t.visible = false));
    const d = new Date();
    const c = capturePhoto(g.renderer, this.scene, g.camera, { title: 'Isla Nube', sub: `${this.coupleNames()} · ${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}` });
    tags.forEach((t) => (t.visible = true));
    g.uiRoot.appendChild(h('div', { class: 'photo-flash' }));
    setTimeout(() => document.querySelector('.photo-flash')?.remove(), 600);
    g.audio.sfx('shutter');
    g.stat('photos', 1);
    this.tutorial?.on('photo');
    this.closePhotoMode();
    showPhoto(g, c, { name: 'foto' });
  }

  // ---------- el corazón ----------
  startHeart(first, together) {
    if (this.cine) return;
    if (this.sitting) this.standUp();
    if (this.photoUI) this.closePhotoMode();
    this.tutorial?.pause?.(true);
    this.cine = new HeartMoment(this, { first, together });
  }

  onHeartMomentEnd(m) {
    const g = this.game, p = g.profile;
    for (const r of this.remotes.values()) r.cineHide = false;
    p.seen = p.seen || {};
    const me = p.clientId;
    if (m.first && !p.seen.heart) {
      p.seen.heart = Date.now();
      g.session.sendOp({ t: 'heart', who: me, together: !!m.together });
      g.session.sendOp({ t: 'unlock', item: 'r:replica_corazon' });
      g.album('especial:corazon');
      this.gain(ID.replica_corazon, 1);
      setTimeout(() => g.ui.toast('📖 Se guardó en el álbum como pieza especial 💛', 'yellow', 3600), 600);
      setTimeout(() => g.ui.toast('🎁 Recibiste una réplica del corazón para decorar su casita', 'pink', 4200), 4400);
    }
    if (m.together && !p.seen.heartTogether) {
      p.seen.heartTogether = Date.now();
      g.session.sendOp({ t: 'heart', who: me, together: true });
      g.stat('photos', 1);
    }
    g.saveProfile();
    this.heartCooldown = performance.now() + 4000;
    this.tutorial?.pause?.(false);
  }

  checkHeart() {
    const g = this.game, p = g.profile;
    if (this.cine || g.mode || this.paused || (this.heartCooldown && performance.now() < this.heartCooldown)) return;
    const pos = this.ctrl.pos;
    const dx = pos.x - HEART_POS.x, dz = pos.z - HEART_POS.z, dy = pos.y + 1 - HEART_POS.y;
    const near = dx * dx + dz * dz < 3.3 * 3.3 && Math.abs(dy) < 2.6 && pos.z > HEART_POS.z;
    if (!near) return;
    const r = this.partner();
    const partnerNear = !!(r && r.pos.distanceTo(HEART_POS) < 4.2);
    const seen = p.seen?.heart, seenT = p.seen?.heartTogether;
    if (!seen) this.startHeart(true, partnerNear);
    else if (partnerNear && !seenT) this.startHeart(false, true);
  }

  // ---------- tareas del anfitrión ----------
  hostTasks() {
    const g = this.game, d = this.data;
    if (!g.session.isHost()) return;
    // nota anónima si tras unos días el corazón sigue escondido
    if (!d.hintSent && Object.keys(d.days).length >= 3 && d.heart.by.length < 2) {
      g.session.sendOp({ t: 'hint', text: 'Algo hecho con cariño se esconde cerca de la cascada…' });
    }
    // los brotes crecen y salen florecitas nuevas
    const v = this.mainVoxel;
    const brotes = [];
    let flowers = 0;
    for (let i = 0; i < v.blocks.length; i++) {
      const id = v.blocks[i];
      if (id === ID.brote) brotes.push(i);
      else if (id === ID.flor_rosa || id === ID.flor_amarilla || id === ID.flor_celeste || id === ID.florecita || id === ID.rosa_roja || id === ID.tulipan_rosa) flowers++;
    }
    for (const i of brotes) {
      if (Math.random() > 0.35) continue;
      const x = i % v.X, z = Math.floor(i / v.X) % v.Z, y = Math.floor(i / (v.X * v.Z));
      this.growTree(x, y, z);
    }
    if (flowers < 160) {
      for (let k = 0; k < 4; k++) {
        const x = 4 + Math.floor(Math.random() * (WORLD_X - 8)), z = 4 + Math.floor(Math.random() * (WORLD_Z - 8));
        const y = v.height[z * v.X + x];
        if (y < 5 || v.get(x, y, z) !== ID.pasto || v.get(x, y + 1, z) !== 0 || isProtected(x, y + 1, z)) continue;
        if (Math.random() < 0.6) {
          const f = [ID.flor_rosa, ID.flor_amarilla, ID.flor_celeste, ID.florecita, ID.pasto_alto, ID.rosa_roja, ID.tulipan_rosa][Math.floor(Math.random() * 7)];
          g.session.sendOp({ t: 'b', x, y: y + 1, z, id: f, nostat: true });
        }
      }
    }
  }

  growTree(x, y, z) {
    const g = this.game, v = this.mainVoxel;
    const hgt = 4 + Math.floor(Math.random() * 2);
    for (let k = 1; k <= hgt + 1; k++) if (v.get(x, y + k, z) !== 0 || isProtected(x, y + k, z) || y + k >= WORLD_Y - 1) return;
    const leaf = [ID.hojas, ID.hojas_rosas, ID.hojas, ID.hojas_lavanda][Math.floor(Math.random() * 4)];
    for (let k = 0; k < hgt; k++) g.session.sendOp({ t: 'b', x, y: y + k, z, id: ID.tronco, nostat: true });
    const top = y + hgt;
    for (let dy = -2; dy <= 1; dy++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const r2 = dx * dx + dz * dz + (dy + 0.5) * (dy + 0.5) * 1.4;
          if (r2 > 6.2 || (dx === 0 && dz === 0 && dy < 0)) continue;
          const X = x + dx, Y = top + dy, Z = z + dz;
          if (!v.inBounds(X, Y, Z) || v.get(X, Y, Z) !== 0 || isProtected(X, Y, Z)) continue;
          g.session.sendOp({ t: 'b', x: X, y: Y, z: Z, id: leaf, nostat: true });
        }
  }

  // ---------- ciclo ----------
  // ---------- mundos aparte (expediciones, carrera) ----------
  mainGroups() {
    return [this.mainVoxel.group, this.decor.group, this.stations.group, this.heart.group, this.events.group, this.celebrations.group].filter(Boolean);
  }

  enterAway(voxel, { key, spawn, respawn, day = true }) {
    this.away = { voxel, key, respawn, day, back: this.ctrl.pos.clone() };
    this.voxel = voxel;
    this.ctrl.setWorld(voxel);
    for (const o of this.mainGroups()) o.visible = false;
    this.ctrl.teleport(spawn.x, spawn.y, spawn.z);
    this.unstuck();
    this.rig.yaw = spawn.yaw || 0;
    this.sendState(true);
  }

  leaveAway(to = null) {
    const a = this.away;
    if (!a) return;
    this.away = null;
    this.voxel = this.mainVoxel;
    this.ctrl.setWorld(this.mainVoxel);
    for (const o of this.mainGroups()) o.visible = true;
    const p = to || a.back;
    const gy = this.mainVoxel.groundBelow(p.x, WORLD_Y - 1, p.z);
    this.ctrl.teleport(p.x, gy > 0 ? gy : p.y, p.z);
    this.unstuck();
    this.sendState(true);
  }

  pause(ModeClass) {
    this.paused = true;
    this.closePhotoMode();
    if (this.sitting) this.standUp();
    this.hud.show(false);
    this.hl.visible = this.ghost.visible = false;
    this.game.audio.loop('water', false);
    this.tutorial?.pause?.(true);
    if (ModeClass && !ModeClass.usesIsland) {
      this.sendState(true);
      // se manda de nuevo cuando el modo ya existe (con su clave)
      setTimeout(() => this.game.mode && this.sendState(true), 50);
    }
  }

  resume(result) {
    const g = this.game;
    this.paused = false;
    this.hud.show(true);
    g.input.setJoyVisible(true);
    this.tool = '';
    this.dizzy = false;
    this.avatar.dizzy = false;
    this.avatar.racket.visible = false;
    this.avatar.blaster.visible = false;
    g.audio.music(this.isNight() ? 'night' : 'day');
    this.tutorial?.pause?.(false);
    this.sendState(true);
    if (result && result.stars) {
      g.addStars(result.stars, result.why || 'minijuego');
      setTimeout(() => {
        g.ui.banner(result.title || '¡Bien jugado!', 2600, `+${result.stars} ⭐ estrellitas${result.sub ? ' · ' + result.sub : ''}`);
        g.audio.sfx('coin');
        this.particles.confetti(this.ctrl.pos.x, this.ctrl.pos.y + 1.5, this.ctrl.pos.z, 40);
      }, 300);
    }
    g.checkProgress();
  }

  applyQuality(q) {
    this.sky.setFogRange(q.fogFar * 0.42, q.fogFar);
    this.particles.setQuality(q.particles);
    this.chunkBudget = q.pr <= 1 ? 1 : 2;
  }

  update(dt, mode = null) {
    const g = this.game, inp = g.input, c = this.ctrl, T = this.timers;
    const cyc = this.cycle();
    if (cyc.night !== this.wasNight) {
      const first = this.wasNight === null;
      this.wasNight = cyc.night;
      if (!mode && !first) g.audio.music(cyc.night ? 'night' : 'day');
      if (!first) this.onNightChange(cyc.night);
    }
    const blocked = !!(this.cine || this.portraitOn || (mode && mode.blockMove));
    const modal = g.ui.modalOpen;

    // mirar
    const look = inp.takeLook();
    if (!this.cine && !this.portraitOn && !(mode && mode.blockLook)) this.rig.applyLook(look, 1);

    // moverse o estar sentado
    if (this.sitting) {
      const s = this.sitting;
      const mv = Math.hypot(inp.move.x, inp.move.y);
      if (!blocked && (mv > 0.6 || inp.wasPressed('jump'))) this.standUp();
      else {
        let x = s.x, y = s.y, z = s.z, yaw = s.yaw;
        if (s.heart) {
          s.kiss = damp(s.kiss || 0, performance.now() < s.kissUntil ? 1 : 0, 5, dt);
          x -= s.side * 0.09 * s.kiss;
          yaw -= s.side * 0.8 * s.kiss;
        }
        if (s.swing) {
          const a = this.decor.swingAngle(s.i), L = 1.55;
          x = s.it.x + 0.5 - L * Math.sin(a) * Math.sin(s.yaw);
          z = s.it.z + 0.5 - L * Math.sin(a) * Math.cos(s.yaw);
          y = s.it.y + 2.05 - L * Math.cos(a) - 0.25;
        }
        c.pos.set(x, y, z);
        c.renderY = y;
        c.yaw = yaw;
        c.speed = 0;
        c.onGround = true;
      }
    }
    if (!this.sitting) {
      const move = blocked || modal ? { x: 0, y: 0 } : inp.move;
      const jump = !blocked && !modal && inp.isDown('jump');
      c.update(dt, move, this.rig.yaw, { jump, speedMul: mode?.speedMul || 1 });
      // el marco del corazón es sólido: no se atraviesa caminando
      if (!this.away) {
        const dz = c.pos.z - HEART_POS.z, lim = HEART_HALF_DEPTH + 0.3;
        if (Math.abs(dz) < lim && Math.abs(c.pos.x - HEART_POS.x) < HEART_HALF_WIDTH && c.pos.y < HEART_POS.y + 1.6 && c.pos.y > HEART_POS.y - 2.4) {
          c.pos.z = HEART_POS.z + (dz >= 0 ? lim : -lim);
          if (c.vel) c.vel.z = 0;
        }
      }
      if (c.justJumped) {
        c.justJumped = false;
        g.audio.sfx('jump', { vol: 0.6 });
      }
      if (c.justLanded) {
        c.justLanded = false;
        g.audio.sfx('land', { vol: 0.5 });
      }
      if (c.onGround && c.speed > 1.2) {
        T.step -= dt;
        if (T.step <= 0) {
          T.step = 0.36;
          g.audio.sfx('step', { vol: 0.35 });
        }
      }
      if (c.pos.y < -10) {
        if (this.away) this.away.respawn();
        else {
          this.spawn();
          g.ui.toast('☁️ ¡Las nubes te regresaron a casa!', 'sky');
        }
        g.audio.sfx('poof');
      }
    }

    // avatar
    const av = this.avatar;
    av.root.position.set(c.pos.x, c.renderY + (this.sitting ? 0.08 : 0), c.pos.z);
    av.root.rotation.y = dampAngle(av.root.rotation.y, c.yaw, 16, dt);
    av.update(dt, { speed: this.sitting ? 0 : c.speed, onGround: this.sitting ? true : c.onGround, sitting: !!this.sitting });
    const firstP = this.rig.mode === 'first' && !this.cine && !this.portraitOn;
    av.root.visible = !firstP && !(mode && mode.hideLocalAvatar);
    const gy = this.voxel.groundBelow(c.pos.x, c.pos.y + 0.5, c.pos.z);
    this.shadow.position.set(c.pos.x, (gy > -5 ? gy : c.pos.y) + 0.03, c.pos.z);
    this.shadow.visible = av.root.visible;

    // cámara
    if (this.cine) {
      this.cine.update(dt);
      // en la escena especial, nadie de pie tapa la cámara
      if (this.cine) {
        const cp = g.camera.position;
        if (!this.sitting && av.root.visible) av.root.visible = cp.distanceTo(tmpV.set(c.pos.x, c.pos.y + 0.9, c.pos.z)) > 1.6;
        this.shadow.visible = av.root.visible;
        for (const r of this.remotes.values()) r.cineHide = !r.sitting && cp.distanceTo(tmpV.set(r.pos.x, r.pos.y + 0.9, r.pos.z)) < 1.6;
      }
    }
    else if (this.portraitOn) this.portraitCam(dt);
    else if (!(mode && mode.cameraUpdate && mode.cameraUpdate(dt))) this.rig.update(dt, { x: c.pos.x, y: c.renderY, z: c.pos.z }, this.voxel);

    // apuntar y construir
    const canBuild = !this.cine && !this.portraitOn && !this.photoUI && !modal && !this.sitting && !this.paused && !(mode && mode.noBuild);
    if (canBuild) {
      this.target = this.centerTarget();
      const t = this.target;
      const id = g.profile.hotbar[this.sel];
      if (t) {
        this.hl.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
        this.hl.visible = true;
        if (id && g.profile.inv[id] > 0) {
          const gx = t.x + t.nx, gyy = t.y + t.ny, gz = t.z + t.nz;
          this.ghost.position.set(gx + 0.5, gyy + 0.5, gz + 0.5);
          this.ghost.visible = this.voxel.get(gx, gyy, gz) === 0 && !isProtected(gx, gyy, gz);
        } else this.ghost.visible = false;
      } else this.hl.visible = this.ghost.visible = false;
      if (inp.wasPressed('act')) {
        this.useTool(false, t);
        T.act = 0.34;
      } else if (inp.isDown('act')) {
        T.act -= dt;
        if (T.act <= 0) {
          this.useTool(false, t);
          T.act = 0.22;
        }
      }
      if (inp.wasPressed('alt')) {
        this.useTool(true, t);
        T.alt = 0.34;
      } else if (inp.isDown('alt')) {
        T.alt -= dt;
        if (T.alt <= 0) {
          this.useTool(true, t);
          T.alt = 0.22;
        }
      }
    } else {
      this.hl.visible = this.ghost.visible = false;
      if (mode && mode.onAct && !modal) {
        if (inp.wasPressed('act')) mode.onAct('act');
        if (inp.wasPressed('alt')) mode.onAct('alt');
      }
    }
    if (inp.wasPressed('interact') && mode && mode.onAct) mode.onAct('interact');

    // botón de interacción
    T.inter -= dt;
    if (T.inter <= 0) {
      T.inter = 0.15;
      if (mode && mode.interactLabel) this.hud.setInteract(null);
      else {
        this.interactNow = !this.cine && !this.paused && !this.photoUI ? this.computeInteract() : null;
        this.hud.setInteract(this.interactNow ? this.interactNow.label : null);
      }
    }

    // corazón
    T.heart -= dt;
    if (T.heart <= 0 && !this.away) {
      T.heart = 0.2;
      this.checkHeart();
    }

    // pareja
    const now = g.session.now();
    const awayKey = this.away ? this.away.key : '';
    for (const r of this.remotes.values()) r.update(dt, now, this.voxel, awayKey);

    // mascota (con la pista del corazón)
    let lookAt = null;
    if (!this.away && !g.profile.seen?.heart && c.pos.distanceToSquared(HEART_POS) < 18 * 18) lookAt = HEART_POS;
    this.pet.update(dt, { pos: c.pos, yaw: c.yaw }, this.voxel, lookAt);

    // mundo
    this.voxel.update(g.camera.position, this.chunkBudget || 2);
    if (!this.away) {
      this.decor.update(dt);
      this.stations.update(dt);
      this.heart.update(dt, g.camera.position);
      this.events.update(dt, now);
      this.celebrations.update(dt);
    }
    this.particles.update(dt);
    // en los mundos aparte siempre es de día
    this.sky.update(dt, this.away && this.away.day ? cyc.dayFrac * 0.4 : cyc.phase, cyc.dayFrac, g.camera.position);
    this.tutorial?.update(dt);

    // sonido del agua cerca de la cascada
    T.water -= dt;
    if (T.water <= 0) {
      T.water = 0.5;
      const dw = Math.hypot(c.pos.x - 47.5, c.pos.z - 21.5);
      g.audio.loop('water', dw < 11 && !this.paused && !this.away, Math.max(0.15, 1 - dw / 11));
    }

    // red
    T.stKeep -= dt;
    T.st -= dt;
    if (T.st <= 0) {
      T.st = 1 / POS_HZ;
      this.sendState(false);
    }

    // HUD y progreso
    T.hud -= dt;
    if (T.hud <= 0) {
      T.hud = 0.25;
      this.hud.update();
      this.updateFps();
    }
    T.prog -= dt;
    if (T.prog <= 0) {
      T.prog = 5;
      g.checkProgress();
      this.checkJar();
    }
    T.host -= dt;
    if (T.host <= 0) {
      T.host = 60;
      this.hostTasks();
    }
    this.fpsFrames = (this.fpsFrames || 0) + 1;
  }

  updateFps() {
    const g = this.game;
    const on = g.profile.settings.fps;
    if (!on) {
      if (this.fpsEl) {
        this.fpsEl.remove();
        this.fpsEl = null;
      }
      return;
    }
    if (!this.fpsEl) {
      this.fpsEl = h('div', { style: { position: 'absolute', left: 'calc(8px + var(--sal))', bottom: '4px', fontSize: '12px', color: '#5a4668', background: 'rgba(255,255,255,0.7)', borderRadius: '8px', padding: '2px 6px', zIndex: 7, pointerEvents: 'none' } });
      g.uiRoot.appendChild(this.fpsEl);
      this.fpsT = performance.now();
      this.fpsFrames = 0;
    }
    const t = performance.now();
    if (t - this.fpsT >= 1000) {
      const info = g.renderer.info.render;
      this.fpsEl.textContent = `${Math.round((this.fpsFrames * 1000) / (t - this.fpsT))} fps · ${info.calls} dibujos`;
      this.fpsT = t;
      this.fpsFrames = 0;
    }
  }

  portraitCam(dt) {
    const c = this.ctrl, cam = this.game.camera;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    const tx = c.pos.x - rx * 0.62, tz = c.pos.z - rz * 0.62, ty = c.renderY + 0.85;
    tmpV.set(tx + fx * 2.7, ty + 0.25, tz + fz * 2.7);
    cam.position.lerp(tmpV, 1 - Math.exp(-8 * dt));
    cam.lookAt(tx, ty, tz);
  }

  onNightChange(night) {
    const g = this.game;
    if (night) {
      g.ui.toast('🌙 Cayó la noche en la isla', 'lav', 2500);
      this.invites.nightfall();
    } else {
      g.ui.toast('☀️ ¡Buenos días, isla!', 'yellow', 2500);
    }
  }

  dispose() {
    const g = this.game;
    for (const u of this.unsub) u();
    const lp = this.away ? this.away.back : this.ctrl.pos;
    g.profile.lastPos = { w: g.world?.worldId, x: Math.round(lp.x * 10) / 10, y: Math.round(lp.y * 10) / 10 + 0.2, z: Math.round(lp.z * 10) / 10 };
    g.saveProfile();
    this.cine?.dispose();
    this.cine = null;
    this.closePhotoMode();
    this.tutorial?.dispose();
    this.events.dispose();
    this.celebrations.dispose();
    this.invites.dispose();
    g.audio.loop('water', false);
    for (const r of this.remotes.values()) r.dispose();
    this.remotes.clear();
    this.hud.dispose();
    this.fpsEl?.remove();
    this.voxel.dispose();
    this.sky.dispose();
    this.decor.dispose();
    this.stations.dispose();
    this.heart.dispose();
    this.particles.dispose();
    this.avatar.dispose();
    this.scene.remove(this.shadow);
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.pet.dispose();
    this.hl.geometry.dispose();
    this.hl.material.dispose();
    this.ghost.geometry.dispose();
    this.ghost.material.dispose();
    this.scene.clear();
  }
}
