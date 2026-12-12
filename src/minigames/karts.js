// Carrera de carritos: un circuito sobre las nubes con derrapes, flechas de
// turbo y cajitas sorpresa. Corren contra Odi, Teo, Chuy, Malvi, Pompón y Tita.
//
// Controles: el carrito acelera solo; joystick para girar (hacia abajo frena y
// va en reversa); mantén "Derrape" en las curvas y suéltalo para un miniturbo;
// "Objeto" usa lo que salió de la cajita.
//
// En pareja: cada teléfono maneja su carrito y manda su posición; el anfitrión
// maneja a los peluditos (bots) y decide el resultado final.
import * as THREE from 'three';
import { BaseMode, gradientBackground, softLights } from './base.js';
import { registerMode } from './registry.js';
import { h, damp, dampAngle, angleDiff } from '../core/util.js';
import { MB, heartPath, textSprite } from '../world/models.js';
import { Avatar, blobShadow } from '../player/avatar.js';
import { buildPet } from '../player/pet.js';
import { generateTrack, nearestSample, TRACK_W, LAPS } from '../../shared/kartTrack.js';
import { mulberry32 } from '../../shared/rng.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _want = new THREE.Vector3(), _look = new THREE.Vector3();
export function fmtKart(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

// Los peluditos de la isla (y amiguitos originales).
const CHARS = [
  { id: 'odi', name: 'Odi', model: 'pet', pet: ['poodle', '#fbfaf6', '#efe8de'], kart: '#ffb3c7', icon: '🐩' },
  { id: 'teo', name: 'Teo', model: 'pet', pet: ['poodle_ondulado', '#f2e4d0', '#e4cdaa'], kart: '#a9d8ff', icon: '🐶' },
  { id: 'chuy', name: 'Chuy', model: 'pet', pet: ['yorki', '#d8b48c', '#9c9ca6'], kart: '#ffe27a', icon: '🐕' },
  { id: 'malvi', name: 'Malvi', model: 'malvi', kart: '#cdb8f5', icon: '☁️' },
  { id: 'pompon', name: 'Pompón', model: 'oveja', kart: '#a8ecd0', icon: '🐑' },
  { id: 'tita', name: 'Tita', model: 'ajolote', kart: '#ff9fbf', icon: '🌸' },
];

const DIFFS = {
  tranqui: { label: '🐢 Tranqui', max: 18, bot: [0.8, 0.9] },
  normal: { label: '🏎️ Normal', max: 21, bot: [0.88, 0.97] },
  turbo: { label: '⚡ Turbo', max: 25, bot: [0.93, 1.01] },
};

const ITEMS = {
  turbo: { icon: '⭐', name: 'Turbo estrellita' },
  burbuja: { icon: '🫧', name: 'Burbuja pegajosa' },
  nube: { icon: '🌧️', name: 'Nubecita de lluvia' },
  escudo: { icon: '💗', name: 'Escudo de corazón' },
};
// Los de atrás reciben más turbos y nubecitas; los de adelante, burbujas y escudos.
function rollItem(rank, n, rnd) {
  const f = n > 1 ? rank / (n - 1) : 0;
  const w = { turbo: 0.25 + f * 0.55, burbuja: 0.45 - f * 0.3, nube: rank > 0 ? 0.12 + f * 0.35 : 0, escudo: 0.3 - f * 0.15 };
  let tot = 0;
  for (const k in w) tot += w[k];
  let x = rnd() * tot;
  for (const k in w) {
    x -= w[k];
    if (x <= 0) return k;
  }
  return 'turbo';
}

// ---------- modelos ----------
function shade(hex, dl) {
  const c = new THREE.Color(hex);
  const hsl = c.getHSL({});
  c.setHSL(hsl.h, hsl.s, clamp(hsl.l + dl, 0, 1));
  return '#' + c.getHexString();
}

function kartMesh(color) {
  const m = new MB();
  const dk = shade(color, -0.12), lt = shade(color, 0.1);
  m.box(1.12, 0.3, 1.72, color, 0, 0.4, 0, { r: 0.14 });
  m.box(0.92, 0.2, 0.55, lt, 0, 0.52, 0.62, { r: 0.09 });
  m.box(0.96, 0.42, 0.14, dk, 0, 0.72, -0.56, { r: 0.06 });
  m.box(1.2, 0.12, 0.28, dk, 0, 0.3, 0.88, { r: 0.05 });
  for (const [x, z] of [[-0.6, 0.56], [0.6, 0.56], [-0.62, -0.56], [0.62, -0.56]]) {
    m.cyl(0.25, 0.25, 0.22, '#5a4668', x, 0.25, z, { rz: Math.PI / 2, seg: 14 });
    m.cyl(0.11, 0.11, 0.24, '#ffffff', x, 0.25, z, { rz: Math.PI / 2, seg: 10 });
  }
  m.cyl(0.03, 0.03, 0.28, '#5a4668', 0, 0.68, 0.32, { rx: -0.9 });
  m.torus(0.14, 0.028, '#5a4668', 0, 0.8, 0.4, { rx: -0.6, segT: 14, segR: 4 });
  // corazón al frente y alerón con estrellita
  const hg = new THREE.ShapeGeometry(heartPath(new THREE.Shape(), 0.13), 6);
  m.add(hg, '#ffffff', 0, 0.42, 0.875);
  for (const x of [-0.35, 0.35]) m.box(0.06, 0.28, 0.06, dk, x, 0.9, -0.78);
  m.box(1.1, 0.07, 0.3, '#ffffff', 0, 1.06, -0.8, { r: 0.03 });
  m.sphere(0.07, '#ffe27a', 0, 1.13, -0.8, { seg: 8, segY: 6 });
  return m.mesh();
}

function malviMesh() {
  const m = new MB();
  m.sphere(0.34, '#ffffff', 0, 0.36, 0);
  m.sphere(0.24, '#ffffff', -0.27, 0.3, -0.02);
  m.sphere(0.24, '#ffffff', 0.27, 0.3, -0.02);
  m.sphere(0.22, '#ffffff', 0, 0.6, -0.04);
  m.sphere(0.04, '#3d2f47', -0.1, 0.42, 0.31, { sy: 1.3 });
  m.sphere(0.04, '#3d2f47', 0.1, 0.42, 0.31, { sy: 1.3 });
  m.sphere(0.045, '#ffb3c7', -0.19, 0.34, 0.27, { sz: 0.4 });
  m.sphere(0.045, '#ffb3c7', 0.19, 0.34, 0.27, { sz: 0.4 });
  m.torus(0.04, 0.012, '#3d2f47', 0, 0.35, 0.33, { arc: Math.PI, rz: Math.PI, segT: 8, segR: 3 });
  return m.mesh();
}

function ovejaMesh() {
  const m = new MB();
  const wool = '#e4d8ff', face = '#fff4e6';
  m.sphere(0.3, wool, 0, 0.32, -0.05);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    m.sphere(0.13, wool, Math.cos(a) * 0.26, 0.42 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.2 - 0.05, { seg: 8, segY: 6 });
  }
  m.sphere(0.16, wool, 0, 0.64, 0.02);
  m.sphere(0.2, face, 0, 0.45, 0.17, { sy: 0.9, sz: 0.75 });
  for (const sx of [-1, 1]) m.sphere(0.07, face, sx * 0.22, 0.5, 0.12, { sx: 1.5, sy: 0.55, rz: sx * 0.3, seg: 8, segY: 6 });
  m.sphere(0.035, '#3d2f47', -0.07, 0.48, 0.32, { sy: 1.3 });
  m.sphere(0.035, '#3d2f47', 0.07, 0.48, 0.32, { sy: 1.3 });
  m.sphere(0.035, '#ffb3c7', -0.13, 0.41, 0.3, { sz: 0.4 });
  m.sphere(0.035, '#ffb3c7', 0.13, 0.41, 0.3, { sz: 0.4 });
  m.sphere(0.05, '#ffe27a', 0.12, 0.7, 0.08, { seg: 6, segY: 4 });
  return m.mesh();
}

function ajoloteMesh() {
  const m = new MB();
  const pink = '#ffc2d8', dk = '#ff7fa8';
  m.sphere(0.26, pink, 0, 0.28, -0.05, { sz: 1.2 });
  m.sphere(0.27, pink, 0, 0.55, 0.06, { sx: 1.25, sy: 0.9 });
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const a = -0.5 + k * 0.5;
      m.sphere(0.06, dk, sx * (0.33 + Math.abs(a) * 0.02), 0.6 + a * 0.18, 0.02, { sy: 2.1, sx: 0.7, rz: sx * (0.9 - a * 0.9), seg: 8, segY: 6 });
    }
  }
  m.sphere(0.035, '#3d2f47', -0.1, 0.58, 0.29, { sy: 1.2 });
  m.sphere(0.035, '#3d2f47', 0.1, 0.58, 0.29, { sy: 1.2 });
  m.sphere(0.04, '#ff9ec4', -0.18, 0.5, 0.26, { sz: 0.4 });
  m.sphere(0.04, '#ff9ec4', 0.18, 0.5, 0.26, { sz: 0.4 });
  m.torus(0.06, 0.012, '#3d2f47', 0, 0.5, 0.31, { arc: Math.PI, rz: Math.PI, segT: 10, segR: 3 });
  return m.mesh();
}

function driverFor(spec) {
  if (spec.look) {
    const av = new Avatar(spec.look);
    av.root.scale.setScalar(0.64);
    av.root.position.set(0, 0.36, -0.16);
    return { obj: av.root, avatar: av };
  }
  let mesh;
  if (spec.model === 'pet') {
    mesh = buildPet(...spec.pet);
    mesh.scale.setScalar(1.3);
    mesh.position.set(0, 0.42, -0.12);
  } else {
    mesh = spec.model === 'malvi' ? malviMesh() : spec.model === 'oveja' ? ovejaMesh() : ajoloteMesh();
    mesh.scale.setScalar(1.05);
    mesh.position.set(0, 0.5, -0.12);
  }
  return { obj: mesh, avatar: null };
}

function canvasTex(w, hgt, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hgt;
  draw(c.getContext('2d'), w, hgt);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- el minijuego ----------
class KartMode extends BaseMode {
  static info = {
    key: 'karts',
    name: 'Carrera de carritos',
    icon: '🏎️',
    desc: 'Carritos sobre las nubes con derrapes, turbos y cajitas sorpresa. ¡Corren contra Odi, Teo, Chuy y sus amigos!',
    options: [
      { key: 'solo', label: '🏎️ Carrera', sub: 'Tú contra los peluditos' },
      { key: 'pareja', label: '💞 Carrera juntos', sub: 'Los dos en la misma pista', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.records?.karts ? `🏁 Mejor tiempo: ${fmtKart(d.records.karts)}` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    game.input.setJoyVisible(true);
    this.T = generateTrack(this.seed);
    this.rand = mulberry32((this.seed ^ 0x51f15e) >>> 0);
    this.phase = 'setup';
    this.raceT = 0;
    this.racers = [];
    this.byId = new Map();
    this.hazards = new Map();
    this.hzSeq = 0;
    this.sendT = 0;
    this.botSendT = 0;
    this.hudT = 0;
    this.boxHidden = new Float32Array(this.T.boxes.length);
    this.driftHeld = false;
    this.myId = !this.together || this.host ? 'p0' : 'p1';
    this.partnerFin = null;
    this.wrongT = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.buildScene();
    this.buildUI();
    game.album('mg:karts');
    game.audio.music('karts');
    this.keys = {};
    this.onKey = (e) => {
      const down = e.type === 'keydown';
      this.keys[e.code] = down;
      if (e.code === 'ShiftLeft' || e.code === 'Space') this.driftHeld = down;
      if (down && (e.code === 'KeyE' || e.code === 'Enter')) this.useItem(this.me);
    };
    addEventListener('keydown', this.onKey);
    addEventListener('keyup', this.onKey);
    if (this.together && !this.host) {
      this.msg(`Esperando a que ${this.partnerName} elija la velocidad…`, 60000);
      const ping = () => {
        if (this.phase !== 'setup') return;
        this.send({ t: 'ready' });
        this.later(1500, ping);
      };
      ping();
    } else this.later(250, () => this.setupPanel());
  }

  get me() {
    return this.byId.get(this.myId);
  }

  // ---------- escena ----------
  buildScene() {
    const T = this.T, th = T.theme, S = this.scene, M = T.M;
    S.background = gradientBackground(th.sky[0], th.sky[1]);
    S.fog = new THREE.Fog(th.fog, 70, 260);
    softLights(S, { sun: [40, 80, 30], intensity: 1.35 });
    this.camera.far = 400;
    this.camera.updateProjectionMatrix();
    const W = TRACK_W / 2;
    // pista (franjas suaves para sentir la velocidad), bordes y línea central
    const pos = [], col = [], idx = [];
    const cA = new THREE.Color(th.road[0]), cB = new THREE.Color(th.road[1]), e0 = new THREE.Color(th.edge[0]), e1 = new THREE.Color(th.edge[1]), wh = new THREE.Color('#ffffff');
    const strip = (lat0, lat1, dy, colorFn) => {
      const base = pos.length / 3;
      for (let i = 0; i <= M; i++) {
        const k = i % M;
        const c = colorFn(i);
        for (const lat of [lat0, lat1]) {
          pos.push(T.px[k] + T.nx[k] * lat, T.py[k] + dy, T.pz[k] + T.nz[k] * lat);
          col.push(c.r, c.g, c.b);
        }
      }
      for (let i = 0; i < M; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c);
      }
    };
    strip(-W, W, 0.02, (i) => (Math.floor(i / 6) % 2 ? cA : cB));
    strip(-W - 0.7, -W, 0.06, (i) => (Math.floor(i / 2) % 2 ? e0 : e1));
    strip(W, W + 0.7, 0.06, (i) => (Math.floor(i / 2) % 2 ? e0 : e1));
    // faldón bajo los bordes (para que la pista no se vea de papel)
    for (const lat of [-W - 0.7, W + 0.7]) {
      const base = pos.length / 3;
      for (let i = 0; i <= M; i++) {
        const k = i % M;
        for (const dy of [0.06, -0.9]) {
          pos.push(T.px[k] + T.nx[k] * lat, T.py[k] + dy, T.pz[k] + T.nz[k] * lat);
          col.push(1, 1, 1);
        }
      }
      for (let i = 0; i < M; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c, a, c, b, b, c, d);
      }
    }
    // rayitas del centro
    for (let i = 0; i < M; i += 8) {
      const base = pos.length / 3;
      for (const k of [i, (i + 3) % M]) {
        for (const lat of [-0.18, 0.18]) {
          pos.push(T.px[k] + T.nx[k] * lat, T.py[k] + 0.04, T.pz[k] + T.nz[k] * lat);
          col.push(wh.r, wh.g, wh.b);
        }
      }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.roadMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    S.add(new THREE.Mesh(g, this.roadMat));

    // nubes esponjosas bajo la pista y alrededor
    this.puffGeo = new THREE.SphereGeometry(1, 10, 7);
    this.puffMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a2440, emissiveIntensity: 0.12 });
    const puffs = [];
    for (let i = 0; i < M; i += 3) {
      for (const side of [-1, 1]) {
        const r = 1.3 + ((i * 7 + (side > 0 ? 3 : 0)) % 5) * 0.18;
        const lat = side * (W + 0.6 + (i % 2) * 0.4);
        puffs.push([T.px[i] + T.nx[i] * lat, T.py[i] - 0.9 - (i % 3) * 0.2, T.pz[i] + T.nz[i] * lat, r]);
      }
    }
    const rr = mulberry32(this.seed >>> 0);
    for (let k = 0; k < 70; k++) {
      const a = rr() * Math.PI * 2, d = 40 + rr() * 150;
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = -14 + rr() * 30, s = 3 + rr() * 5;
      const nearTrack = (() => {
        for (let i = 0; i < M; i += 6) if (Math.hypot(T.px[i] - cx, T.pz[i] - cz) < s + W + 6 && Math.abs(T.py[i] - cy) < s + 6) return true;
        return false;
      })();
      if (nearTrack) continue;
      for (let j = 0; j < 4; j++) puffs.push([cx + (rr() - 0.5) * s * 1.6, cy + (rr() - 0.5) * s * 0.4, cz + (rr() - 0.5) * s * 1.2, s * (0.45 + rr() * 0.4)]);
    }
    this.puffs = new THREE.InstancedMesh(this.puffGeo, this.puffMat, puffs.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    puffs.forEach(([x, y, z, r], k) => {
      m4.compose(v.set(x, y, z), q, sc.set(r, r * 0.7, r));
      this.puffs.setMatrixAt(k, m4);
    });
    S.add(this.puffs);
    // mar de nubes
    this.seaGeo = new THREE.CircleGeometry(400, 24);
    this.seaGeo.rotateX(-Math.PI / 2);
    this.seaMat = new THREE.MeshBasicMaterial({ color: th.fog });
    const sea = new THREE.Mesh(this.seaGeo, this.seaMat);
    sea.position.y = -20;
    S.add(sea);

    // postecitos en los bordes
    const posts = [];
    for (let i = 0; i < M; i += 5) for (const side of [-1, 1]) posts.push([i, side]);
    this.postGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8);
    this.postGeo.translate(0, 0.35, 0);
    this.postMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.posts = new THREE.InstancedMesh(this.postGeo, this.postMat, posts.length);
    const ce0 = new THREE.Color(th.edge[0]), ce1 = new THREE.Color('#ffffff');
    posts.forEach(([i, side], k) => {
      const lat = side * (W + 0.95);
      m4.compose(v.set(T.px[i] + T.nx[i] * lat, T.py[i], T.pz[i] + T.nz[i] * lat), q, sc.set(1, 1, 1));
      this.posts.setMatrixAt(k, m4);
      this.posts.setColorAt(k, (i / 5) % 2 ? ce0 : ce1);
    });
    S.add(this.posts);

    // meta: cuadritos en el piso y arco con letrero
    this.checkerTex = canvasTex(128, 32, (c, w, hh) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
        c.fillStyle = (x + y) % 2 ? '#5a4668' : '#ffffff';
        c.fillRect(x * 8, y * 8, 8, 8);
      }
    });
    const lineGeo = new THREE.PlaneGeometry(TRACK_W, 1.6);
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ map: this.checkerTex }));
    const yaw0 = Math.atan2(T.tx[0], T.tz[0]);
    line.position.set(T.px[0], T.py[0] + 0.05, T.pz[0]);
    line.rotation.y = yaw0;
    S.add(line);
    const arch = new MB();
    for (const s of [-1, 1]) arch.cyl(0.3, 0.36, 5.2, th.edge[0], s * (W + 1.2), 2.6, 0, { seg: 10 });
    arch.box(TRACK_W + 3, 1.1, 0.5, '#ffffff', 0, 5.3, 0, { r: 0.3 });
    for (let k = 0; k < 7; k++) arch.sphere(0.3, k % 2 ? th.edge[0] : '#ffe27a', -W + k * (TRACK_W / 6), 6.05, 0, { seg: 8, segY: 6 });
    const archMesh = arch.mesh();
    archMesh.position.set(T.px[0], T.py[0], T.pz[0]);
    archMesh.rotation.y = yaw0;
    S.add(archMesh);
    const meta = textSprite('🏁 META 🏁', { size: 44, bg: 'rgba(255,255,255,0)', color: '#e0567f', scale: 0.03 });
    meta.position.set(T.px[0], T.py[0] + 5.35, T.pz[0]);
    S.add(meta);

    // flechas de turbo
    this.arrowTex = canvasTex(64, 96, (c, w, hh) => {
      c.fillStyle = '#ffe27a';
      c.fillRect(0, 0, w, hh);
      c.fillStyle = '#ff8fb1';
      for (let k = 0; k < 3; k++) {
        const y = 14 + k * 28;
        c.beginPath();
        c.moveTo(8, y + 18);
        c.lineTo(32, y);
        c.lineTo(56, y + 18);
        c.lineTo(46, y + 22);
        c.lineTo(32, y + 11);
        c.lineTo(18, y + 22);
        c.closePath();
        c.fill();
      }
    });
    this.padGeo = new THREE.PlaneGeometry(2.6, 3.6);
    this.padGeo.rotateX(-Math.PI / 2);
    this.padMat = new THREE.MeshBasicMaterial({ map: this.arrowTex, transparent: true, opacity: 0.95 });
    for (const p of T.pads) {
      const mesh = new THREE.Mesh(this.padGeo, this.padMat);
      mesh.position.set(T.px[p.s] + T.nx[p.s] * p.off, T.py[p.s] + 0.07, T.pz[p.s] + T.nz[p.s] * p.off);
      mesh.rotation.y = Math.atan2(T.tx[p.s], T.tz[p.s]) + Math.PI;
      S.add(mesh);
    }

    // cajitas sorpresa (un solo InstancedMesh)
    const bx = new MB();
    bx.box(0.9, 0.9, 0.9, '#ffffff', 0, 0, 0, { r: 0.16 });
    bx.box(0.94, 0.94, 0.22, '#ff8fb1', 0, 0, 0, { r: 0.05 });
    bx.box(0.22, 0.94, 0.94, '#ff8fb1', 0, 0, 0, { r: 0.05 });
    bx.sphere(0.16, '#ff6f91', -0.12, 0.52, 0, { sx: 1.2, sy: 0.7 });
    bx.sphere(0.16, '#ff6f91', 0.12, 0.52, 0, { sx: 1.2, sy: 0.7 });
    this.boxGeo = bx.geometry();
    this.boxMat = new THREE.MeshToonMaterial({ vertexColors: true, emissive: 0x403050, emissiveIntensity: 0.25 });
    this.boxes = new THREE.InstancedMesh(this.boxGeo, this.boxMat, T.boxes.length);
    this.boxes.frustumCulled = false;
    S.add(this.boxes);

    // cosas compartidas
    this.bubbleGeo = new THREE.SphereGeometry(0.75, 16, 12);
    this.bubbleMat = new THREE.MeshLambertMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.6, emissive: 0x6aa8d8, emissiveIntensity: 0.25 });
    this.shieldGeo = new THREE.SphereGeometry(1.35, 16, 12);
    this.shieldMat = new THREE.MeshBasicMaterial({ color: 0xff9ec4, transparent: true, opacity: 0.22, depthWrite: false });
    const rc = new MB();
    rc.sphere(0.45, '#b9b4cc', 0, 0, 0);
    rc.sphere(0.32, '#b9b4cc', -0.42, -0.06, 0);
    rc.sphere(0.32, '#b9b4cc', 0.42, -0.06, 0);
    rc.sphere(0.06, '#5a4668', -0.14, 0.02, 0.42);
    rc.sphere(0.06, '#5a4668', 0.14, 0.02, 0.42);
    this.rainGeo = rc.geometry();
    this.rainMat = new THREE.MeshToonMaterial({ vertexColors: true });
  }

  // ---------- corredores ----------
  setupRacers(charPick) {
    const g = this.game, T = this.T, M = T.M;
    const players = [];
    const colorFor = (who) => (who === 'nayo' ? '#ff8fb8' : who === 'jorge' ? '#e0414f' : '#7fb8ff');
    const iconFor = (who) => (who === 'nayo' ? '🎀' : who === 'jorge' ? '👓' : '🙂');
    const myWho = g.profile.who;
    const partnerWho = myWho === 'nayo' ? 'jorge' : myWho === 'jorge' ? 'nayo' : 'otro';
    const mineSpec = charPick && charPick !== 'yo' ? { ...CHARS.find((c) => c.id === charPick) } : { name: g.profile.name, look: g.profile.look, kart: colorFor(myWho), icon: iconFor(myWho) };
    if (this.together) {
      const pm = this.session.partner();
      const partnerSpec = { name: pm?.name || this.partnerName, look: pm?.look || {}, kart: colorFor(partnerWho), icon: iconFor(partnerWho) };
      const hostSpec = this.host ? mineSpec : partnerSpec, guestSpec = this.host ? partnerSpec : mineSpec;
      players.push({ id: 'p0', spec: { ...hostSpec, name: this.host ? g.profile.name : hostSpec.name } }, { id: 'p1', spec: { ...guestSpec, name: this.host ? guestSpec.name : g.profile.name } });
    } else players.push({ id: 'p0', spec: { ...mineSpec, name: mineSpec.look ? g.profile.name : mineSpec.name } });
    const bots = CHARS.filter((c) => c.id !== charPick).map((c) => ({ id: c.id, spec: c, bot: true }));
    const grid = [...bots, ...players];
    const D = this.diff;
    const rnd = mulberry32((this.seed ^ 0xb0b) >>> 0);
    grid.forEach((e, k) => {
      const row = Math.floor(k / 2), side = k % 2 ? 1 : -1;
      const i = (M - 5 - row * 4) % M;
      const r = {
        id: e.id,
        name: e.spec.name,
        icon: e.spec.icon || '🏎️',
        isBot: !!e.bot,
        local: e.bot ? !this.together || this.host : e.id === this.myId,
        x: T.px[i] + T.nx[i] * side * 2.6,
        z: T.pz[i] + T.nz[i] * side * 2.6,
        y: T.py[i],
        yaw: Math.atan2(T.tx[i], T.tz[i]),
        v: 0,
        idx: i,
        prog: i - M,
        lap: 0,
        lat: side * 2.6,
        finished: false,
        time: 0,
        drift: 0,
        driftT: 0,
        boostT: 0,
        spinT: 0,
        rainT: 0,
        shieldT: 0,
        item: null,
        itemT: 0,
        skill: D.bot[0] + rnd() * (D.bot[1] - D.bot[0]),
        lane: side * 2,
        laneGoal: side * 2,
        laneT: 1 + rnd() * 2,
        spdMul: 1,
        hop: 0,
        spinVis: 0,
        net: null,
      };
      this.buildRacerMesh(r, e.spec);
      this.racers.push(r);
      this.byId.set(r.id, r);
    });
  }

  buildRacerMesh(r, spec) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    body.add(kartMesh(spec.kart));
    const drv = driverFor(spec);
    body.add(drv.obj);
    r.avatar = drv.avatar;
    r.shadow = blobShadow(2.2);
    this.scene.add(r.shadow);
    r.shield = new THREE.Mesh(this.shieldGeo, this.shieldMat);
    r.shield.position.y = 0.7;
    r.shield.visible = false;
    root.add(r.shield);
    r.rainCloud = new THREE.Mesh(this.rainGeo, this.rainMat);
    r.rainCloud.position.y = 2.4;
    r.rainCloud.visible = false;
    root.add(r.rainCloud);
    if (r.id !== this.myId) {
      r.tag = textSprite(`${r.icon} ${r.name}`, { size: 30, scale: 0.012 });
      r.tag.position.y = 2.1;
      root.add(r.tag);
    }
    r.root = root;
    r.body = body;
    this.scene.add(root);
  }

  // ---------- interfaz ----------
  buildUI() {
    const L0 = this.layer;
    this.posEl = h('div', { class: 'kart-pos' }, (this.posTxt = h('b', {}, '–')), (this.posOf = h('span', {}, '')));
    this.scoreEl = h('div', { class: 'mg-score' },
      h('div', { class: 'box' }, h('b', {}, (this.lapTxt = h('span', {}, `0/${LAPS}`))), 'vuelta'),
      h('div', { class: 'box' }, h('b', {}, (this.timeTxt = h('span', {}, '0:00.00'))), 'tiempo')
    );
    this.mapCv = h('canvas', { class: 'kart-map', width: 140, height: 104 });
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.hintEl = h('div', { class: 'pad-hint' }, '🕹️ Gira con el joystick · 🌀 Mantén Derrape en las curvas · 🎁 Usa tu objeto');
    const pad = h('div', { class: 'mg-pad' });
    this.driftBtn = this.button('jump', '🌀', 'Derrape', () => {
      this.driftHeld = true;
    }, pad);
    const rel = () => (this.driftHeld = false);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.driftBtn.addEventListener(ev, rel);
    this.itemBtn = this.button('act', '🎁', 'Objeto', () => this.useItem(this.me), pad);
    this.itemBtn.style.opacity = 0.5;
    this.hudEls = [this.posEl, this.scoreEl, this.mapCv];
    for (const el of this.hudEls) el.style.visibility = 'hidden';
    L0.append(this.posEl, this.scoreEl, this.mapCv, this.msgEl, this.hintEl, pad);
    this.later(9000, () => this.hintEl && (this.hintEl.style.opacity = 0));
  }

  drawMapBase() {
    const T = this.T;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < T.M; i++) {
      x0 = Math.min(x0, T.px[i]);
      x1 = Math.max(x1, T.px[i]);
      z0 = Math.min(z0, T.pz[i]);
      z1 = Math.max(z1, T.pz[i]);
    }
    const cw = this.mapCv.width, chh = this.mapCv.height, pad = 10;
    const s = Math.min((cw - pad * 2) / (x1 - x0), (chh - pad * 2) / (z1 - z0));
    this.mapXf = (x, z) => [cw / 2 + (x - (x0 + x1) / 2) * s, chh / 2 + (z - (z0 + z1) / 2) * s];
  }

  drawMap() {
    if (!this.mapXf) this.drawMapBase();
    const c = this.mapCv.getContext('2d'), T = this.T;
    c.clearRect(0, 0, this.mapCv.width, this.mapCv.height);
    c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i <= T.M; i += 4) {
      const [x, y] = this.mapXf(T.px[i % T.M], T.pz[i % T.M]);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = T.theme.edge[0];
    c.lineWidth = 3;
    c.stroke();
    for (const r of this.racers) {
      const [x, y] = this.mapXf(r.x, r.z);
      const mine = r.id === this.myId, human = !r.isBot;
      c.beginPath();
      c.arc(x, y, mine ? 5 : human ? 4.5 : 3, 0, Math.PI * 2);
      c.fillStyle = mine ? '#e0567f' : human ? '#7a5cff' : '#9c94b0';
      c.fill();
      if (human) {
        c.strokeStyle = '#fff';
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
  }

  msg(text, ms = 1500) {
    this.msgEl.textContent = text;
    this.msgEl.style.opacity = 1;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => this.msgEl && (this.msgEl.style.opacity = 0), ms);
  }

  setItemUI(it, rolling = false) {
    const span = this.itemBtn.querySelector('span');
    span.textContent = it ? ITEMS[it].icon : '🎁';
    this.itemBtn.style.opacity = it && !rolling ? 1 : 0.5;
    this.itemBtn.classList.toggle('kart-has', !!it && !rolling);
  }

  // ---------- preparación ----------
  setupPanel() {
    const g = this.game;
    let char = 'yo', diff = 'normal';
    const m = g.ui.modal({
      title: '🏎️ Carrera de carritos',
      narrow: true,
      closable: false,
      render: (body) => {
        body.appendChild(h('p', { class: 'center', style: { margin: '0 0 6px', fontSize: '15px' } }, `🏁 ${this.T.theme.name} · ${LAPS} vueltas`));
        if (!this.together) {
          body.appendChild(h('h3', { class: 'section-title' }, '¿Con quién corres?'));
          const row = h('div', { class: 'menu-row', style: { justifyContent: 'center', flexWrap: 'wrap' } });
          for (const c of [{ id: 'yo', name: g.profile.name, icon: g.profile.who === 'nayo' ? '🎀' : g.profile.who === 'jorge' ? '👓' : '🙂' }, ...CHARS]) {
            row.appendChild(h('button', { class: `btn tiny ${char === c.id ? 'pink' : ''}`, onclick: () => { char = c.id; m.refresh(); } }, `${c.icon} ${c.name}`));
          }
          body.appendChild(row);
        } else body.appendChild(h('p', { class: 'center', style: { fontSize: '16px' } }, `Corren ${g.profile.name} y ${this.partnerName} contra los peluditos 💞`));
        body.appendChild(h('h3', { class: 'section-title' }, 'Velocidad'));
        const row2 = h('div', { class: 'menu-row', style: { justifyContent: 'center' } });
        for (const [k, d] of Object.entries(DIFFS)) row2.appendChild(h('button', { class: `btn tiny ${diff === k ? 'pink' : ''}`, onclick: () => { diff = k; m.refresh(); } }, d.label));
        body.appendChild(row2);
        const row3 = h('div', { class: 'menu-row', style: { marginTop: '12px' } });
        row3.appendChild(h('button', { class: 'btn', onclick: () => { m.close(); this.send({ t: 'quit' }); this.finish(); } }, 'Salir'));
        row3.appendChild(h('button', { class: 'btn pink', onclick: () => {
          m.close();
          if (this.together) {
            this.goDiff = diff;
            if (this.guestReady) this.sendGo();
            else this.msg(`Esperando a ${this.partnerName}…`, 60000);
          } else this.startRace(diff, char);
        } }, '¡A correr!'));
        body.appendChild(row3);
      },
    });
  }

  sendGo() {
    if (this.phase !== 'setup') return;
    this.send({ t: 'go', diff: this.goDiff });
    this.startRace(this.goDiff, 'yo');
  }

  startRace(diff, char) {
    this.diff = DIFFS[diff] || DIFFS.normal;
    this.diffKey = diff;
    this.setupRacers(char);
    this.phase = 'count';
    this.msgEl.style.opacity = 0;
    this.drawMapBase();
    for (const el of this.hudEls) el.style.visibility = '';
    this.updateHud();
    this.placeCamera(true);
    this.countdown(() => {
      this.phase = 'race';
      this.raceT = 0;
    });
  }

  // ---------- física ----------
  boost(r, t) {
    r.boostT = Math.max(r.boostT, t);
    if (r.id === this.myId) {
      this.sfx('sparkle');
      this.fovKick = 1;
    }
  }

  drive(r, dt, ctrl) {
    const T = this.T, D = this.diff;
    let max = D.max * (r.isBot ? r.skill * r.spdMul : this.autoPilot ? r.spdMul : 1);
    if (r.finished && !r.isBot) max = D.max * 0.6;
    if (r.boostT > 0) max *= 1.42;
    if (r.rainT > 0) max *= 0.72;
    if (r.spinT > 0) max *= 0.2;
    if (this.phase !== 'race') max = 0;
    const target = ctrl.brake ? -6 : max;
    const acc = r.v < target ? (r.boostT > 0 ? 34 : 10) : 16;
    r.v += clamp(target - r.v, -acc * dt, acc * dt);
    // derrape
    if (ctrl.drift && !r.drift && Math.abs(ctrl.steer) > 0.3 && r.v > 9 && r.spinT <= 0) {
      r.drift = Math.sign(ctrl.steer);
      r.driftT = 0;
      r.hop = 0.22;
      if (r.id === this.myId) this.sfx('jump', { vol: 0.5 });
    }
    if (r.drift && (!ctrl.drift || r.v < 6 || r.spinT > 0)) {
      if (!ctrl.drift && r.spinT <= 0) {
        if (r.driftT > 1.5) this.boost(r, 1.1);
        else if (r.driftT > 0.75) this.boost(r, 0.6);
      }
      r.drift = 0;
      r.driftT = 0;
    }
    let turn;
    if (r.drift) {
      r.driftT += dt * (0.75 + 0.6 * Math.max(0, ctrl.steer * r.drift));
      turn = r.drift * (1.0 + 0.8 * ctrl.steer * r.drift);
    } else turn = ctrl.steer;
    const grip = clamp(Math.abs(r.v) / 7, 0.25, 1);
    r.yaw -= turn * (r.drift ? 2.1 : 2.25) * grip * dt * (r.v < 0 ? -1 : 1);
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
    const slide = r.drift ? -r.drift * r.v * 0.16 : 0;
    r.x += (fx * r.v - fz * slide) * dt;
    r.z += (fz * r.v + fx * slide) * dt;
    this.keepOnTrack(r, dt);
    r.boostT = Math.max(0, r.boostT - dt);
    r.rainT = Math.max(0, r.rainT - dt);
    r.shieldT = Math.max(0, r.shieldT - dt);
    r.spinT = Math.max(0, r.spinT - dt);
  }

  keepOnTrack(r, dt) {
    const T = this.T;
    const ns = nearestSample(T, r.x, r.z, r.idx, 25);
    this.advance(r, ns.i);
    const lim = TRACK_W / 2 - 0.8;
    if (Math.abs(ns.lat) > lim) {
      const over = Math.abs(ns.lat) - lim, sg = Math.sign(ns.lat);
      r.x -= T.nx[ns.i] * over * sg;
      r.z -= T.nz[ns.i] * over * sg;
      r.v *= Math.pow(0.55, dt);
      r.yaw = dampAngle(r.yaw, Math.atan2(T.tx[ns.i], T.tz[ns.i]) + (r.v < 0 ? Math.PI : 0), 3, dt);
      if (r.id === this.myId && this.t - (this.wallSfxT || 0) > 0.45) {
        this.wallSfxT = this.t;
        this.sfx('bounce', { vol: 0.4 });
      }
    }
    r.lat = clamp(ns.lat, -lim, lim);
    r.y = damp(r.y, T.py[ns.i], 10, dt);
  }

  advance(r, i) {
    const M = this.T.M;
    let d = i - r.idx;
    if (d < -M / 2) d += M;
    if (d > M / 2) d -= M;
    r.idx = i;
    r.prog += d;
    const lap = Math.floor(r.prog / M) + 1;
    if (lap > r.lap) {
      r.lap = lap;
      this.onLap(r);
    }
  }

  onLap(r) {
    if (r.lap > LAPS && !r.finished) {
      r.finished = true;
      r.time = this.raceT;
      if (r.id === this.myId) this.onMyFinish();
      else if (this.together && this.host && r.isBot) this.checkEnd();
      return;
    }
    if (r.id !== this.myId || r.lap < 2 || r.lap > LAPS) return;
    if (r.lap === LAPS) {
      this.msg('🏁 ¡Última vuelta!', 1800);
      this.sfx('fanfare');
    } else {
      this.msg(`Vuelta ${r.lap}/${LAPS}`, 1400);
      this.sfx('ding');
    }
  }

  ranking() {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.time - b.time;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.prog - a.prog;
    });
  }

  // controles del bot (también maneja mi carrito cuando ya llegué)
  botCtrl(r, dt, rank, n) {
    const T = this.T, M = T.M;
    r.laneT -= dt;
    if (r.laneT <= 0) {
      r.laneT = 2 + this.rand() * 3;
      r.laneGoal = (this.rand() * 2 - 1) * (TRACK_W / 2 - 2.2);
    }
    r.lane = damp(r.lane, r.laneGoal, 1.2, dt);
    let off = r.lane;
    if (!r.item && r.isBot) {
      for (let k = 0; k < this.T.boxes.length; k++) {
        const b = T.boxes[k];
        const ahead = (b.s - r.idx + M) % M;
        if (ahead > 4 && ahead < 34 && this.boxHidden[k] <= this.t && Math.abs(b.off - r.lane) < 2.6) {
          off = b.off;
          break;
        }
      }
    }
    const look = Math.round(7 + Math.abs(r.v) * 0.45);
    const j = (r.idx + look) % M;
    const ax = T.px[j] + T.nx[j] * off, az = T.pz[j] + T.nz[j] * off;
    const da = angleDiff(r.yaw, Math.atan2(ax - r.x, az - r.z));
    const steer = clamp(-da * 2.4, -1, 1);
    let c = 0;
    for (let k = 4; k <= 28; k += 4) c = Math.max(c, T.curv[(r.idx + k) % M]);
    let mul = 1 - clamp((c - 0.03) * 3.2, 0, 0.25);
    // que la carrera siempre esté reñida
    if (r.isBot) {
      let best = -Infinity;
      for (const o of this.racers) if (!o.isBot) best = Math.max(best, o.prog);
      const gap = r.prog - best;
      if (gap > 70) mul *= 0.9;
      else if (gap < -70) mul *= 1.1;
    }
    r.spdMul = mul;
    return { steer, brake: false, drift: false };
  }

  // ---------- objetos ----------
  pickBoxes(r) {
    const T = this.T, M = T.M;
    for (let k = 0; k < T.boxes.length; k++) {
      if (this.boxHidden[k] > this.t) continue;
      const b = T.boxes[k];
      let ds = Math.abs(b.s - r.idx);
      ds = Math.min(ds, M - ds);
      if (ds > 1.5 || Math.abs(r.lat - b.off) > 1.4) continue;
      this.boxHidden[k] = this.t + 3;
      this.send({ t: 'box', i: k });
      if (r.item || r.itemRoll) continue;
      const rank = this.ranking().indexOf(r);
      const it = rollItem(rank, this.racers.length, this.rand);
      if (r.id === this.myId) {
        this.sfx('box');
        r.itemRoll = 0.9;
        r.itemPending = it;
      } else {
        r.item = it;
        r.itemT = 1 + this.rand() * 3;
      }
    }
  }

  useItem(r) {
    if (!r || !r.item || this.phase !== 'race' || r.finished) return;
    const it = r.item;
    r.item = null;
    if (r.id === this.myId) this.setItemUI(null);
    if (it === 'turbo') this.boost(r, 1.3);
    else if (it === 'escudo') {
      r.shieldT = 7;
      if (r.id === this.myId) this.sfx('sparkle');
    } else if (it === 'burbuja') {
      const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
      const id = `${this.myId}-${++this.hzSeq}`;
      const hz = { id, x: r.x - fx * 2.4, z: r.z - fz * 2.4, y: r.y };
      this.addHazard(hz);
      this.send({ t: 'hz', ...hz });
      if (r.id === this.myId) this.sfx('bubble');
    } else if (it === 'nube') {
      const rk = this.ranking();
      const i = rk.indexOf(r);
      const tgt = i > 0 ? rk[i - 1] : rk[1];
      if (tgt) {
        this.rainOn(tgt.id);
        if (tgt.local) this.applyRain(tgt);
        else this.send({ t: 'rain', target: tgt.id });
        if (r.id === this.myId) this.msg(`🌧️ ¡Nubecita para ${tgt.name}!`, 1400);
      }
    }
  }

  rainOn(id) {
    const r = this.byId.get(id);
    if (r) r.rainVis = 2.8;
  }

  applyRain(r) {
    if (r.shieldT > 0) {
      r.shieldT = 0;
      if (r.id === this.myId) this.sfx('pop');
      return;
    }
    r.rainT = 2.8;
    r.rainVis = 2.8;
    if (r.id === this.myId) {
      this.sfx('splash');
      this.msg('🌧️ ¡Una nubecita te mojó!', 1400);
    }
  }

  addHazard(hz) {
    if (this.hazards.has(hz.id)) return;
    const mesh = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
    mesh.position.set(hz.x, hz.y + 0.8, hz.z);
    this.scene.add(mesh);
    this.hazards.set(hz.id, { ...hz, mesh, born: this.t });
  }

  removeHazard(id) {
    const hz = this.hazards.get(id);
    if (!hz) return;
    this.scene.remove(hz.mesh);
    this.particles.burst(hz.x, hz.y + 0.8, hz.z, '#bfe4ff', 10, { speed: 3, life: 0.5 });
    this.hazards.delete(id);
  }

  hitHazards(r) {
    for (const hz of this.hazards.values()) {
      if (Math.hypot(hz.x - r.x, hz.z - r.z) > 1.35) continue;
      this.removeHazard(hz.id);
      this.send({ t: 'hzx', id: hz.id });
      if (r.shieldT > 0) {
        r.shieldT = 0;
        if (r.id === this.myId) this.sfx('pop');
        continue;
      }
      r.spinT = 1.1;
      r.v *= 0.4;
      r.drift = 0;
      if (r.id === this.myId) {
        this.sfx('dizzy');
        this.msg('🫧 ¡Burbuja pegajosa!', 1200);
      }
    }
  }

  // ---------- bucle ----------
  tick(dt) {
    if (this.phase === 'setup') {
      this.idleCamera(dt);
      return;
    }
    dt = Math.min(dt, 0.05);
    if (this.phase === 'race') this.raceT += dt;
    const inp = this.game.input;
    const rk = this.ranking();
    const n = this.racers.length;
    for (const r of this.racers) {
      if (r.local) {
        let ctrl;
        if (r.isBot || r.finished || this.autoPilot) ctrl = this.botCtrl(r, dt, rk.indexOf(r), n);
        else {
          let steer = clamp(inp.move.x * 1.3, -1, 1);
          if (this.keys.ArrowLeft || this.keys.KeyA) steer = -1;
          if (this.keys.ArrowRight || this.keys.KeyD) steer = 1;
          const brake = inp.move.y > 0.6 || this.keys.ArrowDown || this.keys.KeyS;
          ctrl = { steer, brake, drift: this.driftHeld };
        }
        this.drive(r, dt, ctrl);
        if (this.phase === 'race') {
          this.pickBoxes(r);
          this.hitHazards(r);
          this.hitPads(r);
          this.pushApart(r);
          if (r.isBot && r.item) {
            r.itemT -= dt;
            if (r.itemT <= 0) this.botUse(r, rk);
          }
        }
      } else this.followNet(r, dt);
      if (r.itemRoll) {
        r.itemRoll -= dt;
        if (r.itemRoll <= 0) {
          r.itemRoll = 0;
          r.item = r.itemPending;
          this.setItemUI(r.item);
          this.sfx('coin');
        } else this.setItemUI(Object.keys(ITEMS)[Math.floor(this.t * 12) % 4], true);
      }
      this.poseRacer(r, dt);
    }
    // burbujas que flotan (y se van solitas después de un rato)
    for (const hz of [...this.hazards.values()]) {
      hz.mesh.position.y = hz.y + 0.8 + Math.sin(this.t * 3 + hz.x) * 0.12;
      if (this.t - hz.born > 40) this.removeHazard(hz.id);
    }
    this.updateBoxes();
    this.updateCamera(dt);
    this.netSend(dt);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.updateHud(rk);
    }
    // ¿voy al revés?
    const me = this.me;
    if (me && this.phase === 'race' && !me.finished) {
      const T = this.T;
      const back = Math.cos(me.yaw - Math.atan2(T.tx[me.idx], T.tz[me.idx])) < -0.3 && me.v > 3;
      this.wrongT = back ? this.wrongT + dt : 0;
      if (this.wrongT > 1.2 && this.t - (this.wrongMsgT || 0) > 3) {
        this.wrongMsgT = this.t;
        this.msg('↩️ ¡Vas al revés!', 1500);
      }
    }
  }

  botUse(r, rk) {
    const it = r.item;
    if (it === 'burbuja') {
      const i = rk.indexOf(r);
      const behind = rk[i + 1];
      if (behind && r.prog - behind.prog < 25) this.useItem(r);
      else if (r.itemT < -6) this.useItem(r);
      return;
    }
    if (it === 'nube' && rk.indexOf(r) === 0) {
      r.item = null;
      return;
    }
    this.useItem(r);
  }

  hitPads(r) {
    const T = this.T, M = T.M;
    for (const p of T.pads) {
      let ds = Math.abs(p.s - r.idx);
      ds = Math.min(ds, M - ds);
      if (ds <= 2 && Math.abs(r.lat - p.off) < 1.5 && r.boostT < 0.5) this.boost(r, 0.9);
    }
  }

  pushApart(r) {
    for (const o of this.racers) {
      if (o === r) continue;
      const dx = r.x - o.x, dz = r.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.5 || d < 1e-4) continue;
      const push = (1.5 - d) * (o.local ? 0.5 : 1);
      r.x += (dx / d) * push;
      r.z += (dz / d) * push;
      if (r.id === this.myId && this.t - (this.bumpT || 0) > 0.5) {
        this.bumpT = this.t;
        this.sfx('bounce', { vol: 0.5, pitch: 0.8 });
      }
    }
  }

  followNet(r, dt) {
    const n = r.net;
    if (!n) return;
    n.x += Math.sin(n.yaw) * n.v * dt;
    n.z += Math.cos(n.yaw) * n.v * dt;
    r.x = damp(r.x, n.x, 10, dt);
    r.z = damp(r.z, n.z, 10, dt);
    r.yaw = dampAngle(r.yaw, n.yaw, 12, dt);
    r.v = n.v;
    const ns = nearestSample(this.T, r.x, r.z, r.idx, 30);
    r.idx = ns.i;
    r.lat = ns.lat;
    r.y = damp(r.y, this.T.py[ns.i], 10, dt);
    r.prog = n.prog;
    r.drift = n.dr;
    r.boostT = n.f & 2 ? 0.2 : 0;
    r.spinT = n.f & 1 ? 0.2 : 0;
    r.shieldT = n.f & 8 ? 0.2 : 0;
    if (n.f & 4) r.rainVis = Math.max(r.rainVis || 0, 0.3);
    if (n.fin && !r.finished) {
      r.finished = true;
      r.time = n.time;
    }
  }

  poseRacer(r, dt) {
    const T = this.T;
    r.root.position.set(r.x, r.y, r.z);
    r.root.rotation.y = r.yaw;
    r.hop = Math.max(0, r.hop - dt);
    r.spinVis = r.spinT > 0 ? r.spinVis + dt * 14 : damp(r.spinVis, Math.round(r.spinVis / (Math.PI * 2)) * Math.PI * 2, 8, dt);
    const j = (r.idx + 2) % T.M, i0 = (r.idx - 2 + T.M) % T.M;
    const slope = Math.atan2(T.py[j] - T.py[i0], 4 * T.ds);
    r.body.rotation.set(-slope * (Math.cos(r.yaw - Math.atan2(T.tx[r.idx], T.tz[r.idx])) >= 0 ? 1 : -1), r.drift * 0.38 + r.spinVis, r.drift * -0.06);
    r.body.position.y = Math.sin(r.hop * 14) * r.hop * 1.2 + (Math.abs(r.v) > 1 ? Math.sin(this.t * 30 + r.x) * 0.015 : 0);
    r.shadow.position.set(r.x, r.y + 0.03, r.z);
    r.shield.visible = r.shieldT > 0;
    if (r.rainVis > 0) {
      r.rainVis -= dt;
      r.rainCloud.visible = true;
      r.rainCloud.position.x = Math.sin(this.t * 3) * 0.2;
      if (Math.random() < dt * 14) this.particles.burst(r.x + (Math.random() - 0.5), r.y + 2, r.z + (Math.random() - 0.5), '#9fd0ff', 2, { speed: 0.5, life: 0.5, grav: 14, up: -2 });
    } else r.rainCloud.visible = false;
    if (r.avatar) r.avatar.update(dt, { speed: 0, onGround: true, sitting: true });
    // los nombres no tapan la vista cuando alguien pasa pegadito a la cámara
    if (r.tag) r.tag.visible = this.camera.position.distanceToSquared(r.root.position) > 42;
    // chispitas del derrape y del turbo
    if (r.drift && r.driftT > 0.75 && Math.random() < dt * 30) {
      const col = r.driftT > 1.5 ? '#ff6fb1' : '#7fc8ff';
      const bx = -Math.sin(r.yaw) * 0.9, bz = -Math.cos(r.yaw) * 0.9;
      this.particles.sparkle(r.x + bx, r.y + 0.3, r.z + bz, 2, col, 0.6);
    }
    if (r.boostT > 0 && Math.random() < dt * 25) this.particles.sparkle(r.x - Math.sin(r.yaw) * 1.1, r.y + 0.5, r.z - Math.cos(r.yaw) * 1.1, 2, '#ffe27a', 0.5);
  }

  updateBoxes() {
    const T = this.T;
    const m4 = _m4, q = _q, v = _v, s = _s, e = _e;
    T.boxes.forEach((b, k) => {
      const hidden = this.boxHidden[k] > this.t;
      const back = hidden ? 0 : clamp((this.t - this.boxHidden[k]) * 3, 0, 1);
      const sc = hidden ? 0.001 : back;
      q.setFromEuler(e.set(0.3, this.t * 1.6 + k, 0.2));
      m4.compose(v.set(T.px[b.s] + T.nx[b.s] * b.off, T.py[b.s] + 1 + Math.sin(this.t * 2 + k) * 0.15, T.pz[b.s] + T.nz[b.s] * b.off), q, s.set(sc, sc, sc));
      this.boxes.setMatrixAt(k, m4);
    });
    this.boxes.instanceMatrix.needsUpdate = true;
  }

  placeCamera(snap = false, dt = 1) {
    const me = this.me;
    if (!me) return;
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
    const back = 6.4, up = 3.1;
    const want = _want.set(me.x - fx * back, me.y + up, me.z - fz * back);
    const look = _look.set(me.x + fx * 5, me.y + 1.1, me.z + fz * 5);
    if (snap) {
      this.camPos.copy(want);
      this.camLook.copy(look);
    } else {
      const k = 1 - Math.exp(-8 * dt);
      this.camPos.lerp(want, k);
      this.camLook.lerp(look, 1 - Math.exp(-12 * dt));
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  updateCamera(dt) {
    this.placeCamera(false, dt);
    const me = this.me;
    const boosting = me && me.boostT > 0;
    const fov = 58 + (boosting ? 9 : 0) + clamp(((me?.v || 0) - 12) * 0.35, 0, 4);
    this.camera.fov = damp(this.camera.fov, fov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  idleCamera() {
    const T = this.T;
    const a = this.t * 0.15;
    this.camera.position.set(Math.cos(a) * 90, 45, Math.sin(a) * 90);
    this.camera.lookAt(T.px[0] * 0.3, 0, T.pz[0] * 0.3);
  }

  updateHud(rk = this.ranking()) {
    const me = this.me;
    if (!me) return;
    const pos = rk.indexOf(me) + 1;
    this.posTxt.textContent = `${pos}.º`;
    this.posOf.textContent = `/${this.racers.length}`;
    this.lapTxt.textContent = `${clamp(me.lap, 1, LAPS)}/${LAPS}`;
    this.timeTxt.textContent = fmtKart(me.finished ? me.time : this.raceT);
    this.drawMap();
  }

  // ---------- red ----------
  netSend(dt) {
    if (!this.together || this.phase === 'setup') return;
    this.sendT -= dt;
    const me = this.me;
    if (me && this.sendT <= 0) {
      this.sendT = 1 / 12;
      const f = (me.spinT > 0 ? 1 : 0) | (me.boostT > 0 ? 2 : 0) | (me.rainT > 0 ? 4 : 0) | (me.shieldT > 0 ? 8 : 0);
      this.send({ t: 'me', x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), v: +me.v.toFixed(1), prog: +me.prog.toFixed(1), dr: me.drift, f, fin: me.finished ? 1 : 0, time: me.time });
    }
    if (this.host) {
      this.botSendT -= dt;
      if (this.botSendT <= 0) {
        this.botSendT = 0.1;
        const l = this.racers.filter((r) => r.isBot).map((r) => [r.id, +r.x.toFixed(2), +r.z.toFixed(2), +r.yaw.toFixed(3), +r.v.toFixed(1), +r.prog.toFixed(1), r.drift, (r.spinT > 0 ? 1 : 0) | (r.boostT > 0 ? 2 : 0) | (r.rainT > 0 ? 4 : 0) | (r.shieldT > 0 ? 8 : 0), r.finished ? 1 : 0, +r.time.toFixed(2)]);
        this.send({ t: 'bots', l });
      }
    }
  }

  onMsg(d) {
    switch (d.t) {
      case 'ready':
        if (!this.host) return;
        this.guestReady = true;
        if (this.goDiff && this.phase === 'setup') this.sendGo();
        break;
      case 'go':
        if (this.host || this.phase !== 'setup') return;
        this.game.ui.closeAll();
        this.startRace(d.diff, 'yo');
        break;
      case 'me': {
        const r = this.byId.get(this.myId === 'p0' ? 'p1' : 'p0');
        if (!r) return;
        r.net = r.net || {};
        Object.assign(r.net, d);
        if (d.fin && this.host && this.partnerFin === null) {
          this.partnerFin = d.time;
          this.checkEnd();
        }
        break;
      }
      case 'bots':
        if (this.host) return;
        for (const [id, x, z, yaw, v, prog, dr, f, fin, time] of d.l) {
          const r = this.byId.get(id);
          if (!r) continue;
          r.net = r.net || {};
          Object.assign(r.net, { x, z, yaw, v, prog, dr, f, fin, time });
        }
        break;
      case 'box':
        if (d.i >= 0 && d.i < this.boxHidden.length) this.boxHidden[d.i] = this.t + 3;
        break;
      case 'hz':
        this.addHazard({ id: d.id, x: d.x, z: d.z, y: d.y });
        break;
      case 'hzx':
        this.removeHazard(d.id);
        break;
      case 'rain': {
        const r = this.byId.get(d.target);
        if (!r) return;
        this.rainOn(r.id);
        if (r.local) this.applyRain(r);
        break;
      }
      case 'res':
        if (!this.host) this.showResults(d.order);
        break;
    }
  }

  // ---------- final ----------
  onMyFinish() {
    const me = this.me;
    const pos = this.ranking().indexOf(me) + 1;
    this.sfx(pos === 1 ? 'fanfare' : 'win');
    this.msg(pos === 1 ? '🏆 ¡Primer lugar!' : `🏁 ¡Llegaste ${pos}.º!`, 2600);
    this.particles.confetti(me.x, me.y + 2, me.z, 40);
    this.setItemUI(null);
    if (!this.together) this.later(2600, () => this.endRace());
    else if (this.host) this.checkEnd();
    else this.later(25000, () => !this.resultsOpen && this.game.ui.toast('Esperando el resultado…', '', 2000));
  }

  checkEnd() {
    if (!this.host || this.endSent) return;
    const me = this.me;
    const both = me.finished && this.partnerFin !== null;
    if (both) {
      this.endSent = true;
      this.later(1800, () => this.endRace());
    } else if ((me.finished || this.partnerFin !== null) && !this.endTimer) {
      this.endTimer = this.later(20000, () => {
        if (this.endSent) return;
        this.endSent = true;
        this.endRace();
      });
    }
  }

  endRace() {
    if (this.resultsOpen) return;
    const rk = this.ranking();
    const order = rk.map((r) => ({ id: r.id, name: r.name, icon: r.icon, time: r.finished ? +r.time.toFixed(2) : null, bot: r.isBot }));
    if (this.together) this.send({ t: 'res', order });
    this.showResults(order);
  }

  showResults(order) {
    if (this.resultsOpen) return;
    this.phase = 'done';
    const g = this.game;
    const myPos = order.findIndex((o) => o.id === this.myId) + 1;
    const me = order[myPos - 1];
    const otherId = this.myId === 'p0' ? 'p1' : 'p0';
    const partnerPos = this.together ? order.findIndex((o) => o.id === otherId) + 1 : 0;
    let stars = [40, 30, 24, 20, 18, 16, 15, 14][myPos - 1] || 14;
    if (this.together && myPos <= 3 && partnerPos <= 3) stars += 10;
    if (me?.time) g.record('karts', me.time, true);
    this.stat('kartRaces');
    if (myPos === 1 || (this.together && partnerPos === 1)) this.stat('kartWins');
    if (myPos === 1) g.album('mg:karts_win');
    const prevBest = g.world.data.records?.karts;
    const isRecord = me?.time && (!prevBest || me.time < prevBest);
    const title = myPos === 1 ? '🏆 ¡Ganaste la carrera!' : `🏁 Llegaste en ${myPos}.º lugar`;
    let sub = this.together ? (partnerPos === 1 && myPos !== 1 ? `¡Ganó ${this.partnerName}! 💞` : `${this.partnerName} llegó en ${partnerPos}.º`) : '';
    if (isRecord) sub = (sub ? sub + ' · ' : '') + '⏱️ ¡Nuevo récord!';
    const lines = order.map((o, i) => [`${i + 1}. ${o.icon} ${o.name}${o.id === this.myId ? ' (tú)' : ''}`, o.time ? fmtKart(o.time) : 'en camino']);
    this.results({ title, sub, lines, stars, why: 'karts', againLabel: '🏁 Otra pista', grid: true });
  }

  cleanup() {
    clearTimeout(this.msgTimer);
    removeEventListener('keydown', this.onKey);
    removeEventListener('keyup', this.onKey);
    for (const r of this.racers) r.avatar?.dispose();
    for (const im of [this.puffs, this.posts, this.boxes]) im?.dispose();
    for (const t of [this.checkerTex, this.arrowTex]) t?.dispose();
    for (const x of [this.puffGeo, this.puffMat, this.seaGeo, this.seaMat, this.postGeo, this.postMat, this.padGeo, this.padMat, this.boxGeo, this.boxMat, this.bubbleGeo, this.bubbleMat, this.shieldGeo, this.shieldMat, this.rainGeo, this.rainMat, this.roadMat]) x?.dispose();
    this.scene.background?.dispose?.();
    this.game.input.setJoyVisible(true);
  }
}

registerMode(KartMode);
