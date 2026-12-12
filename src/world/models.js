// Modelos 3D hechos con código: muebles, estaciones y piezas para personajes.
// Todo se combina en geometrías con colores por vértice y material "toon".
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let gradient = null;
function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([150, 200, 235, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const matCache = new Map();
export function toonMat(color, opts = {}) {
  const { unique, ...rest } = opts;
  const key = color + JSON.stringify(rest);
  if (!unique && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: gradientMap(), ...rest });
  if (!unique) matCache.set(key, m);
  return m;
}
let vcMat = null;
export function toonVC() {
  if (!vcMat) vcMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
  return vcMat;
}
export function makeToonVC(opts = {}) {
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(), ...opts });
}

const tmpColor = new THREE.Color();

// Constructor de modelos: junta primitivas con color.
export class MB {
  constructor() {
    this.parts = [];
  }
  add(geo, color, x = 0, y = 0, z = 0, o = {}) {
    let g = geo;
    if (!g.index) g = g; // ya no indexada
    g.deleteAttribute('uv');
    if (o.sx || o.sy || o.sz) g.scale(o.sx || 1, o.sy || 1, o.sz || 1);
    if (o.rx) g.rotateX(o.rx);
    if (o.rz) g.rotateZ(o.rz);
    if (o.ry) g.rotateY(o.ry);
    g.translate(x, y, z);
    tmpColor.set(color);
    if (o.emissive) tmpColor.multiplyScalar(1.0);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = tmpColor.r;
      cols[i * 3 + 1] = tmpColor.g;
      cols[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (!g.index) {
      const idx = [];
      for (let i = 0; i < n; i++) idx.push(i);
      g.setIndex(idx);
    }
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, o = {}) {
    const g = o.r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, color, x, y, z, o);
  }
  sphere(r, color, x, y, z, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.segY || 9, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI), color, x, y, z, o);
  }
  cyl(rt, rb, h, color, x, y, z, o = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 10, 1, !!o.open), color, x, y, z, o);
  }
  cone(r, h, color, x, y, z, o = {}) {
    return this.add(new THREE.ConeGeometry(r, h, o.seg || 10), color, x, y, z, o);
  }
  torus(R, r, color, x, y, z, o = {}) {
    return this.add(new THREE.TorusGeometry(R, r, o.segR || 6, o.segT || 16, o.arc || Math.PI * 2), color, x, y, z, o);
  }
  geometry() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat = toonVC()) {
    return new THREE.Mesh(this.geometry(), mat);
  }
}

// ---------- Muebles (centrados en x/z = 0.5, base en y = 0) ----------
const WOOD = '#e8c39a', WOOD_D = '#c99d74', PINK = '#ffb3c7', SKY = '#a9d8ff', CREAM = '#fff7ea', LAV = '#cdb8f5', MINT = '#a8ecd0';

export const FURNITURE = {
  banca(m) {
    m.box(0.95, 0.1, 0.42, WOOD, 0.5, 0.42, 0.5, { r: 0.04 });
    m.box(0.95, 0.32, 0.08, WOOD, 0.5, 0.68, 0.3, { r: 0.04 });
    for (const x of [0.1, 0.9]) {
      m.box(0.08, 0.42, 0.08, WOOD_D, x, 0.21, 0.36);
      m.box(0.08, 0.42, 0.08, WOOD_D, x, 0.21, 0.66);
    }
    m.sphere(0.07, PINK, 0.12, 0.86, 0.3);
    m.sphere(0.07, PINK, 0.88, 0.86, 0.3);
  },
  mesa(m) {
    m.cyl(0.46, 0.46, 0.08, WOOD, 0.5, 0.72, 0.5, { seg: 16 });
    m.cyl(0.47, 0.47, 0.03, PINK, 0.5, 0.77, 0.5, { seg: 16 });
    m.cyl(0.06, 0.08, 0.7, WOOD_D, 0.5, 0.35, 0.5);
    m.cyl(0.25, 0.28, 0.05, WOOD_D, 0.5, 0.03, 0.5);
  },
  silla(m) {
    m.box(0.5, 0.08, 0.5, PINK, 0.5, 0.42, 0.5, { r: 0.03 });
    m.box(0.5, 0.5, 0.08, PINK, 0.5, 0.72, 0.27, { r: 0.04 });
    for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) m.box(0.06, 0.42, 0.06, WOOD, x, 0.21, z);
    m.sphere(0.06, '#fff', 0.5, 0.86, 0.25);
  },
  sombrilla(m) {
    m.cyl(0.035, 0.035, 2.0, CREAM, 0.5, 1.0, 0.5);
    m.cone(1.0, 0.45, PINK, 0.5, 2.0, 0.5, { seg: 16 });
    m.cone(0.9, 0.38, '#fff', 0.5, 2.0, 0.5, { seg: 16, ry: Math.PI / 16 });
    m.sphere(0.07, '#fff', 0.5, 2.26, 0.5);
    m.cyl(0.25, 0.3, 0.08, WOOD_D, 0.5, 0.04, 0.5);
  },
  columpio(m) {
    for (const x of [0.02, 0.98]) {
      m.cyl(0.05, 0.05, 2.2, WOOD_D, x, 1.0, 0.3, { rx: 0.25 });
      m.cyl(0.05, 0.05, 2.2, WOOD_D, x, 1.0, 0.7, { rx: -0.25 });
    }
    m.cyl(0.05, 0.05, 1.1, WOOD, 0.5, 2.05, 0.5, { rz: Math.PI / 2 });
  },
  columpio_asiento(m) {
    m.cyl(0.015, 0.015, 1.5, CREAM, 0.25, -0.75, 0);
    m.cyl(0.015, 0.015, 1.5, CREAM, 0.75, -0.75, 0);
    m.box(0.62, 0.07, 0.32, SKY, 0.5, -1.5, 0, { r: 0.03 });
  },
  letrero(m) {
    m.cyl(0.05, 0.05, 1.0, WOOD_D, 0.5, 0.5, 0.5);
    m.box(0.9, 0.5, 0.08, WOOD, 0.5, 1.05, 0.5, { r: 0.05 });
  },
  maceta(m) {
    m.cyl(0.26, 0.2, 0.34, '#ffb59e', 0.5, 0.17, 0.5, { seg: 12 });
    m.cyl(0.28, 0.28, 0.06, '#ffc8b6', 0.5, 0.35, 0.5, { seg: 12 });
    m.sphere(0.22, '#93dcab', 0.5, 0.52, 0.5);
    m.sphere(0.07, '#ff9ec4', 0.42, 0.68, 0.45);
    m.sphere(0.07, '#ffe27a', 0.6, 0.64, 0.56);
  },
  farol(m) {
    m.cyl(0.05, 0.07, 1.4, '#8d86a8', 0.5, 0.7, 0.5);
    m.cyl(0.18, 0.2, 0.08, '#8d86a8', 0.5, 0.04, 0.5);
    m.sphere(0.2, '#fff3b0', 0.5, 1.55, 0.5);
    m.cone(0.24, 0.16, '#8d86a8', 0.5, 1.78, 0.5);
  },
  cerca(m) {
    for (const x of [0.15, 0.5, 0.85]) {
      m.box(0.12, 0.7, 0.08, CREAM, x, 0.35, 0.5, { r: 0.03 });
      m.cone(0.08, 0.12, CREAM, x, 0.76, 0.5, { seg: 4, ry: Math.PI / 4 });
    }
    m.box(1.0, 0.08, 0.06, CREAM, 0.5, 0.25, 0.5);
    m.box(1.0, 0.08, 0.06, CREAM, 0.5, 0.52, 0.5);
  },
  alfombra(m) {
    m.cyl(0.48, 0.48, 0.03, PINK, 0.5, 0.015, 0.5, { seg: 20 });
    m.cyl(0.36, 0.36, 0.035, '#fff', 0.5, 0.02, 0.5, { seg: 20 });
    m.cyl(0.22, 0.22, 0.04, LAV, 0.5, 0.025, 0.5, { seg: 20 });
  },
  cama_mascota(m) {
    m.torus(0.3, 0.12, SKY, 0.5, 0.12, 0.5, { rx: Math.PI / 2, segT: 18 });
    m.cyl(0.32, 0.32, 0.06, '#fff', 0.5, 0.05, 0.5, { seg: 16 });
  },
  estante(m) {
    m.box(0.9, 1.6, 0.4, WOOD, 0.5, 0.8, 0.5);
    for (const y of [0.4, 0.8, 1.2]) m.box(0.82, 0.05, 0.36, WOOD_D, 0.5, y, 0.52);
    const books = [PINK, SKY, LAV, MINT, '#ffe27a'];
    for (let i = 0; i < 5; i++) m.box(0.1, 0.28, 0.26, books[i], 0.2 + i * 0.13, 0.57, 0.55);
    for (let i = 0; i < 4; i++) m.box(0.1, 0.26, 0.26, books[(i + 2) % 5], 0.25 + i * 0.13, 0.96, 0.55);
  },
  parrillita(m) {
    m.box(0.8, 0.5, 0.6, '#ffb3c7', 0.5, 0.25, 0.5, { r: 0.06 });
    m.box(0.78, 0.04, 0.58, '#6d6880', 0.5, 0.52, 0.5);
    for (let i = 0; i < 5; i++) m.box(0.04, 0.03, 0.56, '#3e3a4a', 0.2 + i * 0.15, 0.55, 0.5);
    m.sphere(0.08, '#ff9e9e', 0.35, 0.6, 0.5, { sx: 1.4, sy: 0.6 });
  },
  cojin(m) {
    m.box(0.6, 0.22, 0.6, '#ffd1e3', 0.5, 0.11, 0.5, { r: 0.1 });
    m.sphere(0.05, '#fff', 0.5, 0.23, 0.5);
  },
  arco_flores(m) {
    m.torus(0.48, 0.07, '#93dcab', 0.5, 0.95, 0.5, { arc: Math.PI, segT: 14 });
    m.cyl(0.06, 0.06, 0.95, '#93dcab', 0.02, 0.48, 0.5);
    m.cyl(0.06, 0.06, 0.95, '#93dcab', 0.98, 0.48, 0.5);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      m.sphere(0.075, ['#ff9ec4', '#fff', '#ffe27a', '#cdb8f5'][i % 4], 0.5 + Math.cos(a) * 0.48, 0.95 + Math.sin(a) * 0.48, 0.5);
    }
  },
  peluche(m) {
    m.sphere(0.25, '#ffffff', 0.5, 0.25, 0.5, { sx: 1.3, sy: 0.9 });
    m.sphere(0.17, '#ffffff', 0.3, 0.33, 0.5);
    m.sphere(0.19, '#ffffff', 0.68, 0.36, 0.5);
    m.sphere(0.025, '#5a4668', 0.44, 0.3, 0.73);
    m.sphere(0.025, '#5a4668', 0.56, 0.3, 0.73);
    m.sphere(0.035, '#ffb3c7', 0.38, 0.25, 0.71, { sz: 0.4 });
    m.sphere(0.035, '#ffb3c7', 0.62, 0.25, 0.71, { sz: 0.4 });
  },
  cama(m) {
    m.box(0.96, 0.3, 1.9, WOOD, 0.5, 0.15, 0.95 - 0.0, { r: 0.05 });
    m.box(0.92, 0.14, 1.8, '#fff', 0.5, 0.36, 0.95, { r: 0.06 });
    m.box(0.94, 0.12, 1.2, '#ffd6e0', 0.5, 0.44, 1.25, { r: 0.06 });
    m.box(0.36, 0.12, 0.26, '#fff', 0.28, 0.5, 0.25, { r: 0.06 });
    m.box(0.36, 0.12, 0.26, '#fff', 0.72, 0.5, 0.25, { r: 0.06 });
    m.box(0.96, 0.7, 0.08, WOOD_D, 0.5, 0.35, 0.02, { r: 0.04 });
  },
  reloj(m) {
    m.cyl(0.32, 0.36, 0.7, '#f2e6cc', 0.5, 0.35, 0.5, { seg: 12 });
    m.cyl(0.4, 0.4, 0.06, '#fff7e0', 0.5, 0.73, 0.5, { seg: 16 });
    m.box(0.04, 0.25, 0.3, '#c9a76a', 0.5, 0.88, 0.5, { rx: -0.5 });
  },
  fuente(m) {
    m.cyl(0.48, 0.5, 0.3, '#d9d4e8', 0.5, 0.15, 0.5, { seg: 16 });
    m.cyl(0.42, 0.42, 0.05, '#9fd8ff', 0.5, 0.29, 0.5, { seg: 16 });
    m.cyl(0.08, 0.1, 0.55, '#d9d4e8', 0.5, 0.5, 0.5);
    m.cyl(0.2, 0.12, 0.1, '#d9d4e8', 0.5, 0.8, 0.5, { seg: 12 });
    m.sphere(0.1, '#c9ecff', 0.5, 0.9, 0.5);
  },
  // ---------- antojos de Nayo ----------
  fettuccine(m) {
    m.cyl(0.3, 0.26, 0.04, '#ffffff', 0.5, 0.02, 0.5, { seg: 18 });
    m.cyl(0.25, 0.25, 0.012, '#ffd0dc', 0.5, 0.045, 0.5, { seg: 18 });
    m.sphere(0.2, '#fbe7b0', 0.5, 0.06, 0.5, { sy: 0.42, seg: 14, segY: 8 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, r = 0.05 + (i % 3) * 0.04;
      m.torus(0.05, 0.012, '#f6dc96', 0.5 + Math.cos(a) * r, 0.12 + (i % 2) * 0.015, 0.5 + Math.sin(a) * r, { rx: Math.PI / 2 + 0.3 * (i % 2), segT: 10, segR: 3 });
    }
    for (const [x, z] of [[0.46, 0.45], [0.56, 0.53], [0.5, 0.6], [0.4, 0.55]]) m.sphere(0.014, '#5fbf7f', x, 0.155, z, { seg: 5, segY: 4 });
    m.box(0.035, 0.012, 0.3, '#d9d4e8', 0.78, 0.05, 0.5, { ry: 0.2 });
  },
  helado(m) {
    m.cyl(0.13, 0.09, 0.16, '#ffb3c7', 0.5, 0.08, 0.5, { seg: 14 });
    m.torus(0.13, 0.014, '#ffffff', 0.5, 0.16, 0.5, { rx: Math.PI / 2, segT: 16, segR: 4 });
    m.sphere(0.15, '#f4f1ea', 0.5, 0.24, 0.5, { seg: 14, segY: 10 });
    m.sphere(0.12, '#f4f1ea', 0.5, 0.38, 0.5, { seg: 14, segY: 10 });
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4, yy = i < 10 ? 0.24 : 0.38, r = i < 10 ? 0.148 : 0.118, k = ((i * 0.37) % 1) - 0.5;
      m.sphere(0.018, '#2e2228', 0.5 + Math.cos(a) * r * Math.cos(k), yy + Math.sin(k) * r, 0.5 + Math.sin(a) * r * Math.cos(k), { seg: 5, segY: 4 });
    }
    m.cyl(0.055, 0.055, 0.025, '#2e2228', 0.56, 0.47, 0.5, { rz: 1.1, seg: 12 });
    m.cyl(0.04, 0.04, 0.027, '#f4f1ea', 0.56, 0.47, 0.5, { rz: 1.1, seg: 10 });
  },
  brownies(m) {
    m.box(0.56, 0.03, 0.4, '#ffffff', 0.5, 0.015, 0.5, { r: 0.012 });
    for (const [x, z, y, ry] of [[0.38, 0.45, 0.07, 0.1], [0.6, 0.55, 0.07, -0.2], [0.49, 0.5, 0.165, 0.5]]) {
      m.box(0.19, 0.09, 0.17, '#6b4430', x, y, z, { r: 0.02, ry });
      m.box(0.18, 0.02, 0.16, '#4a2c20', x, y + 0.05, z, { r: 0.008, ry });
    }
    m.sphere(0.03, '#e0314f', 0.5, 0.235, 0.5, { seg: 8, segY: 6 });
  },
  chocolates(m) {
    const sh = heartPath(new THREE.Shape(), 0.26);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 10 });
    m.add(g, '#e0566f', 0.5, 0.0, 0.52, { rx: -Math.PI / 2 });
    const in2 = new THREE.ExtrudeGeometry(heartPath(new THREE.Shape(), 0.22), { depth: 0.01, bevelEnabled: false, curveSegments: 10 });
    m.add(in2, '#ffd0dc', 0.5, 0.085, 0.52, { rx: -Math.PI / 2 });
    for (const [x, z, c] of [[0.42, 0.42, '#5a3424'], [0.58, 0.42, '#f3e2c7'], [0.5, 0.5, '#5a3424'], [0.42, 0.58, '#8a5a3c'], [0.58, 0.58, '#5a3424'], [0.5, 0.66, '#f3e2c7']]) {
      m.sphere(0.045, c, x, 0.115, z, { sy: 0.7, seg: 8, segY: 6 });
    }
    m.torus(0.035, 0.012, '#ffffff', 0.36, 0.1, 0.36, { rx: Math.PI / 2, segT: 10, segR: 4 });
  },
  rollitos(m) {
    m.cyl(0.26, 0.17, 0.12, '#ffe27a', 0.5, 0.06, 0.5, { seg: 16 });
    m.cyl(0.24, 0.24, 0.01, '#fff6d8', 0.5, 0.12, 0.5, { seg: 16 });
    m.sphere(0.1, '#ffffff', 0.5, 0.13, 0.5, { sy: 0.6, seg: 12, segY: 8 });
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52 + (i % 2) * 0.2, r = 0.15 + (i % 3) * 0.02;
      m.cyl(0.024, 0.024, 0.13, i % 4 ? '#d6342f' : '#b8202a', 0.5 + Math.cos(a) * r, 0.15 + (i % 2) * 0.02, 0.5 + Math.sin(a) * r, { rz: 1.2, ry: -a + 0.6, rx: 0.3 * ((i % 3) - 1), seg: 6 });
    }
  },
  cena(m) {
    m.cyl(0.47, 0.47, 0.05, '#ffffff', 0.5, 0.76, 0.5, { seg: 18 });
    m.cyl(0.48, 0.44, 0.16, '#ffffff', 0.5, 0.67, 0.5, { seg: 18, open: true });
    m.cyl(0.06, 0.08, 0.6, WOOD_D, 0.5, 0.3, 0.5);
    m.cyl(0.25, 0.28, 0.05, WOOD_D, 0.5, 0.03, 0.5);
    m.cyl(0.035, 0.04, 0.14, '#fff7ea', 0.5, 0.86, 0.5, { seg: 8 });
    m.sphere(0.025, '#ffcf5a', 0.5, 0.95, 0.5, { sy: 1.5, emissive: true });
    m.cyl(0.03, 0.04, 0.1, '#bfe4ff', 0.36, 0.84, 0.42, { seg: 8 });
    m.cyl(0.004, 0.004, 0.12, '#5fbf7f', 0.36, 0.93, 0.42, { seg: 4 });
    m.sphere(0.03, '#e0314f', 0.36, 0.99, 0.42, { seg: 8, segY: 6 });
    for (const z of [0.22, 0.78]) {
      m.cyl(0.11, 0.1, 0.015, '#ffd0dc', 0.5, 0.795, z, { seg: 14 });
      m.sphere(0.022, '#ffe27a', 0.42, 0.8, z, { seg: 6, segY: 4 });
    }
  },
  mural_manitos(m) {
    for (const x of [0.12, 0.88]) m.cyl(0.045, 0.05, 1.5, WOOD_D, x, 0.75, 0.5);
    m.cyl(0.47, 0.47, 0.06, '#ffd23f', 0.5, 1.05, 0.5, { rx: Math.PI / 2, seg: 28 });
    m.box(0.3, 0.12, 0.08, WOOD, 0.5, 0.42, 0.5, { r: 0.03 });
  },
  ramo_rosas(m) {
    m.cone(0.2, 0.45, '#f3e2c7', 0.5, 0.3, 0.5, { rx: Math.PI, seg: 10 });
    m.box(0.05, 0.09, 0.05, '#ff8fb1', 0.5, 0.17, 0.5, { r: 0.015 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, r = i ? 0.1 : 0;
      m.sphere(0.065, i % 3 ? '#e0314f' : '#c21f3c', 0.5 + Math.cos(a) * r, 0.56 + (i ? 0 : 0.04), 0.5 + Math.sin(a) * r, { seg: 8, segY: 6 });
      if (i) m.sphere(0.045, '#5fbf7f', 0.5 + Math.cos(a + 0.4) * 0.16, 0.5, 0.5 + Math.sin(a + 0.4) * 0.16, { sy: 0.5, seg: 6, segY: 4 });
    }
  },
  ramo_tulipanes(m) {
    m.cone(0.2, 0.45, '#ffffff', 0.5, 0.3, 0.5, { rx: Math.PI, seg: 10 });
    m.box(0.05, 0.09, 0.05, '#e0314f', 0.5, 0.17, 0.5, { r: 0.015 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05, r = i ? 0.1 : 0;
      const x = 0.5 + Math.cos(a) * r, z = 0.5 + Math.sin(a) * r, y = 0.6 + (i ? 0 : 0.06);
      m.cyl(0.008, 0.008, 0.2, '#5fbf7f', x, y - 0.1, z, { seg: 4 });
      m.sphere(0.055, i % 2 ? '#ff8fb8' : '#ffb3cf', x, y, z, { sy: 1.4, seg: 8, segY: 6 });
    }
    for (let i = 0; i < 4; i++) m.box(0.03, 0.2, 0.01, '#7fd49a', 0.5 + Math.cos(i * 1.6) * 0.14, 0.5, 0.5 + Math.sin(i * 1.6) * 0.14, { ry: i * 1.6, rz: 0.3 });
  },
  frasco(m) {
    m.cyl(0.17, 0.17, 0.34, '#e6f6ff', 0.5, 0.17, 0.5, { seg: 16 });
    m.cyl(0.13, 0.13, 0.04, '#d3ecff', 0.5, 0.36, 0.5, { seg: 16 });
    const cols = ['#ff9ec4', '#ffe27a', '#a9d8ff', '#cdb8f5', '#a8ecd0', '#ffffff'];
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      m.box(0.06, 0.12, 0.012, cols[i % cols.length], 0.5 + Math.cos(a) * 0.06, 0.42, 0.5 + Math.sin(a) * 0.06, { ry: a, rz: (i % 3 - 1) * 0.25 });
    }
    const hp = new THREE.ShapeGeometry(heartPath(new THREE.Shape(), 0.07), 6);
    m.add(hp, '#ff6f91', 0.5, 0.18, 0.672);
  },
  // réplica del corazón de madera: marco hueco con su tablita
  replica_corazon(m) {
    const K = 0.4;
    m.box(0.5, 0.08, 0.3, '#a8744a', 0.5, 0.04, 0.5, { r: 0.03 });
    const s = heartPath(new THREE.Shape(), K);
    s.holes.push(heartPath(new THREE.Path(), K * 0.78));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, 0, -0.035);
    const oy = 0.08 + 0.95 * K;
    m.add(g, '#c98d5b', 0.5, oy, 0.5);
    m.box(0.56, 0.05, 0.12, '#b37a4c', 0.5, oy - 0.22 * K, 0.5, { r: 0.015 });
    m.sphere(0.035, '#e0566f', 0.5, oy + 0.6 * K, 0.545, { seg: 8, segY: 6 });
  },
};

// Corazón dibujado a mano (curvas bezier), centrado en el origen.
export function heartPath(s, size = 1) {
  const k = size;
  s.moveTo(0, -0.95 * k);
  s.bezierCurveTo(-0.15 * k, -0.78 * k, -0.95 * k, -0.35 * k, -0.95 * k, 0.18 * k);
  s.bezierCurveTo(-0.95 * k, 0.62 * k, -0.55 * k, 0.86 * k, -0.28 * k, 0.86 * k);
  s.bezierCurveTo(-0.1 * k, 0.86 * k, 0.0 * k, 0.72 * k, 0, 0.58 * k);
  s.bezierCurveTo(0.0 * k, 0.72 * k, 0.1 * k, 0.86 * k, 0.28 * k, 0.86 * k);
  s.bezierCurveTo(0.55 * k, 0.86 * k, 0.95 * k, 0.62 * k, 0.95 * k, 0.18 * k);
  s.bezierCurveTo(0.95 * k, -0.35 * k, 0.15 * k, -0.78 * k, 0, -0.95 * k);
  return s;
}

const furnitureGeoCache = new Map();
export function furnitureGeometry(key) {
  if (furnitureGeoCache.has(key)) return furnitureGeoCache.get(key);
  const fn = FURNITURE[key];
  if (!fn) return null;
  const m = new MB();
  fn(m);
  // centrar en el origen de la celda (para rotar alrededor del centro)
  const g = m.geometry();
  g.translate(-0.5, 0, -0.5);
  g.userData.shared = true; // la usan muchos objetos: nunca se libera
  furnitureGeoCache.set(key, g);
  return g;
}

// ---------- Estaciones de la isla ----------
export const STATION_MODELS = {
  lucero(m) {
    m.cyl(0.9, 1.1, 0.5, '#e2ddef', 0, 0.25, 0, { seg: 12 });
    m.cyl(0.6, 0.75, 0.6, '#f2eefa', 0, 0.8, 0, { seg: 12 });
    m.torus(0.55, 0.06, '#ffd66b', 0, 1.15, 0, { rx: Math.PI / 2, segT: 16 });
  },
  campana(m) {
    m.box(0.15, 2.4, 0.15, WOOD_D, -0.7, 1.2, 0);
    m.box(0.15, 2.4, 0.15, WOOD_D, 0.7, 1.2, 0);
    m.box(1.7, 0.18, 0.25, WOOD, 0, 2.4, 0, { r: 0.05 });
    m.cone(1.2, 0.5, PINK, 0, 2.7, 0, { seg: 4, ry: Math.PI / 4 });
    m.cyl(0.18, 0.45, 0.7, '#ffd66b', 0, 1.85, 0, { seg: 14, open: false });
    m.sphere(0.1, '#c48a00', 0, 1.45, 0);
  },
  buzon(m) {
    m.cyl(0.07, 0.07, 1.0, WOOD_D, 0, 0.5, 0);
    m.box(0.5, 0.42, 0.7, '#ff9fbf', 0, 1.15, 0, { r: 0.12 });
    m.box(0.3, 0.05, 0.02, '#fff', 0, 1.2, 0.36);
    m.box(0.04, 0.35, 0.04, '#ff6f8f', 0.28, 1.35, -0.1);
    m.box(0.18, 0.12, 0.03, '#ff6f8f', 0.36, 1.48, -0.1);
  },
  asado(m) {
    m.box(2.6, 0.9, 1.4, '#ffc8b0', 0, 0.45, 0, { r: 0.08 });
    m.box(2.4, 0.08, 1.2, '#6d6880', 0, 0.94, 0);
    for (let i = 0; i < 9; i++) m.box(0.05, 0.04, 1.15, '#3e3a4a', -1.1 + i * 0.275, 0.99, 0);
    for (const x of [-1.25, 1.25]) m.cyl(0.06, 0.06, 1.6, WOOD_D, x, 1.7, -0.6);
    m.box(2.9, 0.12, 1.0, PINK, 0, 2.5, -0.3, { rx: 0.35 });
    m.box(2.9, 0.12, 0.3, '#fff', 0, 2.55, -0.05, { rx: 0.35 });
    m.cyl(0.18, 0.18, 0.5, '#8d86a8', 0.8, 2.2, -0.55);
    m.box(0.8, 0.5, 0.06, CREAM, -0.4, 1.9, -0.62, { r: 0.04 });
  },
  padel(m) {
    m.box(3.2, 0.1, 5.0, '#7fd3b0', 0, 0.05, 0);
    m.box(3.2, 0.11, 0.05, '#fff', 0, 0.06, 0);
    m.box(0.05, 0.11, 5.0, '#fff', 0, 0.06, 0);
    m.box(3.2, 0.5, 0.04, '#fff', 0, 0.35, 0);
    for (const x of [-1.6, 1.6]) m.cyl(0.04, 0.04, 0.6, '#8d86a8', x, 0.3, 0);
    m.box(3.2, 1.1, 0.06, '#d8f0ff', 0, 0.6, -2.5);
    m.box(3.2, 1.1, 0.06, '#d8f0ff', 0, 0.6, 2.5);
    m.box(0.3, 0.06, 0.18, '#ffb3c7', -0.8, 0.5, 1.2, { r: 0.03, ry: 0.4 });
    m.sphere(0.09, '#f4ff7a', 0.4, 0.3, -0.8);
  },
  portal(m) {
    m.torus(1.6, 0.28, LAV, 0, 1.9, 0, { segR: 8, segT: 28 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      m.sphere(0.16, i % 2 ? '#fff3a8' : PINK, Math.cos(a) * 1.6, 1.9 + Math.sin(a) * 1.6, 0.28);
    }
    m.box(2.2, 0.3, 0.8, '#e2ddef', 0, 0.15, 0, { r: 0.1 });
  },
  escondidas(m) {
    m.box(0.12, 1.6, 0.12, WOOD_D, -0.6, 0.8, 0);
    m.box(0.12, 1.6, 0.12, WOOD_D, 0.6, 0.8, 0);
    m.box(1.6, 1.0, 0.12, '#fff7ea', 0, 1.6, 0, { r: 0.08 });
    m.sphere(0.24, '#fff', -0.3, 1.65, 0.08, { sz: 0.3 });
    m.sphere(0.12, '#5a4668', -0.3, 1.65, 0.12, { sz: 0.3 });
    m.sphere(0.24, '#fff', 0.3, 1.65, 0.08, { sz: 0.3 });
    m.sphere(0.12, '#5a4668', 0.3, 1.65, 0.12, { sz: 0.3 });
    m.box(1.0, 0.08, 0.05, LAV, 0, 1.3, 0.08);
  },
  karts(m) {
    // un carrito en su podio, con banderita de cuadros
    m.cyl(1.2, 1.3, 0.3, '#ffffff', 0, 0.15, 0, { seg: 20 });
    m.cyl(1.22, 1.22, 0.06, '#ff9ec4', 0, 0.32, 0, { seg: 20 });
    m.box(1.0, 0.28, 1.5, '#ff8fb8', 0, 0.62, 0, { r: 0.12 });
    m.box(0.8, 0.18, 0.5, '#ffc2d8', 0, 0.74, 0.55, { r: 0.08 });
    m.box(0.85, 0.36, 0.12, '#e0567f', 0, 0.9, -0.5, { r: 0.05 });
    for (const [x, z] of [[-0.55, 0.5], [0.55, 0.5], [-0.56, -0.5], [0.56, -0.5]]) {
      m.cyl(0.22, 0.22, 0.2, '#5a4668', x, 0.52, z, { rz: Math.PI / 2, seg: 12 });
      m.cyl(0.1, 0.1, 0.22, '#ffffff', x, 0.52, z, { rz: Math.PI / 2, seg: 8 });
    }
    m.box(1.0, 0.06, 0.26, '#ffffff', 0, 1.2, -0.72, { r: 0.03 });
    m.sphere(0.07, '#ffe27a', 0, 1.27, -0.72);
    m.cyl(0.035, 0.035, 2.4, '#ffffff', 0.95, 1.5, -0.4);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) m.box(0.2, 0.2, 0.03, (i + j) % 2 ? '#5a4668' : '#ffffff', 1.07 + i * 0.2, 2.45 - j * 0.2, -0.4);
  },
  carrera(m) {
    m.cyl(0.08, 0.08, 2.6, '#fff', -1.0, 1.3, 0);
    m.cyl(0.08, 0.08, 2.6, '#fff', 1.0, 1.3, 0);
    m.box(2.3, 0.5, 0.1, SKY, 0, 2.5, 0, { r: 0.08 });
    for (let i = 0; i < 6; i++) m.box(0.3, 0.3, 0.11, i % 2 ? '#fff' : '#5a4668', -0.75 + i * 0.3, 2.5, 0.01);
    m.sphere(0.5, '#fff', -1.0, 0.3, 0, { sy: 0.6 });
    m.sphere(0.5, '#fff', 1.0, 0.3, 0, { sy: 0.6 });
  },
};

export function stationMesh(key) {
  const fn = STATION_MODELS[key];
  if (!fn) return null;
  const m = new MB();
  fn(m);
  return m.mesh();
}

// Sprite de texto (nombres sobre la cabeza, letreros...)
export function textSprite(text, { size = 40, color = '#5a4668', bg = 'rgba(255,255,255,0.85)', scale = 0.012, pad = 14 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `800 ${size}px ui-rounded, 'Nunito', 'Arial Rounded MT Bold', system-ui, sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + pad * 2;
  const hgt = size + pad * 1.4;
  c.width = w;
  c.height = hgt;
  g.font = font;
  if (bg) {
    g.fillStyle = bg;
    const r = hgt / 2;
    g.beginPath();
    g.moveTo(r, 0);
    g.arcTo(w, 0, w, hgt, r);
    g.arcTo(w, hgt, 0, hgt, r);
    g.arcTo(0, hgt, 0, 0, r);
    g.arcTo(0, 0, w, 0, r);
    g.fill();
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, hgt / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(w * scale, hgt * scale, 1);
  sp.renderOrder = 10;
  return sp;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.userData?.shared) continue;
        if (matCacheHas(m) || m === vcMat) continue;
        if (m.map && !m.userData?.sharedMap) m.map.dispose();
        m.dispose();
      }
    }
  });
}
function matCacheHas(m) {
  for (const v of matCache.values()) if (v === m) return true;
  return false;
}
