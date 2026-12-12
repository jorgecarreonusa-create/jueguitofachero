// Noche de defensa: los Gruñones llegan a la isla a robarse el brillo del
// Lucero. Primero se preparan (barricadas, trampas, cámaras y un dron para
// ver por dónde vienen) y luego llegan las oleadas. Nadie se lastima: los
// Gruñones se calman con burbujas, malvaviscos o confeti y se van flotando
// convertidos en destellos.
//
// Se juega sobre la isla de verdad. El anfitrión manda: mueve a los Gruñones,
// decide los golpes y el mareo; el otro teléfono dibuja lo que le llega y
// manda sus disparos y sus gadgets.
import * as THREE from 'three';
import { BaseMode } from './base.js';
import { registerMode } from './registry.js';
import { h, clamp, lerp, damp, dampAngle } from '../core/util.js';
import { MB, toonVC, textSprite } from '../world/models.js';
import { mulberry32 } from '../../shared/rng.js';
import { levelFromXp, SHOP, isUnlocked } from '../game/progression.js';
import { LUCERO, HEART_ZONE, WORLD_X, WORLD_Z } from '../../shared/constants.js';
import { ID, BLOCKS } from '../../shared/blocks.js';

const LX = LUCERO.x + 0.5, LZ = LUCERO.z + 0.5, LY = 12;
const GEM_Y = LY + 2.15;
const PREP = 75;
const REST = 7;
const SNAP_HZ = 8;

// ---------- Gruñones (todos originales) ----------
const TYPES = [
  { key: 'nube', name: 'Nubarrón', hp: 3, speed: 2.1, fly: true, steal: 6, r: 0.6, stars: 1 },
  { key: 'gomita', name: 'Gomita', hp: 2, speed: 2.8, fly: false, steal: 8, r: 0.45, stars: 1 },
  { key: 'trueno', name: 'Truenito', hp: 7, speed: 1.5, fly: true, steal: 12, r: 0.8, stars: 3 },
  { key: 'jefe', name: 'Gran Nubarrón', hp: 36, speed: 0.85, fly: true, steal: 30, r: 1.7, stars: 15 },
];
const T = Object.fromEntries(TYPES.map((t, i) => [t.key, i]));

const WEAPONS = {
  burbujas: { icon: '🫧', name: 'Burbujas', rate: 0.2, dmg: 1, speed: 15, n: 1, spread: 0, life: 1.6, push: 0, r: 0.16 },
  malvavisco: { icon: '🍡', name: 'Malvaviscos', rate: 0.55, dmg: 3, speed: 11.5, n: 1, spread: 0, life: 2, push: 1.4, r: 0.22 },
  confeti: { icon: '🎉', name: 'Confeti', rate: 0.75, dmg: 1, speed: 13, n: 6, spread: 0.2, life: 0.8, push: 0.4, r: 0.12 },
};
const WEAPON_KEYS = Object.keys(WEAPONS);

const GADGETS = {
  barricada: { icon: '🧱', name: 'Barricada', cost: 1, hp: 8 },
  miel: { icon: '🍯', name: 'Miel', cost: 2 },
  burbuja: { icon: '🫧', name: 'Burbujota', cost: 2 },
  camara: { icon: '📷', name: 'Cámara', cost: 1 },
};
const GADGET_KEYS = Object.keys(GADGETS);

const GOMITA_COLORS = ['#ff7aa2', '#8fd16a', '#ffb347', '#b78cff'];

// ---------- modelos ----------
function face(m, z, { happy, y = 0, s = 1, dark = '#3d2a3a', blush = '#ff9ec4' }) {
  const ex = 0.13 * s;
  if (happy) {
    // ojitos cerrados ^^ y sonrisa
    m.torus(0.05 * s, 0.016 * s, dark, -ex, y + 0.03 * s, z, { arc: Math.PI, segT: 8 });
    m.torus(0.05 * s, 0.016 * s, dark, ex, y + 0.03 * s, z, { arc: Math.PI, segT: 8 });
    m.torus(0.06 * s, 0.017 * s, dark, 0, y - 0.09 * s, z, { arc: Math.PI, rz: Math.PI, segT: 8 });
    m.sphere(0.06 * s, blush, -ex * 1.9, y - 0.05 * s, z - 0.03, { sy: 0.55, sz: 0.4 });
    m.sphere(0.06 * s, blush, ex * 1.9, y - 0.05 * s, z - 0.03, { sy: 0.55, sz: 0.4 });
  } else {
    // ojitos enojados (tiernos) con cejas
    m.sphere(0.055 * s, dark, -ex, y + 0.02 * s, z, { sy: 1.25, sz: 0.6 });
    m.sphere(0.055 * s, dark, ex, y + 0.02 * s, z, { sy: 1.25, sz: 0.6 });
    m.sphere(0.018 * s, '#ffffff', -ex + 0.018 * s, y + 0.045 * s, z + 0.03 * s);
    m.sphere(0.018 * s, '#ffffff', ex + 0.018 * s, y + 0.045 * s, z + 0.03 * s);
    m.box(0.15 * s, 0.035 * s, 0.03 * s, dark, -ex, y + 0.13 * s, z + 0.01, { rz: -0.45 });
    m.box(0.15 * s, 0.035 * s, 0.03 * s, dark, ex, y + 0.13 * s, z + 0.01, { rz: 0.45 });
    m.torus(0.05 * s, 0.015 * s, dark, 0, y - 0.12 * s, z, { arc: Math.PI, segT: 8 });
    m.sphere(0.05 * s, blush, -ex * 1.9, y - 0.06 * s, z - 0.03, { sy: 0.5, sz: 0.4 });
    m.sphere(0.05 * s, blush, ex * 1.9, y - 0.06 * s, z - 0.03, { sy: 0.5, sz: 0.4 });
  }
}

function cloudModel(m, color, shade, happy, s = 1) {
  m.sphere(0.42 * s, color, 0, 0, 0, { seg: 14, segY: 10 });
  m.sphere(0.3 * s, color, -0.38 * s, -0.06 * s, 0);
  m.sphere(0.3 * s, color, 0.38 * s, -0.06 * s, 0);
  m.sphere(0.3 * s, color, -0.16 * s, 0.24 * s, -0.04 * s);
  m.sphere(0.27 * s, color, 0.2 * s, 0.22 * s, -0.02 * s);
  m.sphere(0.4 * s, shade, 0, -0.16 * s, -0.02 * s, { sy: 0.55 });
  face(m, 0.41 * s, { happy, s });
}

function buildEnemyGeo(type, happy, color) {
  const m = new MB();
  if (type === 'nube') {
    if (happy) cloudModel(m, '#ffffff', '#ffe6f0', true);
    else cloudModel(m, '#a49dcc', '#8b84b8', false);
  } else if (type === 'trueno' || type === 'jefe') {
    if (happy) cloudModel(m, '#fff6d6', '#ffe9a8', true, 1.35);
    else {
      cloudModel(m, '#7d77a8', '#6a6493', false, 1.35);
      // rayito de caricatura
      m.box(0.09, 0.3, 0.06, '#ffe066', 0.02, -0.62, 0.05, { rz: 0.5 });
      m.box(0.09, 0.28, 0.06, '#ffe066', 0.1, -0.86, 0.05, { rz: -0.55 });
      m.box(0.09, 0.2, 0.06, '#ffe066', 0.06, -1.04, 0.05, { rz: 0.45 });
    }
  } else {
    // gomita: gotita de gelatina
    const c = happy ? '#ffe3ef' : color;
    m.sphere(0.36, c, 0, 0.34, 0, { sy: 0.9, seg: 14, segY: 10 });
    m.cone(0.22, 0.34, c, 0, 0.72, 0, { seg: 12 });
    m.sphere(0.1, c, -0.16, 0.05, 0.06);
    m.sphere(0.1, c, 0.16, 0.05, 0.06);
    m.sphere(0.06, '#ffffff', -0.14, 0.52, 0.24);
    face(m, 0.33, { happy, y: 0.34 });
  }
  const g = m.geometry();
  g.userData.shared = true;
  return g;
}

function gadgetGeo(kind) {
  const m = new MB();
  if (kind === 'barricada') {
    // cerco de malvaviscos esponjosos
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.55;
      m.cyl(0.26, 0.26, 0.62, i === 1 ? '#ffd6e6' : '#fff6fa', x, 0.31, 0, { seg: 14 });
      m.cyl(0.26, 0.26, 0.5, i === 1 ? '#fff6fa' : '#ffd6e6', x + 0.27, 0.9, 0, { seg: 14 });
    }
    m.box(1.7, 0.08, 0.12, '#e8c39a', 0, 0.62, 0.16, { r: 0.03 });
  } else if (kind === 'miel') {
    m.cyl(1.45, 1.5, 0.05, '#ffcf5c', 0, 0.025, 0, { seg: 24 });
    m.cyl(0.9, 0.95, 0.06, '#ffd977', 0.3, 0.04, -0.2, { seg: 20 });
    m.cyl(0.2, 0.17, 0.3, '#e3a43b', 0, 0.2, 0);
    m.cyl(0.21, 0.21, 0.06, '#c9893b', 0, 0.36, 0);
    m.sphere(0.06, '#c9893b', 0, 0.42, 0);
  } else if (kind === 'burbuja') {
    m.cyl(0.42, 0.48, 0.16, '#a9d8ff', 0, 0.08, 0, { seg: 16 });
    m.cyl(0.3, 0.3, 0.05, '#ffffff', 0, 0.18, 0, { seg: 16 });
  } else if (kind === 'camara') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      m.cyl(0.03, 0.03, 0.95, '#c99d74', Math.sin(a) * 0.2, 0.45, Math.cos(a) * 0.2, { rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 });
    }
  } else if (kind === 'camaraHead') {
    m.box(0.36, 0.26, 0.3, '#ffb3c7', 0, 0, 0, { r: 0.07 });
    m.cyl(0.09, 0.1, 0.12, '#5a4668', 0, 0, 0.2, { rx: Math.PI / 2 });
    m.sphere(0.04, '#ff5f7a', 0.12, 0.1, 0.12);
  } else if (kind === 'dron') {
    m.box(0.36, 0.1, 0.36, '#a9d8ff', 0, 0, 0, { r: 0.04 });
    for (const [x, z] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]]) {
      m.cyl(0.02, 0.02, 0.12, '#5a4668', x, 0.06, z);
      m.cyl(0.14, 0.14, 0.015, '#ffffff', x, 0.12, z, { seg: 12 });
    }
    m.sphere(0.06, '#5a4668', 0, -0.05, 0.18);
  }
  const g = m.geometry();
  g.userData.shared = true;
  return g;
}

function ringTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(32, 32, 24, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.beginPath();
    g.moveTo(32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18);
    g.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class DefenseMode extends BaseMode {
  static usesIsland = true;
  static info = {
    key: 'defensa',
    name: 'Noche de defensa',
    icon: '🌙',
    desc: 'Los Gruñones quieren robarse el brillo del Lucero. ¡Prepárense con trampas y calmen a los Gruñones con burbujas!',
    autoTitle: '¡Se acercan los Gruñones!',
    autoText: 'Unas nubecitas gruñonas vienen por el brillo del Lucero. ¿Las esperamos?',
    options: [
      { key: 'solo', label: '🫧 Defender yo solit@', sub: 'Oleadas más tranquilas' },
      { key: 'pareja', label: '💞 Defender juntos', sub: 'Más Gruñones, más estrellitas', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.stats.nightsDefended ? `🌙 Noches defendidas: ${d.stats.nightsDefended}` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    const isl = this.island;
    this.rng = mulberry32(this.seed);
    this.level = levelFromXp(isl.data.islandXp || 0);
    this.waves = clamp(3 + Math.floor((this.level - 1) / 3), 3, 5);
    this.noBuild = true;
    this.interactLabel = 'defensa';
    this.speedMul = 1.05;

    // estado de la partida (el del anfitrión es el que vale)
    this.phase = 'prep';
    this.wave = 0;
    this.timer = PREP;
    this.lucero = 100;
    this.calmed = 0;
    this.escaped = 0;
    this.revives = 0;
    this.points = 7 + Math.min(6, this.level) + (this.together ? 4 : 0);
    this.ready = { me: false, partner: false };
    this.E = new Map();
    this.nextId = 1;
    this.queue = [];
    this.gadgets = [];
    this.nextGid = 1;
    this.projectiles = [];
    this.zaps = [];
    this.dz = [{ hits: 0, on: false, t: 0 }, { hits: 0, on: false, t: 0 }];
    this.meIdx = this.host ? 0 : 1;
    this.weapon = 'burbujas';
    this.fireCd = 0;
    this.droneT = 0;
    this.droneCd = 0;
    this.routeShowT = 0;
    this.reviveHold = 0;
    this.snapT = 0;
    this.lastSnap = null;
    this.camSeen = new Set();

    // rutas de los Gruñones (3 nubes de tormenta alrededor de la isla);
    // las gomitas aterrizan en un lugar con camino al Lucero (nunca por el corazón)
    this.buildHeights();
    const field = this.buildField(false);
    const reach = (x, z) => {
      const cx = Math.floor(x), cz = Math.floor(z);
      return cx >= 0 && cz >= 0 && cx < WORLD_X && cz < WORLD_Z && field[cz * WORLD_X + cx] !== Infinity && field[cz * WORLD_X + cx] > 6;
    };
    const base = this.rng() * Math.PI * 2;
    this.routes = [0, 1, 2].map((k) => {
      let a = base + (k * Math.PI * 2) / 3 + (this.rng() - 0.5) * 0.6;
      let land = null;
      for (const off of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8]) {
        const aa = a + off;
        for (let r = 24; r > 8 && !land; r -= 0.5) {
          const x = 31.5 + Math.cos(aa) * r, z = 31.5 + Math.sin(aa) * r;
          if (reach(x, z)) land = { x: Math.floor(x) + 0.5, y: this.hmap[Math.floor(z) * WORLD_X + Math.floor(x)], z: Math.floor(z) + 0.5 };
        }
        if (land) {
          a = aa;
          break;
        }
      }
      if (!land) land = { x: LX + Math.cos(a) * 8, y: LY, z: LZ + Math.sin(a) * 8 };
      return { a, x: 31.5 + Math.cos(a) * 33, y: 19, z: 31.5 + Math.sin(a) * 33, land };
    });

    this.buildAssets();
    this.buildUI();

    // el lanzador de burbujas en la mano
    isl.tool = 'blaster';
    isl.avatar.blaster.visible = true;
    isl.sendState(true);
    game.audio.music('defense');
    this.prevGemColor = isl.stations.luceroGem?.material.color.getHex();

    this.msg('🌙 ¡Prepárense!', 2600);
    this.later(2700, () => this.msg('Pongan trampas y usen el dron 🛸', 4200, true));
    if (!game.profile.seen?.defensaHelp) {
      game.profile.seen = game.profile.seen || {};
      game.profile.seen.defensaHelp = 1;
      game.profileDirty = true;
      this.later(400, () => this.help());
    }
  }

  // ---------- caminos de las gomitas ----------
  // Altura del suelo de cada columna de la isla (la isla no cambia durante la noche).
  buildHeights() {
    const vox = this.island.voxel;
    this.hmap = new Int16Array(WORLD_X * WORLD_Z);
    for (let z = 0; z < WORLD_Z; z++) for (let x = 0; x < WORLD_X; x++) this.hmap[z * WORLD_X + x] = vox.groundBelow(x + 0.5, 31, z + 0.5);
    this.fields = null;
  }

  // Distancia de cada casilla al Lucero caminando (con saltitos de 1 bloque).
  buildField(withBarricades) {
    const X = WORLD_X, Z = WORLD_Z, H = this.hmap;
    const blocked = new Uint8Array(X * Z);
    const hz = HEART_ZONE;
    for (let z = hz.z0 - 2; z <= hz.z1 + 2; z++) for (let x = hz.x0 - 2; x <= hz.x1 + 2; x++) if (x >= 0 && z >= 0 && x < X && z < Z) blocked[z * X + x] = 1;
    if (withBarricades) {
      for (const g of this.gadgets) {
        if (g.kind !== 'barricada' || g.hp <= 0) continue;
        const ax = Math.cos(g.yaw), az = -Math.sin(g.yaw);
        for (let t = -0.95; t <= 0.95; t += 0.2) {
          const x = Math.floor(g.x + ax * t), z = Math.floor(g.z + az * t);
          if (x >= 0 && z >= 0 && x < X && z < Z) blocked[z * X + x] = 1;
        }
      }
    }
    const dist = new Float32Array(X * Z).fill(Infinity);
    const start = Math.floor(LZ) * X + Math.floor(LX);
    dist[start] = 0;
    const q = new Int32Array(X * Z);
    let qh = 0, qt = 0;
    q[qt++] = start;
    while (qh < qt) {
      const cur = q[qh++];
      const cx = cur % X, cz = (cur / X) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= X || nz >= Z) continue;
        const nb = nz * X + nx;
        if (dist[nb] !== Infinity || blocked[nb] || H[nb] < 6) continue;
        // la gomita va de nb a cur: sube 1 bloque como mucho y baja hasta 3
        if (H[cur] - H[nb] > 1 || H[nb] - H[cur] > 3) continue;
        dist[nb] = dist[cur] + 1;
        q[qt++] = nb;
      }
    }
    return dist;
  }

  refreshFields() {
    this.fields = { b: this.buildField(true), n: this.buildField(false) };
  }

  // Hacia dónde dar el siguiente saltito.
  nextStep(e) {
    if (!this.fields) this.refreshFields();
    const X = WORLD_X, cx = Math.floor(e.x), cz = Math.floor(e.z);
    if (cx < 0 || cz < 0 || cx >= X || cz >= WORLD_Z) return null;
    const c = cz * X + cx;
    const f = this.fields.b[c] !== Infinity ? this.fields.b : this.fields.n[c] !== Infinity ? this.fields.n : null;
    if (!f) return null;
    if (f[c] <= 1) return { x: LX, z: LZ };
    let best = c, bd = f[c];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= X || nz >= WORLD_Z) continue;
      if (dx && dz && (f[cz * X + nx] === Infinity || f[nz * X + cx] === Infinity)) continue; // sin cortar esquinas
      const v = f[nz * X + nx] + (dx && dz ? 0.4 : 0);
      if (v < bd) {
        bd = v;
        best = nz * X + nx;
      }
    }
    if (best === c) return { x: LX, z: LZ };
    return { x: (best % X) + 0.5, z: ((best / X) | 0) + 0.5 };
  }

  heightAt(x, z) {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (cx < 0 || cz < 0 || cx >= WORLD_X || cz >= WORLD_Z) return -10;
    return this.hmap[cz * WORLD_X + cx];
  }

  // Busca una casilla del camino: unos pasos adelante, o la más cercana.
  leapTo(e, steps) {
    if (!this.fields) this.refreshFields();
    const X = WORLD_X, f = this.fields.n;
    let cx = Math.floor(e.x), cz = Math.floor(e.z);
    let target = null;
    if (cx >= 0 && cz >= 0 && cx < X && cz < WORLD_Z && f[cz * X + cx] !== Infinity && steps > 0) {
      let c = { x: e.x, z: e.z };
      for (let i = 0; i < steps; i++) {
        const n = this.nextStep({ x: c.x, z: c.z });
        if (!n) break;
        c = n;
      }
      target = c;
    } else {
      let bd = 1e9;
      for (let dz = -7; dz <= 7; dz++) {
        for (let dx = -7; dx <= 7; dx++) {
          const x = cx + dx, z = cz + dz;
          if (x < 0 || z < 0 || x >= X || z >= WORLD_Z) continue;
          const v = f[z * X + x];
          if (v === Infinity) continue;
          const d = dx * dx + dz * dz + v * 0.3;
          if (d < bd) {
            bd = d;
            target = { x: x + 0.5, z: z + 0.5 };
          }
        }
      }
    }
    if (!target) target = { x: LX, z: LZ };
    const ty = this.heightAt(target.x, target.z);
    e.phase = 'leap';
    e.leapT = 0;
    e.l0 = { x: e.x, y: e.y, z: e.z };
    e.l1 = { x: target.x, y: ty > 5 ? ty : LY, z: target.z };
    const d = Math.hypot(target.x - e.x, target.z - e.z);
    e.leapDur = clamp(0.5 + d * 0.08, 0.6, 1.2);
    e.leapH = Math.max(1.6, Math.abs(e.l1.y - e.l0.y) * 0.6 + 1.2);
    e.yaw = Math.atan2(target.x - e.x, target.z - e.z);
    this.sfx('jump', { vol: 0.35, pitch: 1.4 });
  }

  get blockMove() {
    return this.dz[this.meIdx].on || this.droneT > 0;
  }

  // ---------- modelos ----------
  buildAssets() {
    const root = this.root;
    const isl = this.island;
    this.geo = {
      nube: [buildEnemyGeo('nube', false), buildEnemyGeo('nube', true)],
      trueno: [buildEnemyGeo('trueno', false), buildEnemyGeo('trueno', true)],
      gomita: GOMITA_COLORS.map((c) => buildEnemyGeo('gomita', false, c)),
      gomitaHappy: buildEnemyGeo('gomita', true),
      barricada: gadgetGeo('barricada'),
      miel: gadgetGeo('miel'),
      burbuja: gadgetGeo('burbuja'),
      camara: gadgetGeo('camara'),
      camaraHead: gadgetGeo('camaraHead'),
      dron: gadgetGeo('dron'),
    };
    this.ownGeos = [this.geo.nube, this.geo.trueno, this.geo.gomita, [this.geo.gomitaHappy], [this.geo.barricada, this.geo.miel, this.geo.burbuja, this.geo.camara, this.geo.camaraHead, this.geo.dron]].flat();
    this.mats = {
      bubble: new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, depthWrite: false }),
      bigBubble: new THREE.MeshBasicMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.35, depthWrite: false }),
      marsh: new THREE.MeshToonMaterial({ color: 0xfff6fa }),
      zap: new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      route: new THREE.PointsMaterial({ color: 0xffffff, size: 1.25, map: this.dotTex(), transparent: true, depthWrite: false, alphaTest: 0.05 }),
      storm: new THREE.SpriteMaterial({ map: this.glowTex('#6b5fa8'), transparent: true, depthWrite: false, opacity: 0.7 }),
      ring: new THREE.SpriteMaterial({ map: ringTexture('#ff7fa8'), transparent: true, depthWrite: false, depthTest: false }),
      dizzy: new THREE.SpriteMaterial({ map: this.starTex(), transparent: true, depthWrite: false }),
    };
    this.sphereGeo = new THREE.SphereGeometry(1, 12, 9);
    this.confGeo = new THREE.BoxGeometry(0.16, 0.16, 0.04);
    this.marshGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.26, 10);
    this.confMats = ['#ffb3c7', '#a9d8ff', '#cdb8f5', '#a8ecd0', '#ffe27a'].map((c) => new THREE.MeshBasicMaterial({ color: c }));

    // nubes de tormenta (de donde salen los Gruñones)
    this.storms = this.routes.map((r) => {
      const g = new THREE.Group();
      g.position.set(r.x, r.y, r.z);
      const m = new THREE.Mesh(this.geo.trueno[0], toonVC());
      m.scale.setScalar(2.4);
      g.add(m);
      const glow = new THREE.Sprite(this.mats.storm);
      glow.scale.setScalar(9);
      g.add(glow);
      root.add(g);
      return g;
    });

    // caminitos de puntos rosas (los revela el dron)
    this.routeLines = this.routes.map((r) => {
      const pts = [];
      const a = new THREE.Vector3(r.x, r.y - 1, r.z), b = new THREE.Vector3(r.land.x, r.land.y + 0.5, r.land.z);
      for (let t = 0; t <= 1; t += 0.12) pts.push(a.clone().lerp(b, t));
      const n = Math.max(2, Math.ceil(Math.hypot(LX - r.land.x, LZ - r.land.z) / 1.4));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = lerp(r.land.x, LX, t), z = lerp(r.land.z, LZ, t);
        const y = isl.voxel.groundBelow(x, 30, z);
        pts.push(new THREE.Vector3(x, (y > 5 ? y : LY) + 0.45, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const dots = new THREE.Points(geo, this.mats.route);
      dots.visible = false;
      root.add(dots);
      return dots;
    });

    this.ring = new THREE.Sprite(this.mats.ring);
    this.ring.scale.setScalar(1.3);
    this.ring.visible = false;
    this.ring.renderOrder = 20;
    root.add(this.ring);

    this.drone = new THREE.Mesh(this.geo.dron, toonVC());
    this.drone.visible = false;
    root.add(this.drone);

    // estrellitas de mareo
    this.dizzyFx = [0, 1].map(() => {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(this.mats.dizzy);
        s.scale.setScalar(0.28);
        g.add(s);
      }
      g.visible = false;
      root.add(g);
      return g;
    });
  }

  glowTex(color) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  dotTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    g.fillStyle = '#ff6f9c';
    g.beginPath();
    g.arc(16, 16, 12, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  starTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d');
    g.font = '40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('⭐', 24, 26);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ---------- interfaz ----------
  buildUI() {
    const L = this.layer;
    this.topEl = h('div', { class: 'mg-score def-top' },
      h('div', { class: 'box def-lucero' }, h('b', {}, '✨ Lucero'), h('div', { class: 'bar' }, (this.luceroBar = h('div', { style: { width: '100%' } })))),
      h('div', { class: 'box' }, h('b', {}, (this.waveEl = h('span', {}, 'Preparación'))), (this.timerEl = h('span', {}, '1:15'))),
      h('div', { class: 'box' }, h('b', {}, (this.calmEl = h('span', {}, '0'))), 'calmados')
    );
    this.bossEl = h('div', { class: 'def-boss', style: { display: 'none' } }, h('span', {}, '⛈️ Gran Nubarrón'), h('div', { class: 'bar' }, (this.bossBar = h('div', { style: { width: '100%' } }))));
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.subEl = h('div', { class: 'pad-hint def-sub', style: { opacity: 0 } });
    this.edge = h('div', { class: 'def-edge pass' });
    this.edgeArrows = [];
    L.append(this.topEl, this.bossEl, this.msgEl, this.subEl, this.edge);

    // botones de acción
    const pad = h('div', { class: 'mg-pad def-pad' });
    this.jumpBtn = h('div', { class: 'abtn jump' }, '⤴', h('small', {}, 'Saltar'));
    this.fireBtn = h('div', { class: 'abtn act def-fire' }, (this.fireIcon = h('span', {}, WEAPONS[this.weapon].icon)), h('small', {}, 'Lanzar'));
    this.weaponBtn = this.button('alt2 def-weapon', '🔁', 'Cambiar', () => this.nextWeapon(), pad);
    this.droneBtn = this.button('alt def-drone', '🛸', 'Dron', () => this.launchDrone(), pad);
    this.reviveBtn = h('div', { class: 'abtn def-revive', style: { display: 'none' } }, '🤝', h('small', {}, 'Levantar'));
    pad.append(this.jumpBtn, this.fireBtn, this.reviveBtn);
    this.game.input.bindButton(this.jumpBtn, 'jump');
    this.game.input.bindButton(this.fireBtn, 'act');
    this.game.input.bindButton(this.reviveBtn, 'alt');
    L.appendChild(pad);
    this.pad = pad;

    // barra de preparación
    this.prepBar = h('div', { class: 'ing-bar def-prep' });
    this.gBtns = {};
    for (const k of GADGET_KEYS) {
      const G = GADGETS[k];
      const b = h('div', { class: 'ing' }, h('span', {}, G.icon), h('small', {}, `${G.name} · ${G.cost}`));
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.ended || this.game.ui.modalOpen) return;
        b.classList.add('on');
        setTimeout(() => b.classList.remove('on'), 120);
        this.placeGadget(k);
      });
      this.gBtns[k] = b;
      this.prepBar.appendChild(b);
    }
    const undo = h('div', { class: 'ing' }, h('span', {}, '↩️'), h('small', {}, 'Quitar'));
    undo.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.ended && !this.game.ui.modalOpen) this.undoGadget();
    });
    this.prepBar.appendChild(undo);
    this.ptsEl = h('div', { class: 'def-pts' }, '');
    this.readyBtn = h('button', { class: 'btn mint def-ready', onclick: () => this.pressReady() }, '✅ ¡Listos!');
    L.append(this.prepBar, this.ptsEl, this.readyBtn);
    this.updatePrepUI();
    this.setPhaseUI();
  }

  help() {
    const g = this.game;
    g.ui.modal({
      title: '🌙 Noche de defensa',
      narrow: true,
      render: (body) => {
        const li = (a, b) => h('div', { class: 'row' }, h('div', { style: { fontSize: '26px', width: '36px', textAlign: 'center' } }, a), h('div', { class: 'grow' }, b));
        body.append(
          li('🧱', 'Antes de que lleguen, pongan barricadas, miel, burbujotas y cámaras. Cada cosa cuesta puntos.'),
          li('🛸', 'El dron les muestra por dónde vienen los Gruñones.'),
          li('🫧', 'Mantén presionado Lanzar para calmarlos. Apunta solito al más cercano a donde miras.'),
          li('🤝', 'Si alguien queda mareado, el otro se acerca y lo levanta.'),
          h('div', { class: 'menu-row', style: { marginTop: '8px' } }, h('button', { class: 'btn pink', onclick: () => g.ui.closeAll() }, '¡Entendido!'))
        );
      },
    });
  }

  msg(text, ms = 2200, sub = false) {
    const el = sub ? this.subEl : this.msgEl;
    el.textContent = text;
    el.style.opacity = 1;
    clearTimeout(sub ? this.subTimer : this.msgTimer);
    const id = setTimeout(() => el && (el.style.opacity = 0), ms);
    if (sub) this.subTimer = id;
    else this.msgTimer = id;
  }

  setPhaseUI() {
    const prep = this.phase === 'prep';
    this.prepBar.style.display = prep ? '' : 'none';
    this.ptsEl.style.display = prep ? '' : 'none';
    this.readyBtn.style.display = prep ? '' : 'none';
    this.fireBtn.style.display = prep ? 'none' : '';
    this.weaponBtn.style.display = prep ? 'none' : '';
  }

  updatePrepUI() {
    this.ptsEl.textContent = `🔧 Puntos: ${this.points}`;
    for (const k of GADGET_KEYS) this.gBtns[k].classList.toggle('locked', GADGETS[k].cost > this.points);
    this.readyBtn.textContent = this.ready.me ? (this.together && !this.ready.partner ? `Esperando a ${this.partnerName}…` : '✅ ¡Listos!') : '✅ ¡Listos!';
    this.readyBtn.disabled = this.ready.me;
  }

  updateHUD() {
    this.luceroBar.style.width = `${Math.max(0, this.lucero)}%`;
    this.luceroBar.style.background = this.lucero < 35 ? 'linear-gradient(90deg,#ff9e9e,#ffb3c7)' : '';
    const t = Math.max(0, Math.ceil(this.timer));
    if (this.phase === 'prep') {
      this.waveEl.textContent = 'Preparación';
      this.timerEl.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    } else if (this.phase === 'rest') {
      this.waveEl.textContent = `Oleada ${this.wave + 1}/${this.waves}`;
      this.timerEl.textContent = `en ${t}…`;
    } else {
      this.waveEl.textContent = `Oleada ${this.wave + 1}/${this.waves}`;
      this.timerEl.textContent = `${this.activeCount()} Gruñones`;
    }
    this.calmEl.textContent = String(this.calmed);
    const boss = [...this.E.values()].find((e) => e.ti === T.jefe && e.st !== 1 && e.st !== 2);
    this.bossEl.style.display = boss ? '' : 'none';
    if (boss) this.bossBar.style.width = `${Math.max(0, (boss.hp / TYPES[T.jefe].hp) * 100)}%`;
    const gem = this.island.stations.luceroGem;
    if (gem) gem.material.color.setRGB(lerp(0.55, 1, this.lucero / 100), lerp(0.55, 0.96, this.lucero / 100), lerp(0.62, 0.75, this.lucero / 100));
  }

  activeCount() {
    let n = 0;
    for (const e of this.E.values()) if (e.st === 0 || e.st === 3) n++;
    return n + (this.host ? this.queue.length : 0);
  }

  // ---------- jugadores ----------
  myPos() {
    return this.island.ctrl.pos;
  }
  partnerPos() {
    if (!this.together) return null;
    const r = this.island.remotes.get(this.partnerId);
    return r && r.online && r.hasState ? r.pos : null;
  }
  playerPos(i) {
    return i === this.meIdx ? this.myPos() : this.partnerPos();
  }

  hurt(i, n = 1) {
    const d = this.dz[i];
    if (d.on || this.phase === 'end') return;
    d.hits += n;
    d.decay = 6;
    if (d.hits >= 3) {
      d.on = true;
      d.hits = 0;
      d.t = 0;
      this.onDizzy(i, true);
    } else if (i === this.meIdx) {
      this.sfx('grunt', { vol: 0.5 });
      this.island.rig.shake = 0.6;
    }
    if (this.host && this.together) this.send({ t: 'dz', dz: this.dzState() });
  }

  dzState() {
    return this.dz.map((d) => (d.on ? 3 : d.hits));
  }

  onDizzy(i, on) {
    const mine = i === this.meIdx;
    if (mine) {
      this.island.dizzy = on;
      this.island.avatar.dizzy = on;
      this.island.sendState(true);
      if (on) {
        this.sfx('dizzy');
        this.msg('💫 ¡Mareadit@!', 1800);
        this.msg(this.together ? `Espera a que ${this.partnerName} te levante 🤝` : 'Respira… ya se te pasa 🌬️', 3500, true);
      } else {
        this.sfx('revive');
        this.msg('✨ ¡De pie otra vez!', 1600);
      }
    } else if (on) {
      this.msg(`💫 ¡${this.partnerName} se mareó! Acércate y ayúdale 🤝`, 3200, true);
    }
  }

  revive(i, byPartner) {
    const d = this.dz[i];
    if (!d.on) return;
    d.on = false;
    d.hits = 0;
    this.onDizzy(i, false);
    const p = this.playerPos(i);
    if (p) this.particles.heartsUp(p.x, p.y + 1.4, p.z, 8);
    if (byPartner) {
      this.revives++;
      this.stat('revives');
      this.sfx('hug', { vol: 0.6 });
    }
    if (this.host && this.together) this.send({ t: 'dz', dz: this.dzState() });
  }

  // ---------- armas ----------
  nextWeapon() {
    const i = WEAPON_KEYS.indexOf(this.weapon);
    this.weapon = WEAPON_KEYS[(i + 1) % WEAPON_KEYS.length];
    this.fireIcon.textContent = WEAPONS[this.weapon].icon;
    this.msg(`${WEAPONS[this.weapon].icon} ${WEAPONS[this.weapon].name}`, 1100, true);
    this.sfx('ui');
  }

  onAct(k) {
    if (k === 'act') this.tryFire();
    if (k === 'alt2') this.nextWeapon();
  }

  // Busca al Gruñón más cerca de donde mira la cámara.
  pickTarget() {
    const cam = this.game.camera;
    const fwd = cam.getWorldDirection(this._fwd || (this._fwd = new THREE.Vector3()));
    const p = this.myPos();
    let best = null, bs = 1e9;
    for (const e of this.E.values()) {
      if (e.st !== 0 && e.st !== 3) continue;
      const dx = e.x - p.x, dy = e.y + 0.3 - (p.y + 1.1), dz = e.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 26 || d < 0.3) continue;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d;
      const ang = Math.acos(clamp(dot, -1, 1));
      if (ang > 0.62) continue;
      const s = ang + d * 0.012;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }

  tryFire() {
    if (this.phase === 'prep' || this.phase === 'end' || this.fireCd > 0 || this.dz[this.meIdx].on || this.droneT > 0) return;
    const W = WEAPONS[this.weapon];
    this.fireCd = W.rate;
    const p = this.myPos();
    const tgt = this.pickTarget();
    const o = new THREE.Vector3(p.x, p.y + 1.05, p.z);
    let dir;
    if (tgt) dir = new THREE.Vector3(tgt.x - o.x, tgt.y + 0.3 - o.y, tgt.z - o.z).normalize();
    else {
      dir = this.game.camera.getWorldDirection(new THREE.Vector3());
      dir.y += 0.12;
      dir.normalize();
    }
    o.addScaledVector(dir, 0.45);
    // girar al personaje hacia el tiro
    const c = this.island.ctrl;
    c.yaw = Math.atan2(dir.x, dir.z);
    this.island.avatar.root.rotation.y = c.yaw;
    this.island.avatar.act();
    this.spawnShot(this.weapon, o, dir, tgt?.id || 0, this.host, true);
    this.send({ t: 'f', w: this.weapon, o: [o.x, o.y, o.z].map((v) => Math.round(v * 100) / 100), d: [dir.x, dir.y, dir.z].map((v) => Math.round(v * 1000) / 1000), tg: tgt?.id || 0 });
    this.sfx(this.weapon === 'malvavisco' ? 'shoot' : this.weapon === 'confeti' ? 'pop' : 'bubble', { vol: 0.5, pitch: 0.9 + Math.random() * 0.2 });
  }

  spawnShot(w, o, dir, tg, auth, mine) {
    const W = WEAPONS[w];
    for (let i = 0; i < W.n; i++) {
      const d = dir.clone();
      if (W.spread) {
        d.x += (Math.random() - 0.5) * W.spread * 2;
        d.y += (Math.random() - 0.5) * W.spread;
        d.z += (Math.random() - 0.5) * W.spread * 2;
        d.normalize();
      }
      let mesh;
      if (w === 'burbujas') {
        mesh = new THREE.Mesh(this.sphereGeo, this.mats.bubble);
        mesh.scale.setScalar(W.r);
      } else if (w === 'malvavisco') {
        mesh = new THREE.Mesh(this.marshGeo, this.mats.marsh);
      } else {
        mesh = new THREE.Mesh(this.confGeo, this.confMats[(Math.random() * 5) | 0]);
      }
      mesh.position.copy(o);
      this.root.add(mesh);
      this.projectiles.push({ w, x: o.x, y: o.y, z: o.z, vx: d.x * W.speed, vy: d.y * W.speed, vz: d.z * W.speed, life: W.life, tg: i === 0 ? tg : 0, auth, mine, mesh });
    }
  }

  updateShots(dt) {
    const vox = this.island.voxel;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const s = this.projectiles[i];
      const W = WEAPONS[s.w];
      s.life -= dt;
      // persiguen un poquito a su blanco
      const tg = s.tg && this.E.get(s.tg);
      if (tg && (tg.st === 0 || tg.st === 3)) {
        const sp = Math.hypot(s.vx, s.vy, s.vz);
        const dx = tg.x - s.x, dy = tg.y + 0.3 - s.y, dz = tg.z - s.z;
        const dl = Math.hypot(dx, dy, dz) || 1;
        const k = Math.min(1, dt * 5);
        s.vx = lerp(s.vx, (dx / dl) * sp, k);
        s.vy = lerp(s.vy, (dy / dl) * sp, k);
        s.vz = lerp(s.vz, (dz / dl) * sp, k);
      }
      if (s.w === 'malvavisco') s.vy -= 3 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      if (s.w !== 'burbujas') s.mesh.rotation.x += dt * 8;
      let gone = s.life <= 0 || vox.solidAt(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z));
      if (!gone) {
        for (const e of this.E.values()) {
          if (e.st !== 0 && e.st !== 3) continue;
          const r = TYPES[e.ti].r + W.r;
          const dx = e.x - s.x, dy = e.y + 0.3 - s.y, dz = e.z - s.z;
          if (dx * dx + dy * dy + dz * dz < r * r) {
            gone = true;
            if (s.auth) this.damage(e, W.dmg * (e.st === 3 ? 2 : 1), s);
            else this.hitFx(e, s.w);
            break;
          }
        }
      }
      if (gone) {
        if (s.w === 'burbujas') this.particles.burst(s.x, s.y, s.z, '#cfeeff', 4, { speed: 1.2, life: 0.35, grav: 1, up: 0.5 });
        this.root.remove(s.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  hitFx(e, w) {
    e.punch = 1;
    this.particles.burst(e.x, e.y + 0.3, e.z, w === 'confeti' ? '#ffe27a' : '#ffffff', 5, { speed: 2, life: 0.4, grav: 2, up: 1 });
  }

  damage(e, n, s) {
    this.hitFx(e, s.w);
    this.sfx('pop', { vol: 0.35, pitch: 1.2 + Math.random() * 0.3 });
    e.hp -= n;
    const W = WEAPONS[s.w];
    if (W.push && e.ti !== T.jefe) {
      const l = Math.hypot(s.vx, s.vz) || 1;
      e.kx = (e.kx || 0) + (s.vx / l) * W.push;
      e.kz = (e.kz || 0) + (s.vz / l) * W.push;
    }
    if (e.hp <= 0) this.calm(e);
  }

  calm(e) {
    if (e.st === 1) return;
    e.st = 1;
    e.calmT = 0;
    this.calmed++;
    this.setHappy(e);
    this.particles.sparkle(e.x, e.y + 0.4, e.z, 14, '#fff6b8', 1.2);
    this.sfx('sparkle', { vol: 0.6 });
    if (e.ti === T.jefe) {
      this.particles.confetti(e.x, e.y + 1, e.z, 50);
      this.msg('🌈 ¡El Gran Nubarrón se calmó!', 2600);
    }
  }

  setHappy(e) {
    e.mesh.geometry = e.ti === T.gomita ? this.geo.gomitaHappy : e.ti === T.nube ? this.geo.nube[1] : this.geo.trueno[1];
    if (e.bubble) e.bubble.visible = false;
  }

  // ---------- gadgets ----------
  placeGadget(kind) {
    if (this.phase !== 'prep') return;
    const G = GADGETS[kind];
    if (G.cost > this.points) {
      this.sfx('error');
      this.msg('No alcanzan los puntos 🔧', 1400, true);
      return;
    }
    const c = this.island.ctrl;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const dist = kind === 'miel' ? 2.4 : 1.7;
    const x = c.pos.x + fx * dist, z = c.pos.z + fz * dist;
    const y = this.island.voxel.groundBelow(x, c.pos.y + 1.5, z);
    if (y < 5 || Math.abs(y - c.pos.y) > 2.5) {
      this.sfx('error');
      this.msg('Ahí no se puede poner 🙈', 1400, true);
      return;
    }
    if (BLOCKS[this.island.voxel.get(Math.floor(x), y, Math.floor(z))]?.pass === 'water') {
      this.sfx('error');
      this.msg('En el agua no se puede 💧', 1400, true);
      return;
    }
    if (Math.hypot(x - LX, z - LZ) < 1.6) {
      this.sfx('error');
      this.msg('Muy cerquita del Lucero ✨', 1400, true);
      return;
    }
    const req = { kind, x: Math.round(x * 100) / 100, y, z: Math.round(z * 100) / 100, yaw: Math.round(c.yaw * 100) / 100 };
    if (this.host) this.addGadget(req, 'h');
    else this.send({ t: 'place', ...req });
    this.island.avatar.act();
  }

  addGadget(req, owner) {
    const G = GADGETS[req.kind];
    if (!G || this.phase !== 'prep' || G.cost > this.points) return;
    this.points -= G.cost;
    const gd = { id: this.nextGid++, kind: req.kind, x: +req.x, y: +req.y, z: +req.z, yaw: +req.yaw || 0, hp: G.hp || 0, owner, ready: true, cd: 0 };
    this.gadgets.push(gd);
    this.makeGadgetMesh(gd);
    this.sfx('box', { vol: 0.7 });
    this.particles.burst(gd.x, gd.y + 0.3, gd.z, '#ffffff', 10, { speed: 2, life: 0.5 });
    this.updatePrepUI();
    this.syncGadgets();
  }

  undoGadget() {
    if (this.phase !== 'prep') return;
    if (!this.host) {
      this.send({ t: 'undo' });
      return;
    }
    this.removeLast('h');
  }

  removeLast(owner) {
    for (let i = this.gadgets.length - 1; i >= 0; i--) {
      const gd = this.gadgets[i];
      if (gd.owner !== owner) continue;
      this.points += GADGETS[gd.kind].cost;
      this.dropGadget(gd);
      this.updatePrepUI();
      this.syncGadgets();
      this.sfx('poof', { vol: 0.5 });
      return;
    }
  }

  dropGadget(gd) {
    this.gadgets = this.gadgets.filter((x) => x !== gd);
    if (gd.mesh) {
      this.particles.burst(gd.x, gd.y + 0.4, gd.z, '#ffd6e6', 8, { speed: 2, life: 0.5 });
      this.root.remove(gd.mesh);
    }
  }

  makeGadgetMesh(gd) {
    const g = new THREE.Group();
    g.position.set(gd.x, gd.y, gd.z);
    g.rotation.y = gd.kind === 'barricada' ? gd.yaw : 0;
    g.add(new THREE.Mesh(this.geo[gd.kind], toonVC()));
    if (gd.kind === 'burbuja') {
      gd.bubbleMesh = new THREE.Mesh(this.sphereGeo, this.mats.bigBubble);
      gd.bubbleMesh.scale.setScalar(0.42);
      gd.bubbleMesh.position.y = 0.62;
      g.add(gd.bubbleMesh);
    }
    if (gd.kind === 'camara') {
      gd.head = new THREE.Mesh(this.geo.camaraHead, toonVC());
      gd.head.position.y = 1.02;
      g.add(gd.head);
    }
    this.root.add(g);
    gd.mesh = g;
  }

  syncGadgets() {
    if (!this.host) return;
    this.send({ t: 'gd', pts: this.points, list: this.gadgets.map((g) => [g.id, g.kind, g.x, g.y, g.z, g.yaw, g.hp, g.ready ? 1 : 0, g.owner === 'g' ? 1 : 0]) });
  }

  applyGadgets(d) {
    this.points = d.pts;
    const seen = new Set();
    for (const [id, kind, x, y, z, yaw, hp, ready, og] of d.list) {
      seen.add(id);
      let gd = this.gadgets.find((g) => g.id === id);
      if (!gd) {
        gd = { id, kind, x, y, z, yaw, hp, ready: !!ready, owner: og ? 'g' : 'h' };
        this.gadgets.push(gd);
        this.makeGadgetMesh(gd);
        this.sfx('box', { vol: 0.5 });
      } else {
        if (hp < gd.hp) gd.punch = 1;
        gd.hp = hp;
        gd.ready = !!ready;
      }
    }
    for (const gd of [...this.gadgets]) if (!seen.has(gd.id)) this.dropGadget(gd);
    this.updatePrepUI();
  }

  pressReady() {
    if (this.phase !== 'prep' || this.ready.me) return;
    this.ready.me = true;
    this.sfx('ding');
    this.send({ t: 'ready' });
    this.updatePrepUI();
    this.checkReady();
  }

  checkReady() {
    if (!this.host || this.phase !== 'prep') return;
    if (this.ready.me && (!this.together || this.ready.partner)) this.timer = Math.min(this.timer, 3);
  }

  // ---------- dron ----------
  launchDrone() {
    if (this.droneCd > 0) {
      this.msg(`🛸 El dron se está cargando (${Math.ceil(this.droneCd)} s)`, 1200, true);
      return;
    }
    if (this.dz[this.meIdx].on) return;
    this.droneT = 4.5;
    this.droneCd = 14;
    this.routeShowT = 14;
    const p = this.myPos();
    this.drone.position.set(p.x, p.y + 1.6, p.z);
    this.drone.visible = true;
    this.sfx('camera');
    this.msg('🛸 Las líneas rosas marcan por dónde vienen', 3000, true);
  }

  cameraUpdate(dt) {
    if (this.droneT <= 0) return false;
    const cam = this.game.camera;
    const want = this._camWant || (this._camWant = new THREE.Vector3());
    want.set(LX, 68, LZ + 13);
    cam.position.lerp(want, 1 - Math.exp(-2.5 * dt));
    cam.lookAt(LX, LY, LZ + 1);
    return true;
  }

  // ---------- Gruñones ----------
  spawnEnemy(ti, route, extra = {}) {
    const R = this.routes[route];
    const Ty = TYPES[ti];
    const id = this.nextId++;
    const e = {
      id, ti, route, hp: Ty.hp, st: 0, t: 0, ci: 0,
      x: R.x + (Math.random() - 0.5) * 3, y: R.y + (Math.random() - 0.5) * 1.5, z: R.z + (Math.random() - 0.5) * 3,
      phase: Ty.fly ? 'fly' : 'drop', yaw: 0, kx: 0, kz: 0, steer: 0, steerT: 0, stuck: 0, bonk: 0, zapCd: 2 + Math.random() * 2, spawnCd: 5,
      ...extra,
    };
    if (ti === T.gomita) e.ci = (Math.random() * GOMITA_COLORS.length) | 0;
    this.addEnemyMesh(e);
    this.E.set(id, e);
    return e;
  }

  addEnemyMesh(e) {
    let geo;
    if (e.ti === T.gomita) geo = this.geo.gomita[e.ci % GOMITA_COLORS.length];
    else if (e.ti === T.nube) geo = this.geo.nube[0];
    else geo = this.geo.trueno[0];
    const m = new THREE.Mesh(geo, toonVC());
    if (e.ti === T.jefe) m.scale.setScalar(2.3);
    m.position.set(e.x, e.y, e.z);
    this.root.add(m);
    e.mesh = m;
    e.base = m.scale.x;
  }

  removeEnemy(e) {
    this.root.remove(e.mesh);
    if (e.bubble) this.root.remove(e.bubble);
    this.E.delete(e.id);
  }

  buildWave(w) {
    const L = this.level;
    const mult = Math.min(2, 1 + (L - 1) * 0.1) * (this.together ? 1.4 : 1);
    const count = Math.round((5 + w * 3) * mult);
    const routes = w === 0 ? [0, 1] : [0, 1, 2];
    const list = [];
    const span = clamp(count * 1.6, 10, 26);
    for (let i = 0; i < count; i++) {
      const r = this.rng();
      let ti = r < 0.55 ? T.gomita : T.nube;
      if (w >= 2 && r > 0.82) ti = T.trueno;
      if (w >= 1 && L >= 4 && r > 0.9) ti = T.trueno;
      list.push({ at: (i / count) * span + this.rng() * 0.8, ti, route: routes[(this.rng() * routes.length) | 0] });
    }
    if (w === this.waves - 1 && (L >= 3 || this.together)) list.push({ at: span * 0.6, ti: T.jefe, route: (this.rng() * 3) | 0 });
    list.sort((a, b) => a.at - b.at);
    return list;
  }

  startWave() {
    this.refreshFields();
    this.phase = 'wave';
    this.waveT = 0;
    this.queue = this.buildWave(this.wave);
    this.msg(`🌩️ ¡Oleada ${this.wave + 1}!`, 2000);
    this.sfx('alert');
    this.setPhaseUI();
  }

  // El anfitrión mueve a todos los Gruñones.
  simEnemy(e, dt) {
    const Ty = TYPES[e.ti];
    const vox = this.island.voxel;
    e.t += dt;
    e.bonk = Math.max(0, e.bonk - dt);
    if (e.st === 3) {
      // atrapado en una burbujota: flota sin poder moverse
      e.trapT -= dt;
      e.y = damp(e.y, e.trapY, 3, dt);
      if (e.trapT <= 0) {
        e.st = 0;
        if (e.bubble) e.bubble.visible = false;
        this.particles.burst(e.x, e.y + 0.4, e.z, '#cfeeff', 10, { speed: 2, life: 0.5 });
      }
      return;
    }
    // empujoncito de los malvaviscos
    if (e.kx || e.kz) {
      e.x += e.kx * dt * 4;
      e.z += e.kz * dt * 4;
      e.kx = damp(e.kx, 0, 6, dt);
      e.kz = damp(e.kz, 0, 6, dt);
      if (Math.abs(e.kx) < 0.02) e.kx = 0;
      if (Math.abs(e.kz) < 0.02) e.kz = 0;
    }
    let slow = 1;
    for (const g of this.gadgets) {
      if (g.kind === 'miel' && !Ty.fly && Math.hypot(g.x - e.x, g.z - e.z) < 1.6) slow = 0.35;
    }
    const sp = Ty.speed * slow * (1 + Math.min(0.35, (this.level - 1) * 0.04));
    const dx = LX - e.x, dz = LZ - e.z;
    const dist = Math.hypot(dx, dz) || 1;

    if (Ty.fly) {
      // los truenitos se detienen a lanzar chispitas a quien esté cerca
      let shooting = false;
      if (e.ti === T.trueno || e.ti === T.jefe) {
        e.zapCd -= dt;
        const tgt = this.nearestPlayer(e, 10);
        if (tgt && e.zapCd <= 0) {
          e.zapCd = e.ti === T.jefe ? 2.2 : 3.4;
          this.spawnZap(e, tgt.p);
        }
        if (tgt && e.zapCd > (e.ti === T.jefe ? 1.7 : 2.8)) shooting = true;
      }
      if (e.ti === T.jefe) {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0) {
          e.spawnCd = 7;
          const k = this.spawnEnemy(T.nube, e.route);
          k.x = e.x + (Math.random() - 0.5) * 2;
          k.y = e.y + 0.5;
          k.z = e.z + (Math.random() - 0.5) * 2;
          this.sfx('grunt', { vol: 0.4, pitch: 1.3 });
        }
      }
      if (!shooting) {
        e.x += (dx / dist) * sp * dt;
        e.z += (dz / dist) * sp * dt;
      }
      const cruise = dist > 7 ? 16 : lerp(GEM_Y + 0.3, 16, (dist - 1) / 6);
      e.y = damp(e.y, cruise + Math.sin(e.t * 2 + e.id) * 0.25, 1.5, dt);
      e.yaw = Math.atan2(dx, dz);
    } else if (e.phase === 'drop') {
      // bajan planeando (por encima de árboles y casas) hasta su punto de aterrizaje
      const R = this.routes[e.route].land;
      const ddx = R.x - e.x, ddz = R.z - e.z;
      const dd = Math.hypot(ddx, ddz);
      if (dd > 0.15) {
        const st = Math.min(dd, 4 * dt);
        e.x += (ddx / dd) * st;
        e.z += (ddz / dd) * st;
        e.yaw = Math.atan2(ddx, ddz);
        e.y = Math.max(e.y - 2.4 * dt, this.heightAt(e.x, e.z) + 0.6, R.y);
      } else {
        e.y -= 3.2 * dt;
        if (e.y <= R.y) {
          e.y = R.y;
          e.phase = 'walk';
        }
      }
    } else if (e.phase === 'leap') {
      // saltote calculado para caer justo en un lugar del camino
      e.leapT += dt;
      const k = Math.min(1, e.leapT / e.leapDur);
      e.x = lerp(e.l0.x, e.l1.x, k);
      e.z = lerp(e.l0.z, e.l1.z, k);
      e.y = lerp(e.l0.y, e.l1.y, k) + Math.sin(Math.PI * k) * e.leapH;
      if (k >= 1) {
        e.phase = 'walk';
        e.stuck = 0;
        e.lost = 0;
      }
    } else {
      // gomitas: saltitos por el suelo siguiendo el mapa de caminos
      if (e.steerT > 0) e.steerT -= dt;
      else e.steer = 0;
      const step = this.nextStep(e);
      if (!step) {
        // fuera del mapa de caminos (encima de algo): busca dónde bajar
        e.lost = (e.lost || 0) + dt;
        if (e.lost > 0.8) this.leapTo(e, 0);
      } else e.lost = 0;
      const base = step ? Math.atan2(step.x - e.x, step.z - e.z) : Math.atan2(dx, dz);
      let moved = false;
      const tries = e.steer ? [e.steer, 0, -e.steer] : [0, 0.9, -0.9, 1.7, -1.7];
      for (const off of e.phase === 'walk' ? tries : []) {
        const a = base + off;
        const nx = e.x + Math.sin(a) * sp * dt, nz = e.z + Math.cos(a) * sp * dt;
        const gy = vox.groundBelow(nx, e.y + 1.2, nz);
        if (gy - e.y > 1.05 || gy < e.y - 4 || gy < 5) continue;
        if (this.blockedByBarricade(e, nx, nz)) continue;
        e.x = nx;
        e.z = nz;
        e.y = gy > e.y ? gy : Math.max(gy, e.y - 9 * dt);
        e.yaw = a;
        if (off) {
          e.steer = off;
          e.steerT = 0.8;
        }
        moved = true;
        break;
      }
      if (!moved && e.phase === 'walk') {
        e.stuck += dt;
        if (e.stuck > 3.5) this.leapTo(e, 3); // ¡saltote por encima!
      } else e.stuck = Math.max(0, e.stuck - dt);
      // chocan con los jugadores y los marean un poquito
      if (!e.bonk) {
        for (let i = 0; i < 2; i++) {
          const p = this.playerPos(i);
          if (!p || this.dz[i].on) continue;
          if (Math.hypot(p.x - e.x, p.z - e.z) < 0.75 && Math.abs(p.y - e.y) < 1.5) {
            this.hurt(i);
            e.bonk = 1.6;
            e.kx = (e.x - p.x) * 2;
            e.kz = (e.z - p.z) * 2;
            break;
          }
        }
      }
    }

    // trampas de burbujas
    for (const g of this.gadgets) {
      if (g.kind !== 'burbuja' || !g.ready || e.ti === T.jefe) continue;
      if (Math.hypot(g.x - e.x, g.z - e.z) < 1.6 && e.y < g.y + 4) {
        g.ready = false;
        g.cd = 9;
        e.st = 3;
        e.trapT = 5;
        e.trapY = e.y + 1.4;
        this.trapFx(e);
        this.syncGadgets();
        break;
      }
    }

    // llegó al Lucero: se roba un poquito de brillo y se va riendo
    const hd = Math.hypot(LX - e.x, LZ - e.z);
    if (hd < 1.3 + (e.ti === T.jefe ? 1 : 0) && Math.abs(e.y - (Ty.fly ? GEM_Y : LY)) < 2.5) this.steal(e);
  }

  trapFx(e) {
    if (!e.bubble) {
      e.bubble = new THREE.Mesh(this.sphereGeo, this.mats.bigBubble);
      this.root.add(e.bubble);
    }
    e.bubble.visible = true;
    e.bubble.scale.setScalar(TYPES[e.ti].r + 0.35);
    this.sfx('bubble', { vol: 0.8, pitch: 0.7 });
    this.particles.sparkle(e.x, e.y + 0.5, e.z, 8, '#cfeeff');
  }

  blockedByBarricade(e, nx, nz) {
    for (const g of this.gadgets) {
      if (g.kind !== 'barricada' || g.hp <= 0) continue;
      // la barricada es un segmento de ~1.7 m perpendicular a como se puso
      const ax = Math.cos(g.yaw), az = -Math.sin(g.yaw);
      const rx = nx - g.x, rz = nz - g.z;
      const along = rx * ax + rz * az, across = rx * Math.sin(g.yaw) + rz * Math.cos(g.yaw);
      if (Math.abs(along) < 1.05 && Math.abs(across) < 0.45 && Math.abs(e.y - g.y) < 1.5) {
        if (!e.bonk) {
          e.bonk = 1;
          g.hp -= 1;
          g.punch = 1;
          this.sfx('box', { vol: 0.35, pitch: 1.4 });
          if (g.hp <= 0) {
            this.dropGadget(g);
            this.sfx('poof', { vol: 0.6 });
            this.fields = null; // se abrió un camino
          }
          this.syncGadgets();
        }
        return true;
      }
    }
    return false;
  }

  nearestPlayer(e, range) {
    let best = null, bd = range;
    for (let i = 0; i < 2; i++) {
      const p = this.playerPos(i);
      if (!p || this.dz[i].on) continue;
      const d = Math.hypot(p.x - e.x, p.y + 1 - e.y, p.z - e.z);
      if (d < bd) {
        bd = d;
        best = { i, p };
      }
    }
    return best;
  }

  spawnZap(e, p) {
    const o = { x: e.x, y: e.y - 0.4, z: e.z };
    const dx = p.x - o.x, dy = p.y + 0.9 - o.y, dz = p.z - o.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const sp = 6.5;
    this.addZap(o, { x: (dx / d) * sp, y: (dy / d) * sp, z: (dz / d) * sp }, true);
    this.send({ t: 'zap', o: [o.x, o.y, o.z].map((v) => Math.round(v * 100) / 100), v: [(dx / d) * sp, (dy / d) * sp, (dz / d) * sp].map((v) => Math.round(v * 100) / 100) });
  }

  addZap(o, v, auth) {
    const m = new THREE.Mesh(this.sphereGeo, this.mats.zap);
    m.scale.setScalar(0.16);
    m.position.set(o.x, o.y, o.z);
    this.root.add(m);
    this.zaps.push({ x: o.x, y: o.y, z: o.z, vx: v.x, vy: v.y, vz: v.z, life: 3, auth, mesh: m });
    this.sfx('shoot', { vol: 0.3, pitch: 1.6 });
  }

  updateZaps(dt) {
    for (let i = this.zaps.length - 1; i >= 0; i--) {
      const z = this.zaps[i];
      z.life -= dt;
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      z.z += z.vz * dt;
      z.mesh.position.set(z.x, z.y, z.z);
      z.mesh.scale.setScalar(0.14 + Math.sin(this.t * 30) * 0.03);
      let gone = z.life <= 0 || this.island.voxel.solidAt(Math.floor(z.x), Math.floor(z.y), Math.floor(z.z));
      if (!gone && z.auth) {
        for (let k = 0; k < 2; k++) {
          const p = this.playerPos(k);
          if (!p || this.dz[k].on) continue;
          if (Math.hypot(p.x - z.x, p.y + 0.9 - z.y, p.z - z.z) < 0.65) {
            this.hurt(k);
            gone = true;
            break;
          }
        }
      }
      if (gone) {
        this.particles.sparkle(z.x, z.y, z.z, 5, '#ffe066', 0.4);
        this.root.remove(z.mesh);
        this.zaps.splice(i, 1);
      }
    }
  }

  steal(e) {
    if (e.st !== 0) return;
    e.st = 2;
    e.calmT = 0;
    this.escaped++;
    this.lucero = Math.max(0, this.lucero - TYPES[e.ti].steal);
    this.stealFx(e);
    if (this.lucero <= 0) this.endGame(false);
  }

  stealFx(e) {
    this.sfx('giggle', { vol: 0.6 });
    this.sfx('alert', { vol: 0.4 });
    this.particles.sparkle(LX, GEM_Y, LZ, 10, '#fff6b8', 1);
    this.msg('😤 ¡Se llevaron un poquito de brillo!', 1600, true);
  }

  // ---------- ciclo ----------
  tick(dt) {
    const g = this.game;
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.droneCd = Math.max(0, this.droneCd - dt);
    if (this.droneT > 0) {
      this.droneT -= dt;
      this.drone.position.y += dt * 9;
      this.drone.rotation.y += dt * 3;
      if (this.droneT <= 0) this.drone.visible = false;
    }
    if (this.routeShowT > 0) this.routeShowT -= dt;
    for (const l of this.routeLines) {
      l.visible = this.routeShowT > 0 && this.phase !== 'end';
      l.material.size = 1.15 + Math.sin(this.t * 4) * 0.2;
    }
    for (const s of this.storms) s.children[0].rotation.y += dt * 0.4;
    this.droneBtn.classList.toggle('locked', this.droneCd > 0);
    this.layer.classList.toggle('droning', this.droneT > 0);

    // disparo sostenido
    if (g.input.isDown('act') && !g.ui.modalOpen) this.tryFire();
    if (g.input.wasPressed('alt2')) this.nextWeapon();

    if (this.host) this.hostTick(dt);
    else this.guestTick(dt);

    this.updateShots(dt);
    this.updateZaps(dt);
    this.updateEnemyVisuals(dt);
    this.updateGadgetVisuals(dt);
    this.updateDizzy(dt);
    this.updateRevive(dt);
    this.updateTarget();
    this.updateCameras(dt);
    this.hudT = (this.hudT || 0) - dt;
    if (this.hudT <= 0) {
      this.hudT = 0.2;
      this.updateHUD();
      this.updateEdges();
    }
  }

  hostTick(dt) {
    if (this.phase === 'end') return;
    if (this.phase === 'prep') {
      if (!(this.game.ui.modalOpen && !this.together)) this.timer -= dt;
      if (this.timer <= 10 && Math.ceil(this.timer) !== Math.ceil(this.timer + dt) && this.timer > 0) this.sfx('ui', { vol: 0.4 });
      if (this.timer <= 0) this.startWave();
    } else if (this.phase === 'wave') {
      this.waveT += dt;
      while (this.queue.length && this.queue[0].at <= this.waveT) {
        const q = this.queue.shift();
        this.spawnEnemy(q.ti, q.route);
        if (Math.random() < 0.3) this.sfx('grunt', { vol: 0.3 });
      }
      if (!this.queue.length && this.activeCount() === 0) {
        if (this.wave + 1 >= this.waves) this.endGame(true);
        else {
          this.phase = 'rest';
          this.timer = REST;
          this.msg(`🌟 ¡Oleada ${this.wave + 1} superada!`, 2200);
          this.sfx('coin');
          this.wave++;
        }
      }
    } else if (this.phase === 'rest') {
      this.timer -= dt;
      if (this.timer <= 0) this.startWave();
    }
    for (const e of [...this.E.values()]) {
      if (e.st === 0 || e.st === 3) this.simEnemy(e, dt);
    }
    // trampas que se recargan
    for (const gd of this.gadgets) {
      if (gd.kind === 'burbuja' && !gd.ready) {
        gd.cd -= dt;
        if (gd.cd <= 0) {
          gd.ready = true;
          this.syncGadgets();
        }
      }
    }
    // el mareo se pasa solo después de un rato
    for (let i = 0; i < 2; i++) {
      const d = this.dz[i];
      if (d.on) {
        d.t += dt;
        if (d.t > (this.together && this.partnerPos() ? 14 : 5)) this.revive(i, false);
      } else if (d.hits > 0) {
        d.decay = (d.decay ?? 6) - dt;
        if (d.decay <= 0) {
          d.hits--;
          d.decay = 6;
        }
      }
    }
    // foto del estado para el otro teléfono
    this.snapT -= dt;
    if (this.together && this.snapT <= 0) {
      this.snapT = 1 / SNAP_HZ;
      const e = [];
      for (const x of this.E.values()) e.push(x.id, x.ti, Math.round(x.x * 10), Math.round(x.y * 10), Math.round(x.z * 10), Math.max(0, Math.round(x.hp)), x.st, x.ci);
      this.send({ t: 's', ph: this.phase, w: this.wave, tm: Math.round(this.timer * 10) / 10, lu: Math.round(this.lucero), ca: this.calmed, es: this.escaped, rd: this.ready.me ? 1 : 0, e });
    }
  }

  guestTick(dt) {
    if (this.phase === 'prep' || this.phase === 'rest') this.timer = Math.max(0, this.timer - dt);
  }

  applySnap(d) {
    const prevPhase = this.phase;
    if (d.ph !== this.phase) {
      this.phase = d.ph;
      if (d.ph === 'wave') {
        this.msg(`🌩️ ¡Oleada ${d.w + 1}!`, 2000);
        this.sfx('alert');
      } else if (d.ph === 'rest' && prevPhase === 'wave') {
        this.msg(`🌟 ¡Oleada ${d.w} superada!`, 2200);
        this.sfx('coin');
      }
      this.setPhaseUI();
    }
    this.wave = d.w;
    this.timer = d.tm;
    if (d.lu < this.lucero) this.stealFx({});
    this.lucero = d.lu;
    this.calmed = d.ca;
    this.escaped = d.es;
    if (d.rd && !this.ready.partner) {
      this.ready.partner = true;
      this.msg(`✅ ${this.partnerName} está list@`, 1600, true);
      this.updatePrepUI();
    }
    const seen = new Set();
    const a = d.e;
    for (let i = 0; i < a.length; i += 8) {
      const id = a[i], ti = a[i + 1], x = a[i + 2] / 10, y = a[i + 3] / 10, z = a[i + 4] / 10, hp = a[i + 5], st = a[i + 6], ci = a[i + 7];
      seen.add(id);
      let e = this.E.get(id);
      if (!e) {
        e = { id, ti, ci, x, y, z, hp, st: 0, t: 0, yaw: 0 };
        this.addEnemyMesh(e);
        this.E.set(id, e);
      }
      e.tx = x;
      e.ty = y;
      e.tz = z;
      if (hp < e.hp && st !== 1) this.hitFx(e, 'burbujas');
      e.hp = hp;
      if (st !== e.st) {
        if (st === 1) {
          e.st = 0;
          this.calmFx(e);
        } else if (st === 2) {
          e.st = 2;
          e.calmT = 0;
        } else if (st === 3) {
          e.st = 3;
          this.trapFx(e);
        } else {
          e.st = st;
          if (e.bubble) e.bubble.visible = false;
        }
      }
    }
    for (const e of [...this.E.values()]) {
      if (!seen.has(e.id) && e.st !== 1 && e.st !== 2) this.removeEnemy(e);
    }
  }

  calmFx(e) {
    e.st = 1;
    e.calmT = 0;
    this.setHappy(e);
    this.particles.sparkle(e.x, e.y + 0.4, e.z, 14, '#fff6b8', 1.2);
    this.sfx('sparkle', { vol: 0.6 });
    if (e.ti === T.jefe) this.particles.confetti(e.x, e.y + 1, e.z, 50);
  }

  updateEnemyVisuals(dt) {
    for (const e of [...this.E.values()]) {
      if (!this.host && e.tx !== undefined && e.st !== 1 && e.st !== 2) {
        const pdx = e.tx - e.x, pdz = e.tz - e.z;
        if (Math.abs(pdx) + Math.abs(pdz) > 0.02) e.yaw = Math.atan2(pdx, pdz);
        e.x = damp(e.x, e.tx, 10, dt);
        e.y = damp(e.y, e.ty, 10, dt);
        e.z = damp(e.z, e.tz, 10, dt);
        e.t = (e.t || 0) + dt;
      }
      const m = e.mesh;
      let y = e.y;
      let sy = 1, sxz = 1;
      if (e.st === 1) {
        // calmadito: sube girando y se vuelve destellos
        e.calmT += dt;
        e.y += dt * 1.6;
        m.rotation.y += dt * 3;
        const k = Math.max(0, 1 - e.calmT / 1.8);
        m.scale.setScalar(e.base * (0.4 + k * 0.6));
        m.position.set(e.x, e.y, e.z);
        if (Math.random() < 0.3) this.particles.sparkle(e.x, e.y + 0.3, e.z, 1, '#fff6b8', 0.6);
        if (e.calmT > 1.8) this.removeEnemy(e);
        continue;
      }
      if (e.st === 2) {
        // se va volando con su botín de brillo
        e.calmT += dt;
        e.y += dt * 4;
        const ax = e.x - LX, az = e.z - LZ, al = Math.hypot(ax, az) || 1;
        e.x += (ax / al) * dt * 5;
        e.z += (az / al) * dt * 5;
        m.rotation.y += dt * 6;
        m.position.set(e.x, e.y, e.z);
        if (e.calmT > 2.5) this.removeEnemy(e);
        continue;
      }
      if (e.ti === T.gomita) {
        const hop = Math.abs(Math.sin(e.t * 9 + e.id));
        y += hop * 0.32;
        sy = 0.85 + hop * 0.25;
        sxz = 1.1 - hop * 0.12;
      } else y += Math.sin(e.t * 2.4 + e.id) * 0.08;
      e.punch = Math.max(0, (e.punch || 0) - dt * 5);
      const pk = 1 + e.punch * 0.25;
      m.position.set(e.x, y, e.z);
      m.scale.set(e.base * sxz * pk, e.base * sy * pk, e.base * sxz * pk);
      m.rotation.y = dampAngle(m.rotation.y, e.yaw, 8, dt);
      if (e.bubble) {
        e.bubble.position.set(e.x, e.y + 0.35 * e.base, e.z);
        if (e.st === 3) e.bubble.scale.setScalar((TYPES[e.ti].r + 0.35) * (1 + Math.sin(this.t * 6) * 0.04));
      }
    }
  }

  updateGadgetVisuals(dt) {
    for (const gd of this.gadgets) {
      if (!gd.mesh) continue;
      if (gd.punch) {
        gd.punch = Math.max(0, gd.punch - dt * 4);
        gd.mesh.scale.setScalar(1 + gd.punch * 0.12);
      }
      if (gd.kind === 'burbuja' && gd.bubbleMesh) {
        gd.bubbleMesh.visible = gd.ready;
        gd.bubbleMesh.position.y = 0.62 + Math.sin(this.t * 2 + gd.id) * 0.06;
      }
      if (gd.kind === 'camara' && gd.head) gd.head.rotation.y = Math.sin(this.t * 0.8 + gd.id) * 1.2;
      if (gd.kind === 'barricada') {
        const k = clamp(gd.hp / GADGETS.barricada.hp, 0.35, 1);
        gd.mesh.children[0].scale.y = 0.55 + k * 0.45;
      }
    }
  }

  updateDizzy(dt) {
    for (let i = 0; i < 2; i++) {
      const fx = this.dizzyFx[i];
      const p = this.playerPos(i);
      fx.visible = !!(p && this.dz[i].on);
      if (!fx.visible) continue;
      fx.position.set(p.x, p.y + 2.05, p.z);
      fx.children.forEach((s, k) => {
        const a = this.t * 3 + (k * Math.PI * 2) / 3;
        s.position.set(Math.cos(a) * 0.42, Math.sin(this.t * 5 + k) * 0.05, Math.sin(a) * 0.42);
      });
    }
  }

  updateRevive(dt) {
    const pi = 1 - this.meIdx;
    const pp = this.partnerPos();
    const me = this.myPos();
    const can = !!(pp && this.dz[pi].on && !this.dz[this.meIdx].on && Math.hypot(pp.x - me.x, pp.z - me.z) < 2.3);
    this.reviveBtn.style.display = can ? '' : 'none';
    if (can && this.game.input.isDown('alt')) {
      this.reviveHold += dt;
      this.reviveBtn.style.setProperty('--p', `${Math.min(100, (this.reviveHold / 1) * 100)}%`);
      if (this.reviveHold >= 1) {
        this.reviveHold = 0;
        this.island.doEmote?.('abrazo', { silent: true, dur: 1.4 });
        if (this.host) this.revive(pi, true);
        else this.send({ t: 'rv' });
        this.msg(`🤝 ¡Levantaste a ${this.partnerName}!`, 1800, true);
      }
    } else {
      this.reviveHold = 0;
      this.reviveBtn.style.setProperty('--p', '0%');
    }
  }

  updateTarget() {
    const tgt = this.phase !== 'prep' && this.phase !== 'end' && !this.dz[this.meIdx].on ? this.pickTarget() : null;
    this.ring.visible = !!tgt;
    if (tgt) {
      this.ring.position.set(tgt.x, tgt.y + 0.3 * (tgt.base || 1), tgt.z);
      const s = (TYPES[tgt.ti].r * 2.2 + 0.4) * (1 + Math.sin(this.t * 8) * 0.05);
      this.ring.scale.setScalar(s);
    }
  }

  // Las cámaras avisan cuando ven pasar a un Gruñón.
  updateCameras(dt) {
    const cams = this.gadgets.filter((g) => g.kind === 'camara');
    if (!cams.length) return;
    for (const e of this.E.values()) {
      if (e.st !== 0 || this.camSeen.has(e.id)) continue;
      for (const c of cams) {
        if (Math.hypot(c.x - e.x, c.z - e.z) < 14) {
          this.camSeen.add(e.id);
          if (!this.camBeep || this.t - this.camBeep > 1.5) {
            this.camBeep = this.t;
            this.sfx('camera', { vol: 0.35 });
          }
          break;
        }
      }
    }
  }

  // Flechitas en la orilla de la pantalla hacia los Gruñones que no se ven.
  updateEdges() {
    const cam = this.game.camera;
    const W = innerWidth, H = innerHeight;
    const list = [];
    for (const e of this.E.values()) {
      if (e.st !== 0 && e.st !== 3) continue;
      const near = Math.hypot(e.x - LX, e.z - LZ) < 10;
      if (!near && !this.camSeen.has(e.id)) continue;
      list.push(e);
    }
    list.sort((a, b) => Math.hypot(a.x - LX, a.z - LZ) - Math.hypot(b.x - LX, b.z - LZ));
    const v = this._ev || (this._ev = new THREE.Vector3());
    let n = 0;
    for (const e of list) {
      if (n >= 6) break;
      v.set(e.x, e.y + 0.4, e.z).project(cam);
      const behind = v.z > 1;
      let sx = v.x, sy = v.y;
      if (behind) {
        sx = -sx;
        sy = -sy;
      }
      if (!behind && Math.abs(sx) < 0.95 && Math.abs(sy) < 0.9) continue;
      const m = Math.max(Math.abs(sx), Math.abs(sy)) || 1;
      sx /= m;
      sy /= m;
      const px = (sx * 0.5 + 0.5) * W, py = (-sy * 0.5 + 0.5) * H;
      let el = this.edgeArrows[n];
      if (!el) {
        el = h('div', { class: 'def-arrow' }, h('span', {}, '▲'), h('i', {}, ''));
        this.edge.appendChild(el);
        this.edgeArrows.push(el);
      }
      el.style.display = '';
      el.style.left = `${clamp(px, 34, W - 34)}px`;
      el.style.top = `${clamp(py, 70, H - 40)}px`;
      el.firstChild.style.transform = `rotate(${Math.atan2(sx, sy)}rad)`;
      el.lastChild.textContent = e.ti === T.gomita ? '🍬' : e.ti === T.nube ? '☁️' : '⛈️';
      el.classList.toggle('danger', Math.hypot(e.x - LX, e.z - LZ) < 6);
      n++;
    }
    for (let i = n; i < this.edgeArrows.length; i++) this.edgeArrows[i].style.display = 'none';
  }

  // ---------- fin ----------
  endGame(win) {
    if (this.phase === 'end' || !this.host) return;
    this.phase = 'end';
    this.setPhaseUI();
    const L = this.level;
    const wavesDone = win ? this.waves : this.wave;
    let stars = win ? 20 + this.waves * 8 + L * 2 + Math.round(this.lucero / 10) + this.calmed : 4 + Math.min(20, Math.round(this.calmed / 2));
    if (this.together) stars = Math.round(stars * 1.2);
    let rare = null;
    if (win) {
      const d = this.island.data;
      const pool = SHOP.filter((s) => s.level <= L + 2 && !isUnlocked(d, s.key) && s.type !== 'recipe');
      if (pool.length && this.rng() < 0.6) rare = pool[(this.rng() * pool.length) | 0].key;
    }
    const res = { t: 'end', win: win ? 1 : 0, ca: this.calmed, es: this.escaped, lu: Math.round(this.lucero), wd: wavesDone, stars, rare };
    this.send(res);
    this.showEnd(res);
  }

  showEnd(d) {
    const g = this.game;
    this.phase = 'end';
    this.setPhaseUI();
    // los que quedan se van flotando
    for (const e of this.E.values()) if (e.st === 0 || e.st === 3) this.calmFx(e);
    for (const z of this.zaps) this.root.remove(z.mesh);
    this.zaps = [];
    this.dz.forEach((x, i) => x.on && this.revive(i, false));
    const win = !!d.win;
    if (this.host) {
      this.stat('grunones', d.ca);
      if (win) {
        this.stat('nightsDefended');
        g.album('ev:noche');
      }
      g.record('noche', d.ca);
      if (d.rare) g.session.sendOp({ t: 'unlock', item: d.rare });
    }
    if (win) this.island.gain(ID.cristal_estelar, 2);
    const rareItem = d.rare ? SHOP.find((s) => s.key === d.rare) : null;
    const lines = [
      ['🌩️ Oleadas superadas', `${d.wd}/${this.waves}`],
      ['💫 Gruñones calmados', d.ca],
      ['✨ Brillo del Lucero', `${d.lu}%`],
    ];
    if (this.revives) lines.push(['🤝 Rescates', this.revives]);
    if (win) lines.push(['💎 Cristales estelares', '+2']);
    if (rareItem) lines.push(['🎁 Regalo raro', rareItem.name]);
    this.later(win ? 1600 : 900, () =>
      this.results({
        title: win ? '🌙 ¡Noche defendida!' : '🌙 Se acabó la noche',
        sub: win ? '¡El Lucero sigue brillando! ✨' : 'Se llevaron el brillo… pero en la mañana vuelve 🌅',
        lines,
        stars: d.stars,
        why: 'defensa',
      })
    );
    if (win) {
      this.particles.confetti(LX, GEM_Y + 1, LZ, 60);
      this.msg('✨ ¡Lo lograron! ✨', 2400);
      this.sfx('fanfare');
    }
  }

  // ---------- mensajes ----------
  onMsg(d) {
    if (d.t === 's' && !this.host) this.applySnap(d);
    else if (d.t === 'gd' && !this.host) this.applyGadgets(d);
    else if (d.t === 'dz' && !this.host) {
      d.dz.forEach((v, i) => {
        const was = this.dz[i].on;
        this.dz[i].on = v >= 3;
        this.dz[i].hits = v >= 3 ? 0 : v;
        if (was !== this.dz[i].on) this.onDizzy(i, this.dz[i].on);
        else if (i === this.meIdx && v > 0 && v < 3) {
          this.sfx('grunt', { vol: 0.5 });
          this.island.rig.shake = 0.6;
        }
      });
    } else if (d.t === 'f') {
      const o = new THREE.Vector3(...d.o), dir = new THREE.Vector3(...d.d).normalize();
      if (!WEAPONS[d.w] || ![o.x, o.y, o.z, dir.x].every(Number.isFinite)) return;
      this.spawnShot(d.w, o, dir, d.tg || 0, this.host, false);
      this.island.remotes.get(this.partnerId)?.avatar.act();
    } else if (d.t === 'zap' && !this.host) {
      this.addZap({ x: d.o[0], y: d.o[1], z: d.o[2] }, { x: d.v[0], y: d.v[1], z: d.v[2] }, false);
    } else if (d.t === 'place' && this.host) {
      this.addGadget(d, 'g');
    } else if (d.t === 'undo' && this.host) {
      this.removeLast('g');
    } else if (d.t === 'ready') {
      this.ready.partner = true;
      this.msg(`✅ ${this.partnerName} está list@`, 1600, true);
      this.updatePrepUI();
      this.checkReady();
    } else if (d.t === 'rv' && this.host) {
      this.revive(0, true);
    } else if (d.t === 'end' && !this.host) {
      this.showEnd(d);
    }
  }

  cleanup() {
    const isl = this.island;
    clearTimeout(this.msgTimer);
    clearTimeout(this.subTimer);
    for (const g of this.ownGeos) g.dispose();
    this.sphereGeo.dispose();
    this.confGeo.dispose();
    this.marshGeo.dispose();
    for (const m of Object.values(this.mats)) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    for (const m of this.confMats) m.dispose();
    for (const l of this.routeLines) l.geometry.dispose();
    if (isl.stations.luceroGem && this.prevGemColor !== undefined) isl.stations.luceroGem.material.color.setHex(this.prevGemColor);
    isl.dizzy = false;
    isl.avatar.dizzy = false;
  }
}

registerMode(DefenseMode);
