// Asado cooperativo mexicano‑hondureño.
// Llegan pedidos; se ponen cosas en la parrilla, se voltean a tiempo y se
// sirven antes de que se quemen. Los complementos (frijolitos, quesillo,
// salsa, chimol) se agregan con un toque. En pareja, el anfitrión lleva la
// cocina y el otro teléfono manda sus toques; los dos ven lo mismo.
import * as THREE from 'three';
import { BaseMode, gradientBackground, softLights } from './base.js';
import { registerMode } from './registry.js';
import { MB, makeToonVC, textSprite } from '../world/models.js';
import { Avatar } from '../player/avatar.js';
import { buildPet } from '../player/pet.js';
import { h, clamp, lerp } from '../core/util.js';
import { mulberry32 } from '../../shared/rng.js';

// T: segundos por lado; stages: 2 = hay que voltearlo
const ING = {
  tortilla: { icon: '🫓', name: 'Tortilla', T: 2.6, stages: 1, cook: '#e3b878' },
  carne: { icon: '🥩', name: 'Carne', T: 4.2, stages: 2, cook: '#9b6a55' },
  chorizo: { icon: '🌭', name: 'Chorizo', T: 3.6, stages: 2, cook: '#a5664f' },
  pollo: { icon: '🍗', name: 'Pollo', T: 5.0, stages: 2, cook: '#d39a5e' },
  elote: { icon: '🌽', name: 'Elote', T: 5.6, stages: 1, cook: '#e0a050' },
  platano: { icon: '🍌', name: 'Plátano', T: 3.2, stages: 2, cook: '#d08a48' },
  cebollitas: { icon: '🧅', name: 'Cebollitas', T: 4.2, stages: 1, cook: '#d9b483' },
  nopal: { icon: '🌵', name: 'Nopal', T: 3.8, stages: 1, cook: '#8a9a5c' },
  frijoles: { icon: '🥣', name: 'Frijolitos', side: true },
  quesillo: { icon: '🧀', name: 'Quesillo', side: true },
  salsa: { icon: '🌶️', name: 'Salsa', side: true },
  chimol: { icon: '🍅', name: 'Chimol', side: true },
};
const GRILL_KEYS = ['tortilla', 'carne', 'chorizo', 'pollo', 'elote', 'platano', 'cebollitas', 'nopal'];
const SIDE_KEYS = ['frijoles', 'quesillo', 'salsa', 'chimol'];

const RECIPES = [
  { key: 'elote', name: 'Elote asado', f: '🇲🇽', need: ['elote'], lvl: 0 },
  { key: 'taco_asada', name: 'Taco de asada', f: '🇲🇽', need: ['tortilla', 'carne', 'salsa'], lvl: 0 },
  { key: 'baleada', name: 'Baleada', f: '🇭🇳', need: ['tortilla', 'frijoles', 'quesillo'], lvl: 0 },
  { key: 'cebollitas', name: 'Cebollitas', f: '🇲🇽', need: ['cebollitas', 'salsa'], lvl: 0 },
  { key: 'platano', name: 'Plátano con quesillo', f: '🇭🇳', need: ['platano', 'quesillo'], lvl: 1 },
  { key: 'taco_chorizo', name: 'Taco de chorizo', f: '🇲🇽', need: ['tortilla', 'chorizo', 'salsa'], lvl: 1 },
  { key: 'pollo_nopal', name: 'Pollo con nopales', f: '🇲🇽', need: ['pollo', 'nopal'], lvl: 2 },
  { key: 'chorizo_catracho', name: 'Chorizo catracho', f: '🇭🇳', need: ['chorizo', 'tortilla', 'chimol'], lvl: 2 },
  { key: 'parrillada', name: 'Asada con cebollitas', f: '🇲🇽', need: ['carne', 'cebollitas'], lvl: 2 },
  { key: 'catracho', name: 'Plato catracho', f: '🇭🇳', need: ['carne', 'platano', 'frijoles', 'chimol'], lvl: 3 },
  { key: 'baleada_todo', name: 'Baleada con todo', f: '🇭🇳', need: ['tortilla', 'frijoles', 'quesillo', 'carne'], lvl: 3 },
];
const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.key, r]));
const CUSTOMERS = ['🐶', '🐱', '🐰', '🐥', '🐻', '🐼', '🦊', '🐨', '🐷', '🐸'];

const READY = 0.85, PERFECT_END = 1.35, BURN = 1.8;
const SLOTS = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) SLOTS.push(new THREE.Vector3((c - 1) * 1.0, 0.93, r === 0 ? 0.36 : -0.36));
const TRAY = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) TRAY.push(new THREE.Vector3(2.45 + (c - 0.5) * 0.56, 0.86, (r - 0.5) * 0.44));

// ---------- modelos de comida ----------
function foodGeometry(k) {
  const m = new MB();
  switch (k) {
    case 'carne':
      m.box(0.62, 0.11, 0.42, '#d9665e', 0, 0.06, 0, { r: 0.05 });
      m.box(0.6, 0.06, 0.07, '#f6dccf', 0, 0.06, -0.2, { r: 0.03 });
      for (const x of [-0.16, 0, 0.16]) m.box(0.035, 0.012, 0.36, '#6a3b31', x, 0.118, 0, { ry: 0.5 });
      break;
    case 'chorizo':
      for (const z of [-0.1, 0.1]) {
        m.add(new THREE.CapsuleGeometry(0.075, 0.38, 4, 10), '#c9503f', 0, 0.08, z, { rz: Math.PI / 2 });
        m.sphere(0.035, '#a33b2e', 0.27, 0.08, z);
        m.sphere(0.035, '#a33b2e', -0.27, 0.08, z);
      }
      break;
    case 'pollo':
      m.sphere(0.17, '#f3cfae', -0.06, 0.1, 0, { sx: 1.35, sy: 0.62 });
      m.cyl(0.035, 0.04, 0.24, '#fff6ea', 0.2, 0.08, 0, { rz: Math.PI / 2 });
      m.sphere(0.05, '#fff6ea', 0.33, 0.08, 0.02);
      m.sphere(0.05, '#fff6ea', 0.33, 0.08, -0.03);
      break;
    case 'elote':
      m.add(new THREE.CapsuleGeometry(0.1, 0.42, 4, 12), '#ffd95a', 0, 0.1, 0, { rz: Math.PI / 2 });
      for (let i = 0; i < 6; i++) m.box(0.02, 0.012, 0.2, '#f0c440', -0.18 + i * 0.07, 0.2, 0);
      m.cone(0.12, 0.26, '#9ed48a', -0.36, 0.1, 0.04, { rz: Math.PI / 2, ry: 0.3 });
      m.cone(0.1, 0.24, '#b6e3a0', -0.34, 0.12, -0.05, { rz: Math.PI / 2, ry: -0.3 });
      break;
    case 'platano':
      for (let i = 0; i < 6; i++) {
        const a = -0.7 + i * 0.28;
        m.sphere(0.075 - Math.abs(i - 2.5) * 0.006, i === 0 || i === 5 ? '#8a6a3a' : '#f7cf5c', Math.sin(a) * 0.36, 0.07, Math.cos(a) * 0.36 - 0.3, { seg: 10, segY: 7 });
      }
      break;
    case 'cebollitas':
      for (const z of [-0.12, 0, 0.12]) {
        m.sphere(0.075, '#faf6ee', -0.14, 0.075, z);
        m.cyl(0.022, 0.03, 0.34, '#8fd07a', 0.08, 0.06, z, { rz: Math.PI / 2 });
      }
      break;
    case 'nopal':
      m.sphere(0.22, '#7cc472', 0, 0.05, 0, { sx: 1.35, sy: 0.2 });
      for (let i = 0; i < 7; i++) m.sphere(0.018, '#d8f3c8', Math.cos(i * 2.4) * 0.17, 0.095, Math.sin(i * 2.4) * 0.12);
      break;
    case 'tortilla':
    default:
      m.cyl(0.27, 0.27, 0.03, '#f5e6bd', 0, 0.03, 0, { seg: 22 });
      for (let i = 0; i < 6; i++) m.cyl(0.03, 0.03, 0.01, '#dcb87a', Math.cos(i * 1.9) * 0.15, 0.048, Math.sin(i * 1.9) * 0.15, { seg: 8 });
      break;
  }
  return m.geometry();
}

const WHITE = new THREE.Color('#ffffff'), BURNT = new THREE.Color('#4a3d38'), tmpC = new THREE.Color();

class AsadoMode extends BaseMode {
  static info = {
    key: 'asado',
    name: 'Asado cooperativo',
    icon: '🔥',
    desc: 'Tacos, baleadas, elotes y plátano con quesillo. ¡Volteen a tiempo y sirvan antes de que se queme!',
    options: [
      { key: 'solo', label: '🔥 Asar yo solit@', sub: '2 minutos y medio' },
      { key: 'pareja', label: '💞 Asar juntos', sub: '3 minutos, más pedidos', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.records.asado ? `🏆 Récord: ${d.records.asado} puntos` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    this.rng = mulberry32(this.seed);
    this.duration = this.together ? 180 : 150;
    this.phase = 'count';
    this.timeLeft = this.duration;
    this.score = 0;
    this.combo = 0;
    this.served = 0;
    this.perfect = 0;
    this.missed = 0;
    this.grill = new Array(SLOTS.length).fill(null);
    this.tray = new Array(TRAY.length).fill(null);
    this.orders = [];
    this.nextOrderIn = 1.5;
    this.orderSeq = 1;
    this.itemSeq = 1;
    this.fx = [];
    this.fxSeq = 0;
    this.lastFx = 0;
    this.sendT = 0;
    this.geos = {};

    this.buildScene();
    this.buildUI();
    game.audio.music('asado');
    const first = !game.profile.seen?.asadoHelp;
    if (first) {
      this.msg('Toca un ingrediente para asarlo 🔥', 2400);
      this.later(2500, () => this.msg('Tócalo para voltear 🔄 y servir ✨', 2600));
      game.profile.seen = game.profile.seen || {};
      game.profile.seen.asadoHelp = 1;
      game.saveProfile();
    }
    this.later(this.together ? 1500 : first ? 5200 : 300, () => this.countdown(() => (this.phase = 'play')));
  }

  // ---------- escena ----------
  buildScene() {
    const s = this.scene;
    s.background = gradientBackground('#a9d8ff', '#ffe6d6');
    softLights(s, { sun: [4, 10, 7] });
    this.camera.fov = 50;
    this.camera.position.set(0, 4.35, 4.3);
    this.camera.lookAt(0, 0.62, -0.42);

    // isla flotante con pasto
    const ground = new MB();
    ground.cyl(7.5, 7.5, 0.5, '#bfe8b0', 0, -0.25, -1, { seg: 32 });
    ground.cone(7.4, 3.2, '#e9d3bf', 0, -2.1, -1, { rx: Math.PI, seg: 24 });
    for (let i = 0; i < 18; i++) {
      const a = i * 2.3, r = 3.2 + (i % 5) * 0.8;
      ground.sphere(0.07, ['#ffb3c7', '#fff1a8', '#cdb8f5', '#ffffff'][i % 4], Math.cos(a) * r, 0.04, Math.sin(a) * r - 1.5, { seg: 6, segY: 5 });
    }
    s.add(ground.mesh());

    // parrilla de ladrillo pastel
    const gr = new MB();
    gr.box(3.4, 0.82, 1.7, '#ffbfcf', 0, 0.41, 0, { r: 0.08 });
    gr.box(3.5, 0.08, 1.8, '#ff9eb9', 0, 0.84, 0, { r: 0.03 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) gr.box(0.7, 0.012, 0.01, '#ffe3ea', -1.2 + i * 0.8 + j * 0.4, 0.2 + j * 0.28, 0.855);
    for (let i = 0; i < 15; i++) gr.box(0.035, 0.035, 1.5, '#5d5662', -1.4 + i * 0.2, 0.9, 0);
    gr.box(3.0, 0.035, 0.035, '#5d5662', 0, 0.9, 0.7);
    gr.box(3.0, 0.035, 0.035, '#5d5662', 0, 0.9, -0.7);
    s.add(gr.mesh());
    this.coalMat = new THREE.MeshBasicMaterial({ color: 0xff8a4a, transparent: true, opacity: 0.85 });
    const coals = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.4), this.coalMat);
    coals.rotation.x = -Math.PI / 2;
    coals.position.y = 0.865;
    s.add(coals);
    this.coalLight = new THREE.PointLight(0xffa060, 1.2, 4, 2);
    this.coalLight.position.set(0, 1.3, 0.2);
    s.add(this.coalLight);

    // charola para lo que ya está listo
    const tr = new MB();
    tr.box(1.35, 0.06, 1.0, '#e8c39a', 2.45, 0.8, 0, { r: 0.03 });
    for (const [x, z] of [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4]]) tr.cyl(0.04, 0.04, 0.78, '#c99d74', 2.45 + x, 0.39, z);
    s.add(tr.mesh());
    const lbl = textSprite('Charola', { size: 30, scale: 0.009 });
    lbl.position.set(2.45, 1.32, -0.45);
    s.add(lbl);

    // mesita de complementos
    const tb = new MB();
    tb.box(1.3, 0.06, 1.0, '#fff1e0', -2.5, 0.78, 0, { r: 0.03 });
    for (const [x, z] of [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4]]) tb.cyl(0.04, 0.04, 0.76, '#e8c39a', -2.5 + x, 0.38, z);
    const bowls = [['#7a4a3a', -0.3, -0.22], ['#fff3c8', 0.3, -0.22], ['#e0414f', -0.3, 0.22], ['#ff8a6a', 0.3, 0.22]];
    for (const [c, x, z] of bowls) {
      tb.cyl(0.2, 0.14, 0.14, '#ffffff', -2.5 + x, 0.88, z, { seg: 14 });
      tb.cyl(0.17, 0.17, 0.02, c, -2.5 + x, 0.95, z, { seg: 14 });
    }
    s.add(tb.mesh());

    // papel picado de colores
    const pp = new MB();
    const cols = ['#ff9ec4', '#9fd0ff', '#cdb8f5', '#a8ecd0', '#ffe27a', '#ffffff'];
    for (const [y, z] of [[3.9, -4.4], [3.5, -5.2]]) {
      for (let i = 0; i < 22; i++) {
        const x = -5.2 + i * 0.5;
        const sag = -0.35 * (1 - Math.pow((x / 5.4), 2));
        pp.box(0.34, 0.4, 0.01, cols[i % cols.length], x, y + sag - 0.2, z, { rz: Math.sin(i) * 0.06 });
      }
      pp.box(10.6, 0.015, 0.015, '#ffffff', 0, y - 0.12, z);
    }
    for (const x of [-5.4, 5.4]) pp.cyl(0.06, 0.07, 4.0, '#e8c39a', x, 2.0, -4.8);
    this.papel = pp.mesh(makeToonVC({ side: THREE.DoubleSide }));
    s.add(this.papel);

    // cocineros
    const g = this.game;
    this.me = new Avatar(g.profile.look, g.profile.name);
    this.me.root.position.set(this.together && !this.host ? 1.0 : -1.0, 0, -1.95);
    s.add(this.me.root);
    if (this.together) {
      const p = this.session.partner();
      this.mate = new Avatar(p?.look || {}, p?.name || 'Pareja');
      this.mate.root.position.set(this.host ? 1.0 : -1.0, 0, -1.95);
      s.add(this.mate.root);
    } else {
      const P = g.profile.pet;
      this.petMesh = buildPet(P.kind, P.color, P.accent);
      this.petMesh.position.set(-1.95, 0, 1.25);
      this.petMesh.rotation.y = 0.5;
      s.add(this.petMesh);
      const hat = new MB();
      hat.cyl(0.22, 0.2, 0.08, '#ffffff', 0, 0, 0);
      hat.sphere(0.22, '#ffffff', 0, 0.15, 0, { sy: 0.8 });
      this.chef = hat.mesh();
      this.petMesh.add(this.chef);
      this.chef.position.set(0, P.kind === 'poodle' ? 0.74 : 0.62, 0.12);
      this.chef.scale.setScalar(0.62);
    }

    // marcadores de estado sobre cada lugar
    this.barBg = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false });
    this.barGeo = new THREE.PlaneGeometry(0.6, 0.07);
    this.slotUI = SLOTS.map((p) => {
      const g = new THREE.Group();
      g.position.set(p.x, 1.22, p.z);
      const bg = new THREE.Mesh(this.barGeo, this.barBg);
      bg.renderOrder = 20;
      const fillMat = new THREE.MeshBasicMaterial({ color: 0x7fd8a6, depthTest: false });
      const fill = new THREE.Mesh(this.barGeo, fillMat);
      fill.renderOrder = 21;
      fill.position.z = 0.001;
      g.add(bg, fill);
      g.visible = false;
      s.add(g);
      return { g, fill, fillMat, icon: null, iconKey: '' };
    });
    this.icons = {};
    for (const [k, t] of [['flip', '🔄'], ['ready', '✨'], ['hot', '💨'], ['burnt', '🗑️'], ['wait', '⏳']]) {
      const sp = textSprite(t, { size: 44, bg: 'rgba(255,255,255,0.9)', scale: 0.0085, pad: 8 });
      this.icons[k] = sp.material;
    }
  }

  buildUI() {
    const L = this.layer;
    this.scoreEl = h('div', { class: 'mg-score right' },
      h('div', { class: 'box' }, h('b', {}, (this.scoreV = h('span', {}, '0'))), 'puntos'),
      h('div', { class: 'box' }, h('b', {}, (this.timeV = h('span', {}, '2:30'))), 'tiempo'),
      (this.comboBox = h('div', { class: 'box combo', style: { display: 'none' } }, h('b', {}, (this.comboV = h('span', {}, 'x1'))), 'racha'))
    );
    this.ordersEl = h('div', { class: 'orders' });
    this.ingBar = h('div', { class: 'ing-bar' });
    this.ingBtns = {};
    for (const k of GRILL_KEYS) this.ingBtns[k] = this.ingButton(k, this.ingBar, () => this.act({ a: 'add', k }));
    this.sideCol = h('div', { class: 'side-col' });
    for (const k of SIDE_KEYS) this.ingBtns[k] = this.ingButton(k, this.sideCol, () => this.act({ a: 'side', k }));
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    L.append(this.scoreEl, this.ordersEl, this.ingBar, this.sideCol, this.msgEl);
    this.exitBtn.style.top = 'calc(8px + var(--sat))';
  }

  ingButton(k, parent, fn) {
    const it = ING[k];
    const b = h('div', { class: 'ing' }, it.icon, h('small', {}, it.name));
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.classList.add('on');
      if (!this.ended && !this.game.ui.modalOpen) fn();
    });
    const up = () => b.classList.remove('on');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    parent.appendChild(b);
    return b;
  }

  msg(text, ms = 1600) {
    this.msgEl.textContent = text;
    this.msgEl.style.opacity = 1;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => this.msgEl && (this.msgEl.style.opacity = 0), ms);
  }

  // ---------- acciones (las del otro teléfono llegan igual) ----------
  act(a) {
    if (this.phase !== 'play') return;
    this.me.act();
    if (this.host) this.apply(a, 'h');
    else {
      this.send({ t: 'a', a: a.a, ing: a.k, slot: a.slot, tray: a.tray });
      if (a.a === 'tap') this.ring(a.slot, a.tray, false);
      this.sfx('pop', { pitch: 1.1 });
    }
  }

  onTap(e) {
    const hit = this.pick(e.x, e.y);
    if (!hit) return;
    this.act({ a: 'tap', slot: hit.slot, tray: hit.tray });
  }

  pick(x, y) {
    let best = null, bd = 1e9;
    const v = new THREE.Vector3();
    const test = (p, slot, tray) => {
      v.copy(p).project(this.camera);
      const sx = (v.x + 1) * 0.5 * innerWidth, sy = (1 - v.y) * 0.5 * innerHeight;
      const d = Math.hypot(sx - x, sy - y);
      if (d < bd) {
        bd = d;
        best = { slot, tray };
      }
    };
    SLOTS.forEach((p, i) => test(p, i, false));
    TRAY.forEach((p, i) => test(p, i, true));
    const lim = Math.max(60, innerWidth * 0.075);
    return bd < lim ? best : null;
  }

  fxPush(type, a = 0, b = 0) {
    this.fx.push([++this.fxSeq, type, a, b]);
    if (this.fx.length > 30) this.fx.shift();
    this.playFx([this.fxSeq, type, a, b], true);
  }

  apply(a, who) {
    if (this.phase !== 'play') return;
    if (a.a === 'add') {
      const k = a.k;
      if (!ING[k] || ING[k].side) return;
      const i = this.grill.indexOf(null);
      if (i < 0) return this.fxPush('full', 0, who === 'h' ? 0 : 1);
      this.grill[i] = { id: this.itemSeq++, k, stage: 0, p: 0, q0: '', burnt: false, flipT: 0 };
      this.fxPush('add', i, who === 'h' ? 0 : 1);
    } else if (a.a === 'side') {
      const k = a.k;
      if (!ING[k] || !ING[k].side) return;
      if (this.assign(k, 'ok')) this.fxPush('side', SIDE_KEYS.indexOf(k), who === 'h' ? 0 : 1);
      else this.fxPush('nobody', SIDE_KEYS.indexOf(k) + 100, who === 'h' ? 0 : 1);
    } else if (a.a === 'tap') {
      if (a.tray) {
        const t = this.tray[a.slot | 0];
        if (!t) return;
        this.tray[a.slot | 0] = null;
        this.fxPush('trash', 100 + (a.slot | 0), who === 'h' ? 0 : 1);
        return;
      }
      const i = a.slot | 0;
      const it = this.grill[i];
      this.fxPush('tap', i, who === 'h' ? 0 : 1);
      if (!it) return;
      const info = ING[it.k];
      if (it.burnt) {
        this.grill[i] = null;
        this.fxPush('trash', i, who === 'h' ? 0 : 1);
        return;
      }
      if (info.stages === 2 && it.stage === 0) {
        if (it.p < 0.5) return this.fxPush('early', i, who === 'h' ? 0 : 1);
        it.q0 = it.p >= READY && it.p <= PERFECT_END ? 'perfect' : 'ok';
        it.stage = 1;
        it.p = 0;
        it.flipT = 0.35;
        this.fxPush('flip', i, it.q0 === 'perfect' ? 1 : 0);
        return;
      }
      if (it.p < READY) return this.fxPush('early', i, who === 'h' ? 0 : 1);
      const q = it.p <= PERFECT_END && (info.stages === 1 || it.q0 === 'perfect') ? 'perfect' : 'ok';
      if (this.assign(it.k, q)) {
        this.grill[i] = null;
        this.fxPush('take', i, q === 'perfect' ? 1 : 0);
      } else {
        const ti = this.tray.indexOf(null);
        if (ti < 0) return this.fxPush('trayFull', i, 0);
        this.tray[ti] = { k: it.k, q };
        this.grill[i] = null;
        this.fxPush('toTray', i, ti);
      }
    }
  }

  // Da el ingrediente al pedido más antiguo que lo necesite.
  assign(k, q) {
    for (const o of this.orders) {
      if (o.gone) continue;
      const n = o.need.find((x) => x.k === k && !x.done);
      if (n) {
        n.done = true;
        n.q = q;
        if (o.need.every((x) => x.done)) this.serve(o);
        return true;
      }
    }
    return false;
  }

  serve(o) {
    o.gone = 'served';
    const comps = o.need.length;
    const perf = o.need.filter((x) => x.q === 'perfect' && ING[x.k] && !ING[x.k].side).length;
    this.combo++;
    const mult = 1 + Math.min(this.combo - 1, 5) * 0.1;
    const pts = Math.round((14 * comps + perf * 8 + Math.round((o.left / o.pat) * 20)) * mult);
    this.score += pts;
    this.served++;
    this.perfect += perf;
    this.fxPush('served', o.id, pts);
  }

  spawnOrder() {
    const lvl = this.level();
    const pool = RECIPES.filter((r) => r.lvl <= lvl);
    // un poco más de peso a lo nuevo del nivel
    const pick = this.rng() < 0.35 ? pool.filter((r) => r.lvl === lvl) : pool;
    const r = (pick.length ? pick : pool)[Math.floor(this.rng() * (pick.length ? pick : pool).length)];
    const pat = 24 + r.need.length * 7 - lvl * 2 + (this.together ? 2 : 0);
    const o = { id: this.orderSeq++, r: r.key, need: r.need.map((k) => ({ k, done: false, q: '' })), pat, left: pat, who: CUSTOMERS[Math.floor(this.rng() * CUSTOMERS.length)] };
    this.orders.push(o);
    // lo que ya esperaba en la charola se usa de una vez
    for (let i = 0; i < this.tray.length; i++) {
      const t = this.tray[i];
      if (!t) continue;
      const n = o.need.find((x) => x.k === t.k && !x.done);
      if (n) {
        n.done = true;
        n.q = t.q;
        this.tray[i] = null;
      }
    }
    if (o.need.every((x) => x.done)) this.serve(o);
    this.fxPush('order', o.id, 0);
  }

  level() {
    const el = this.duration - this.timeLeft;
    return el < 25 ? 0 : el < 60 ? 1 : el < 100 ? 2 : 3;
  }

  // ---------- simulación (solo el anfitrión) ----------
  simulate(dt) {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    for (let i = 0; i < this.grill.length; i++) {
      const it = this.grill[i];
      if (!it || it.burnt) continue;
      it.p += dt / ING[it.k].T;
      if (it.p >= BURN) {
        it.burnt = true;
        this.combo = 0;
        this.fxPush('burn', i, 0);
      }
    }
    for (const o of this.orders) {
      if (o.gone) continue;
      o.left -= dt;
      if (o.left <= 0) {
        o.gone = 'left';
        this.missed++;
        this.combo = 0;
        this.fxPush('miss', o.id, 0);
      }
    }
    for (const o of this.orders) if (o.gone) o.goneT = (o.goneT ?? 0.45) - dt;
    this.orders = this.orders.filter((o) => !o.gone || o.goneT > 0);
    const active = this.orders.filter((o) => !o.gone).length;
    const max = this.together ? 5 : 4;
    this.nextOrderIn -= dt;
    if (this.nextOrderIn <= 0 && this.timeLeft > 8) {
      if (active < max) this.spawnOrder();
      const el = this.duration - this.timeLeft;
      const base = this.together ? 6.2 : 7.8;
      this.nextOrderIn = Math.max(this.together ? 3.4 : 4.4, base - el * 0.03) * (active === 0 ? 0.4 : 1);
    }
    if (active === 0 && this.nextOrderIn > 1.2) this.nextOrderIn = 1.2;
    if (this.timeLeft <= 0) this.endRound();
  }

  snapshot() {
    return {
      t: 's',
      tm: Math.round(this.timeLeft * 10) / 10,
      sc: this.score,
      cb: this.combo,
      g: this.grill.map((it) => (it ? [it.id, it.k, it.stage, Math.round(it.p * 100) / 100, it.burnt ? 1 : 0, it.q0 === 'perfect' ? 1 : 0] : 0)),
      tr: this.tray.map((t) => (t ? t.k : 0)),
      o: this.orders.map((o) => [o.id, o.r, o.need.map((x) => (x.done ? 1 : 0)).join(''), Math.round(o.left * 10) / 10, o.pat, o.who, o.gone || '']),
      fx: this.fx.slice(-12),
    };
  }

  onMsg(d) {
    if (d.t === 'a' && this.host) {
      this.mate?.act();
      this.apply({ a: d.a, k: d.ing, slot: d.slot, tray: d.tray }, 'g');
    } else if (d.t === 's' && !this.host) {
      this.applySnapshot(d);
    } else if (d.t === 'end' && !this.host) {
      this.showEnd(d);
    }
  }

  applySnapshot(d) {
    if (this.phase === 'count') this.phase = 'play';
    this.timeLeft = d.tm;
    this.score = d.sc;
    this.combo = d.cb;
    this.grill = d.g.map((x) => (x ? { id: x[0], k: x[1], stage: x[2], p: x[3], burnt: !!x[4], q0: x[5] ? 'perfect' : '', flipT: 0 } : null));
    this.tray = d.tr.map((k) => (k ? { k, q: 'ok' } : null));
    const prev = new Map(this.orders.map((o) => [o.id, o]));
    this.orders = d.o.map((x) => {
      const r = RECIPE[x[1]];
      const o = prev.get(x[0]) || { id: x[0], r: x[1], who: x[5] };
      o.need = r.need.map((k, i) => ({ k, done: x[2][i] === '1' }));
      o.left = x[3];
      o.pat = x[4];
      o.gone = x[6] || false;
      return o;
    });
    for (const f of d.fx) if (f[0] > this.lastFx) this.playFx(f, false);
    this.lastFx = Math.max(this.lastFx, ...d.fx.map((f) => f[0]), 0);
  }

  // Efectos (sonidos, partículas, avisos). mine: lo generó este teléfono.
  playFx(f, local) {
    if (local) this.lastFx = f[0];
    const [, type, a, b] = f;
    const P = (i) => SLOTS[i] || SLOTS[0];
    const fromPartner = (this.host && b === 1) || (!this.host && b === 0);
    if (fromPartner && (type === 'add' || type === 'side' || type === 'tap')) this.mate?.act();
    switch (type) {
      case 'add':
        this.sfx('sizzle');
        this.particles.burst(P(a).x, P(a).y + 0.1, P(a).z, '#ffffff', 6, { speed: 0.8, life: 0.6, grav: -1.5, up: 0.6 });
        if (this.together && fromPartner) this.ring(a, false, true);
        break;
      case 'flip':
        this.sfx('flip');
        if (b) this.particles.sparkle(P(a).x, P(a).y + 0.3, P(a).z, 8);
        break;
      case 'take':
        this.sfx('ding');
        if (b) this.particles.sparkle(P(a).x, P(a).y + 0.3, P(a).z, 10);
        break;
      case 'toTray':
        this.sfx('pop');
        break;
      case 'trayFull':
        this.sfx('error');
        this.msg('¡La charola está llena!', 1200);
        break;
      case 'full':
        this.sfx('error');
        if (!fromPartner) this.msg('¡La parrilla está llena!', 1200);
        break;
      case 'early':
        if (!fromPartner) {
          this.sfx('error');
          this.msg('Todavía está crudito 🙈', 1000);
        }
        break;
      case 'burn':
        this.sfx('burn');
        this.particles.burst(P(a).x, P(a).y + 0.2, P(a).z, '#6b5f66', 14, { speed: 1, life: 1.2, grav: -2, up: 1.2 });
        this.msg('¡Se quemó! Tócalo para tirarlo 🗑️', 1500);
        break;
      case 'trash':
        this.sfx('poof');
        break;
      case 'side':
        this.sfx('pop', { pitch: 1.3 });
        break;
      case 'nobody':
        if (!fromPartner) {
          this.sfx('error');
          this.msg(`Nadie pidió ${ING[SIDE_KEYS[a - 100]]?.name.toLowerCase() || 'eso'}`, 1100);
        }
        break;
      case 'tap':
        if (this.together && fromPartner) this.ring(a, false, true);
        break;
      case 'order':
        this.sfx('bell', { vol: 0.5 });
        break;
      case 'served':
        this.sfx('coin');
        this.particles.confetti(0, 1.6, 0.4, 24);
        this.msg(`¡Servido! +${b}`, 900);
        this.me.playEmote('celebrar', 0.9);
        break;
      case 'miss':
        this.sfx('lose', { vol: 0.5 });
        this.msg('Un cliente se fue con hambre 🥺', 1300);
        break;
      default:
        break;
    }
  }

  ring(i, tray, partner) {
    const p = (tray ? TRAY : SLOTS)[i];
    if (!p) return;
    const v = p.clone().project(this.camera);
    const el = h('div', { class: `tap-ring ${partner ? 'partner' : ''}` });
    el.style.left = `${(v.x + 1) * 0.5 * innerWidth}px`;
    el.style.top = `${(1 - v.y) * 0.5 * innerHeight}px`;
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 520);
  }

  endRound() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    const d = { t: 'end', score: this.score, served: this.served, perfect: this.perfect, missed: this.missed };
    this.send(d);
    this.showEnd(d);
  }

  showEnd(d) {
    this.phase = 'end';
    const g = this.game;
    const rating = d.score >= 900 ? 3 : d.score >= 550 ? 2 : d.score >= 250 ? 1 : 0;
    const best = g.world.data.records.asado || 0;
    g.record('asado', d.score);
    this.stat('asadoServed', d.served);
    this.stat('asadoPerfect', d.perfect);
    this.stat('asadoGames', 1);
    const stars = clamp(Math.round(d.score / 14), 4, 90);
    this.later(700, () =>
      this.results({
        title: `${'⭐'.repeat(rating) || '🔥'} ¡Se acabó el asado!`,
        sub: d.score > best && best > 0 ? '¡Nuevo récord! 🏆' : rating === 3 ? '¡Parrilleros legendarios!' : rating === 2 ? '¡Qué rico les quedó!' : 'Buen intento, ¡a la próxima!',
        lines: [['Puntos', d.score], ['Pedidos servidos', d.served], ['En su punto', d.perfect], ['Clientes que se fueron', d.missed]],
        stars,
        why: 'asado',
      })
    );
  }

  // ---------- cada cuadro ----------
  tick(dt) {
    // en solitario, el juego se pausa mientras hay una ventana abierta
    if (!this.together && this.game.ui.modalOpen && this.phase === 'play') dt = 0;
    if (this.phase === 'play') {
      if (this.host) {
        this.simulate(dt);
        this.sendT -= dt;
        if (this.together && this.sendT <= 0) {
          this.sendT = 0.1;
          this.send(this.snapshot());
        }
      } else {
        // entre fotos del anfitrión, la comida sigue cocinándose
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        for (const it of this.grill) if (it && !it.burnt) it.p += dt / ING[it.k].T;
        for (const o of this.orders) if (!o.gone) o.left -= dt;
      }
    }
    this.renderFood(dt);
    this.renderUI();
    const k = this.t;
    this.coalMat.opacity = 0.7 + Math.sin(k * 7) * 0.08 + Math.sin(k * 13) * 0.05;
    this.coalLight.intensity = 1.1 + Math.sin(k * 9) * 0.15;
    this.me.update(dt, { speed: 0, onGround: true });
    this.mate?.update(dt, { speed: 0, onGround: true });
    if (this.petMesh) this.petMesh.position.y = Math.abs(Math.sin(k * 3)) * 0.04;
    this.papel.rotation.x = Math.sin(k * 1.3) * 0.015;
    // humito suave
    this.smokeT = (this.smokeT || 0) - dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.25;
      const busy = this.grill.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      if (busy.length) {
        const i = busy[Math.floor(Math.random() * busy.length)];
        const it = this.grill[i];
        const col = it.burnt ? '#5f5560' : it.p > PERFECT_END ? '#b9b0b8' : '#ffffff';
        this.particles.burst(SLOTS[i].x, SLOTS[i].y + 0.15, SLOTS[i].z, col, 2, { speed: 0.3, life: 1.1, grav: -1.2, up: 0.8 });
      }
    }
  }

  meshFor(k) {
    if (!this.geos[k]) this.geos[k] = foodGeometry(k);
    const m = new THREE.Mesh(this.geos[k], makeToonVC({ color: 0xffffff }));
    this.scene.add(m);
    return m;
  }

  renderFood(dt) {
    this.meshes = this.meshes || new Map();
    const alive = new Set();
    this.grill.forEach((it, i) => {
      const su = this.slotUI[i];
      if (!it) {
        su.g.visible = false;
        return;
      }
      const key = 'g' + it.id;
      alive.add(key);
      let m = this.meshes.get(key);
      if (!m) {
        m = this.meshFor(it.k);
        m.userData.stage = it.stage;
        m.position.copy(SLOTS[i]);
        m.position.y += 0.4;
        this.meshes.set(key, m);
      }
      if (m.userData.stage !== it.stage) {
        m.userData.stage = it.stage;
        m.userData.flip = 0.35;
      }
      // animación de volteo
      let fy = 0;
      if (m.userData.flip > 0) {
        m.userData.flip -= dt;
        const f = 1 - m.userData.flip / 0.35;
        m.rotation.x = Math.PI * f * (it.stage % 2 ? 1 : 0) + (it.stage % 2 ? 0 : 0);
        fy = Math.sin(f * Math.PI) * 0.35;
      } else m.rotation.x = 0;
      const ty = SLOTS[i].y + fy;
      m.position.x = SLOTS[i].x;
      m.position.z = SLOTS[i].z;
      m.position.y = lerp(m.position.y, ty, Math.min(1, dt * 14));
      // color según el punto
      const info = ING[it.k];
      const total = info.stages === 2 ? (it.stage === 0 ? it.p * 0.5 : 0.5 + it.p * 0.5) : it.p;
      const cook = tmpC.set(info.cook);
      if (it.burnt) m.material.color.copy(BURNT);
      else if (it.p > PERFECT_END) m.material.color.copy(cook).lerp(BURNT, clamp((it.p - PERFECT_END) / (BURN - PERFECT_END), 0, 1) * 0.8);
      else m.material.color.copy(WHITE).lerp(cook, clamp(total / (info.stages === 2 ? 1 : READY), 0, 1));
      // barrita e icono
      su.g.visible = true;
      su.g.quaternion.copy(this.camera.quaternion);
      const fr = clamp(it.p / BURN, 0, 1);
      su.fill.scale.x = Math.max(0.001, fr);
      su.fill.position.x = -0.3 * (1 - fr);
      su.fillMat.color.set(it.burnt ? '#6b5f66' : it.p < READY ? '#ffd36b' : it.p <= PERFECT_END ? '#7fd8a6' : '#ff8f8f');
      const st = it.burnt ? 'burnt' : info.stages === 2 && it.stage === 0 ? (it.p >= READY ? 'flip' : '') : it.p >= READY ? (it.p > PERFECT_END ? 'hot' : 'ready') : '';
      if (st !== su.iconKey) {
        su.iconKey = st;
        if (su.icon) {
          su.g.remove(su.icon);
          su.icon = null;
        }
        if (st) {
          su.icon = new THREE.Sprite(this.icons[st]);
          su.icon.scale.set(0.42, 0.42, 1);
          su.icon.position.set(0, 0.24, 0);
          su.icon.renderOrder = 22;
          su.g.add(su.icon);
        }
      }
      if (su.icon) {
        const pulse = st === 'flip' || st === 'ready' || st === 'hot' ? 1 + Math.sin(this.t * 10) * 0.08 : 1;
        su.icon.scale.set(0.42 * pulse, 0.42 * pulse, 1);
      }
    });
    this.tray.forEach((t, i) => {
      if (!t) return;
      const key = `t${i}${t.k}`;
      alive.add(key);
      let m = this.meshes.get(key);
      if (!m) {
        m = this.meshFor(t.k);
        m.material.color.set(ING[t.k].cook);
        m.scale.setScalar(0.85);
        m.position.copy(TRAY[i]);
        this.meshes.set(key, m);
      }
    });
    for (const [key, m] of this.meshes) {
      if (alive.has(key)) continue;
      this.scene.remove(m);
      m.material.dispose();
      this.meshes.delete(key);
    }
  }

  renderUI() {
    const t = Math.ceil(this.timeLeft);
    const tl = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (this.timeV.textContent !== tl) this.timeV.textContent = tl;
    const sc = String(this.score);
    if (this.scoreV.textContent !== sc) this.scoreV.textContent = sc;
    const mult = this.combo > 1 ? `x${(1 + Math.min(this.combo - 1, 5) * 0.1).toFixed(1)}` : '';
    this.comboBox.style.display = mult ? '' : 'none';
    if (mult && this.comboV.textContent !== mult) this.comboV.textContent = mult;
    // pedidos
    const want = new Set();
    this.orderEls = this.orderEls || new Map();
    const seen = new Set();
    for (const o of this.orders) {
      seen.add(o.id);
      let el = this.orderEls.get(o.id);
      const r = RECIPE[o.r];
      if (!el) {
        const needEl = h('div', { class: 'need' });
        const bar = h('div');
        el = h('div', { class: 'order' }, h('span', { class: 'who' }, o.who), h('div', { class: 'nm' }, `${r.f} ${r.name}`), needEl, h('div', { class: 'tb' }, bar));
        el._need = needEl;
        el._bar = bar;
        el._sig = '';
        this.orderEls.set(o.id, el);
        this.ordersEl.appendChild(el);
      }
      const sig = o.need.map((x) => (x.done ? 1 : 0)).join('');
      if (sig !== el._sig) {
        el._sig = sig;
        el._need.innerHTML = '';
        for (const x of o.need) el._need.appendChild(h('span', { class: x.done ? 'ok' : '' }, ING[x.k].icon));
      }
      const fr = clamp(o.left / o.pat, 0, 1);
      el._bar.style.width = `${fr * 100}%`;
      el.classList.toggle('hurry', fr < 0.3);
      if (o.gone && !el.classList.contains('leaving')) el.classList.add('leaving');
      if (!o.gone) for (const x of o.need) if (!x.done) want.add(x.k);
    }
    for (const [id, el] of this.orderEls) {
      if (!seen.has(id)) {
        el.remove();
        this.orderEls.delete(id);
      }
    }
    for (const [k, b] of Object.entries(this.ingBtns)) b.classList.toggle('need', want.has(k));
  }

  cleanup() {
    clearTimeout(this.msgTimer);
    for (const g of Object.values(this.geos)) g.dispose();
    for (const m of this.meshes?.values() || []) m.material.dispose();
    for (const su of this.slotUI) su.fillMat.dispose();
    for (const mat of Object.values(this.icons)) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.barGeo.dispose();
    this.barBg.dispose();
    this.coalMat.dispose();
    this.papel.material.dispose();
    this.scene.background?.dispose?.();
    this.me.dispose();
    this.mate?.dispose();
  }
}

registerMode(AsadoMode);
export default AsadoMode;
