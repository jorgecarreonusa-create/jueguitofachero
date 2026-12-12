// Pistas de la carrera de carritos: un circuito cerrado sobre las nubes,
// generado con una semilla (los dos teléfonos ven exactamente la misma pista).
// Solo matemáticas (sin Three.js) para poder probarlo en Node.
import { mulberry32 } from './rng.js';

export const TRACK_W = 11; // ancho de la pista
export const LAPS = 3;
export const SPACING = 1; // distancia entre muestras de la pista

export const TRACK_THEMES = [
  { key: 'algodon', name: 'Nubes de algodón', road: ['#f1e9ff', '#e9dfff'], edge: ['#ff9ec4', '#ffffff'], sky: ['#9fd0ff', '#ffe3ee'], fog: '#f3e6ff' },
  { key: 'atardecer', name: 'Atardecer rosa', road: ['#fff1e8', '#ffe7dc'], edge: ['#ff8fa3', '#ffe27a'], sky: ['#ffb3c7', '#ffe9b8'], fog: '#ffe6df' },
  { key: 'arcoiris', name: 'Camino arcoíris', road: ['#eef7ff', '#e3f0ff'], edge: ['#a9d8ff', '#cdb8f5'], sky: ['#b8a9ff', '#d9f7ff'], fog: '#e7e8ff' },
  { key: 'menta', name: 'Brisa de menta', road: ['#effcf5', '#e2f7ec'], edge: ['#7fd4a6', '#fff4b8'], sky: ['#a8ecd0', '#fff7e0'], fog: '#e8f8ef' },
];

// Catmull-Rom uniforme en un lazo cerrado.
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function build(seed) {
  const r = mulberry32(seed >>> 0);
  const N = 9 + Math.floor(r() * 3);
  const R = 64;
  const phase = r() * Math.PI * 2;
  const sx = 1.05 + r() * 0.25, sz = 0.8 + r() * 0.15;
  const C = [];
  for (let i = 0; i < N; i++) {
    const a = phase + (i / N) * Math.PI * 2;
    const rr = R * (0.7 + r() * 0.45);
    C.push({ x: Math.cos(a) * rr * sx, z: Math.sin(a) * rr * sz, y: (0.5 + 0.5 * Math.sin(i * ((Math.PI * 4) / N) + phase)) * (2 + r() * 5) });
  }
  // muestreo fino
  const fine = [];
  const K = 80;
  for (let i = 0; i < N; i++) {
    const a = C[(i - 1 + N) % N], b = C[i], c = C[(i + 1) % N], d = C[(i + 2) % N];
    for (let k = 0; k < K; k++) {
      const t = k / K;
      fine.push({ x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), z: cr(a.z, b.z, c.z, d.z, t) });
    }
  }
  // largo acumulado
  const F = fine.length;
  const cum = new Float64Array(F + 1);
  for (let i = 0; i < F; i++) {
    const p = fine[i], q = fine[(i + 1) % F];
    cum[i + 1] = cum[i] + Math.hypot(q.x - p.x, q.z - p.z);
  }
  const len = cum[F];
  const M = Math.round(len / SPACING);
  const ds = len / M;
  const px = new Float32Array(M), py = new Float32Array(M), pz = new Float32Array(M);
  let j = 0;
  for (let i = 0; i < M; i++) {
    const s = i * ds;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    const p = fine[j], q = fine[(j + 1) % F];
    px[i] = p.x + (q.x - p.x) * f;
    py[i] = p.y + (q.y - p.y) * f;
    pz[i] = p.z + (q.z - p.z) * f;
  }
  // tangente (horizontal) y normal hacia la derecha
  const tx = new Float32Array(M), tz = new Float32Array(M), nx = new Float32Array(M), nz = new Float32Array(M), curv = new Float32Array(M);
  for (let i = 0; i < M; i++) {
    const a = (i - 1 + M) % M, b = (i + 1) % M;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    tx[i] = dx;
    tz[i] = dz;
    nx[i] = -dz; // derecha mirando hacia adelante (y hacia arriba)
    nz[i] = dx;
  }
  for (let i = 0; i < M; i++) {
    const a = (i - 3 + M) % M, b = (i + 3) % M;
    let d = Math.atan2(tx[b], tz[b]) - Math.atan2(tx[a], tz[a]);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curv[i] = Math.abs(d) / (6 * ds); // 1/radio
  }
  return { seed, N, M, ds, len, px, py, pz, tx, tz, nx, nz, curv };
}

// ¿La pista es buena? Que no se cruce consigo misma ni tenga curvas imposibles.
export function trackProblems(T) {
  const probs = [];
  let maxC = 0;
  for (let i = 0; i < T.M; i++) maxC = Math.max(maxC, T.curv[i]);
  if (maxC > 1 / (TRACK_W * 0.75)) probs.push(`curva muy cerrada (radio ${(1 / maxC).toFixed(1)})`);
  const gap = TRACK_W + 6;
  for (let i = 0; i < T.M; i += 2) {
    for (let k = i + 40; k < T.M; k += 2) {
      if (T.M - k + i < 40) continue;
      const d = Math.hypot(T.px[i] - T.px[k], T.pz[i] - T.pz[k]);
      if (d < gap) {
        probs.push(`se cruza (${i}/${k}: ${d.toFixed(1)})`);
        return probs;
      }
    }
  }
  return probs;
}

export function generateTrack(seed) {
  let T = null;
  for (let k = 0; k < 40; k++) {
    T = build((seed + k * 7919) >>> 0);
    if (!trackProblems(T).length) break;
  }
  const r = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  T.theme = TRACK_THEMES[Math.floor(r() * TRACK_THEMES.length)];
  // cajitas sorpresa: filas de 4 a lo ancho
  T.boxes = [];
  for (const f of [0.2, 0.47, 0.74]) {
    const s = Math.floor(T.M * f);
    for (const off of [-3.6, -1.2, 1.2, 3.6]) T.boxes.push({ s, off });
  }
  // flechas de turbo en las partes más rectas
  T.pads = [];
  for (const [a, b] of [[0.08, 0.17], [0.32, 0.42], [0.58, 0.68], [0.82, 0.92]]) {
    let best = -1, bc = 1e9;
    for (let i = Math.floor(T.M * a); i < Math.floor(T.M * b); i++) {
      let c = 0;
      for (let k = -6; k <= 6; k++) c += T.curv[(i + k + T.M) % T.M];
      if (c < bc) {
        bc = c;
        best = i;
      }
    }
    T.pads.push({ s: best, off: (r() < 0.5 ? -1 : 1) * (1 + r() * 2.2) });
  }
  return T;
}

// Muestra más cercana a (x, z), buscando cerca de "hint" (o en toda la pista).
export function nearestSample(T, x, z, hint = -1, span = 30) {
  let best = 0, bd = Infinity;
  if (hint < 0) {
    for (let i = 0; i < T.M; i++) {
      const d = (T.px[i] - x) ** 2 + (T.pz[i] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  } else {
    for (let k = -span; k <= span; k++) {
      const i = (hint + k + T.M) % T.M;
      const d = (T.px[i] - x) ** 2 + (T.pz[i] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  }
  const lat = (x - T.px[best]) * T.nx[best] + (z - T.pz[best]) * T.nz[best];
  return { i: best, lat };
}
