// Islas de expedición: cada portal abre una isla nueva generada con una
// semilla (los dos teléfonos ven exactamente la misma). Tienen cofres,
// cristales y otros bloques raros, una ruinita escondida y un camino de
// parkour sobre nubes que sube hasta un cofre dorado.
import { ID } from './blocks.js';
import { mulberry32, fbm2, hash3 } from './rng.js';

export const EXP_X = 56;
export const EXP_Y = 44;
export const EXP_Z = 56;
const CX = 28, CZ = 28;

export const BIOMES = [
  {
    key: 'algodon', name: 'Pradera de algodón', top: ID.pasto, fill: ID.tierra, deep: ID.piedra, trunk: ID.tronco,
    leaves: [ID.hojas_rosas, ID.hojas_rosas, ID.hojas], flowers: [ID.flor_rosa, ID.flor_amarilla, ID.florecita, ID.pasto_alto, ID.pasto_alto],
    loot: [ID.algodon_rosa, ID.algodon_celeste, ID.algodon_amarillo, ID.algodon_lavanda], ruin: ID.ladrillo_rosa, stone: ID.nube,
    sky: { top: '#ffcfe6', bottom: '#cfe9ff' },
  },
  {
    key: 'lavanda', name: 'Bosque lavanda', top: ID.pasto, fill: ID.tierra, deep: ID.piedra_musgo, trunk: ID.tronco,
    leaves: [ID.hojas_lavanda, ID.hojas_lavanda, ID.hojas_rosas], flowers: [ID.flor_celeste, ID.hongo, ID.florecita, ID.pasto_alto],
    loot: [ID.ladrillo_lavanda, ID.hojas_lavanda, ID.algodon_lavanda, ID.hongo], ruin: ID.ladrillo_lavanda, stone: ID.algodon_lavanda,
    sky: { top: '#d8c8ff', bottom: '#ffe0f0' },
  },
  {
    key: 'nieve', name: 'Cumbre de nieve dulce', top: ID.nieve, fill: ID.nieve, deep: ID.piedra_lisa, trunk: ID.tronco,
    leaves: [ID.hojas, ID.hojas_lavanda], flowers: [ID.florecita, ID.flor_celeste],
    loot: [ID.nieve, ID.vidrio, ID.piedra_lisa, ID.lampara_estrella], ruin: ID.ladrillo_celeste, stone: ID.nube,
    sky: { top: '#bfe0ff', bottom: '#f4fbff' },
  },
  {
    key: 'dulce', name: 'Isla de caramelo', top: ID.algodon_rosa, fill: ID.caramelo, deep: ID.piedra_lisa, trunk: ID.tronco,
    leaves: [ID.algodon_amarillo, ID.hojas_rosas, ID.algodon_celeste], flowers: [ID.hongo, ID.flor_rosa, ID.flor_amarilla],
    loot: [ID.caramelo, ID.miel, ID.algodon_amarillo, ID.vidrio_rosa], ruin: ID.ladrillo_crema, stone: ID.algodon_celeste,
    sky: { top: '#ffd6ea', bottom: '#fff3c8' },
  },
  {
    key: 'playa', name: 'Playita flotante', top: ID.arena, fill: ID.arena, deep: ID.piedra, trunk: ID.tronco,
    leaves: [ID.hojas, ID.hojas], flowers: [ID.pasto_alto, ID.flor_amarilla, ID.florecita],
    loot: [ID.arena, ID.vidrio, ID.ladrillo_celeste, ID.tejas], ruin: ID.ladrillo_celeste, stone: ID.nube,
    sky: { top: '#a9dcff', bottom: '#fff1d6' },
  },
];

export function generateExpedition(seed) {
  seed = seed >>> 0;
  const X = EXP_X, Y = EXP_Y, Z = EXP_Z;
  const blocks = new Uint8Array(X * Y * Z);
  const meta = new Uint8Array(X * Y * Z);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const biome = BIOMES[Math.floor(rng() * BIOMES.length)];
  const I = (x, y, z) => (y * Z + z) * X + x;
  const inB = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z;
  const get = (x, y, z) => (inB(x, y, z) ? blocks[I(x, y, z)] : 0);
  const set = (x, y, z, id) => {
    if (inB(x, y, z)) blocks[I(x, y, z)] = id;
  };
  const top = new Int16Array(X * Z).fill(-1);
  const s = seed % 10000;

  // ---------- isla principal ----------
  const R0 = 12.5 + rng() * 2.5;
  const radiusAt = (a) => R0 * (0.8 + 0.34 * fbm2(Math.cos(a) * 1.6 + s, Math.sin(a) * 1.6 + s, seed, 2));
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const dx = x + 0.5 - CX, dz = z + 0.5 - CZ;
      const d = Math.hypot(dx, dz);
      const r = radiusAt(Math.atan2(dz, dx));
      if (d > r) continue;
      const t = d / r;
      const hill = fbm2(x * 0.09, z * 0.09, seed + 7, 3);
      const T = Math.min(26, 16 + Math.floor(hill * 7 * (1 - t * 0.55) + (1 - t) * 2.5));
      const B = Math.max(2, 16 - Math.floor(Math.pow(1 - t, 0.75) * 11 + fbm2(x * 0.2, z * 0.2, seed + 3, 2) * 3));
      for (let y = B; y <= T; y++) {
        let id = y === T ? biome.top : y >= T - 2 ? biome.fill : biome.deep;
        // vetas de cristal estelar escondidas adentro
        if (y < T - 2 && hash3(x, y, z, seed) < 0.025) id = ID.cristal_estelar;
        set(x, y, z, id);
      }
      top[z * X + x] = T;
    }
  }
  const topAt = (x, z) => (x >= 0 && z >= 0 && x < X && z < Z ? top[z * X + x] : -1);
  const distC = (x, z) => Math.hypot(x + 0.5 - CX, z + 0.5 - CZ);

  // lugares reservados (para que no les crezcan árboles encima)
  const reserved = [];
  const reserve = (x, z, r) => reserved.push({ x, z, r });
  const isFree = (x, z, r = 0) => reserved.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r);

  // punto de llegada y portal de regreso: lo más plano cerca del centro
  let spawn = null;
  for (let k = 0; k < 60 && !spawn; k++) {
    const a = rng() * Math.PI * 2, rr = rng() * 4;
    const x = Math.floor(CX + Math.cos(a) * rr), z = Math.floor(CZ + Math.sin(a) * rr);
    const T = topAt(x, z);
    if (T < 0) continue;
    let flat = true;
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]]) if (Math.abs(topAt(x + ox, z + oz) - T) > 1) flat = false;
    if (flat || k > 50) spawn = { x: x + 0.5, y: T + 1, z: z + 0.5 };
  }
  if (!spawn) spawn = { x: CX + 0.5, y: topAt(CX, CZ) + 1, z: CZ + 0.5 };
  // aplana un poquito alrededor del portal
  const px = Math.floor(spawn.x) - 3, pz = Math.floor(spawn.z);
  const pT = spawn.y - 1;
  for (let oz = -2; oz <= 2; oz++) {
    for (let ox = -2; ox <= 2; ox++) {
      const x = px + ox, z = pz + oz;
      if (topAt(x, z) < 0) continue;
      for (let y = pT + 1; y < Y; y++) set(x, y, z, 0);
      for (let y = topAt(x, z); y <= pT; y++) set(x, y, z, y === pT ? biome.top : biome.fill);
      top[z * X + x] = pT;
    }
  }
  const portal = { x: px + 0.5, y: pT + 1, z: pz + 0.5 };
  reserve(spawn.x, spawn.z, 3);
  reserve(portal.x, portal.z, 3);

  // ---------- islitas del parkour (suben en espiral) ----------
  const a0 = rng() * Math.PI * 2;
  const dir = rng() < 0.5 ? 1 : -1;
  const nIslets = 4;
  const islets = [];
  let prevTop = 0;
  for (let k = 0; k < nIslets; k++) {
    const a = a0 + dir * k * 0.95;
    const D = 21.5 - (k % 2) * 1.2;
    const ix = CX + Math.cos(a) * D, iz = CZ + Math.sin(a) * D;
    const r = k === nIslets - 1 ? 3.4 : 2.6 + rng() * 0.6;
    const edgeTop = k === 0 ? (() => {
      // altura de la orilla de la isla principal más cercana
      const ex = Math.floor(CX + Math.cos(a) * (radiusAt(a) - 2)), ez = Math.floor(CZ + Math.sin(a) * (radiusAt(a) - 2));
      return Math.max(16, topAt(ex, ez));
    })() : prevTop;
    const T = Math.min(Y - 8, edgeTop + 3);
    prevTop = T;
    for (let z = Math.floor(iz - r - 1); z <= Math.ceil(iz + r + 1); z++) {
      for (let x = Math.floor(ix - r - 1); x <= Math.ceil(ix + r + 1); x++) {
        const d = Math.hypot(x + 0.5 - ix, z + 0.5 - iz);
        if (d > r) continue;
        const t = d / r;
        const B = T - 2 - Math.floor((1 - t) * 3);
        for (let y = B; y <= T; y++) set(x, y, z, y === T ? biome.top : biome.fill);
        if (inB(x, 0, z)) top[z * X + x] = T;
      }
    }
    islets.push({ x: ix, z: iz, top: T, r });
    reserve(ix, iz, r + 1);
  }

  // escalones de nube entre las islas (más separados conforme suben)
  const stones = [];
  const stoneCells = [];
  // Pone escalones uno por uno, siempre a una distancia que se puede saltar
  // (subiendo como mucho un bloque por salto).
  const pathFrom = (A, B, gap, wide) => {
    let cur = { x: Math.floor(A.x), z: Math.floor(A.z), y: A.y };
    const tx = B.x, tz = B.z;
    for (let guard = 0; guard < 40; guard++) {
      const dx = tx - (cur.x + 0.5), dz = tz - (cur.z + 0.5);
      const dist = Math.hypot(dx, dz);
      const stepsLeft = Math.max(1, Math.ceil(dist / gap));
      const needUp = B.y - cur.y;
      if (dist <= gap + 0.2 && needUp <= 1) break;
      const ux = dx / dist, uz = dz / dist;
      let best = null, bestScore = Infinity;
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = Math.round(cur.x + ux * gap) + ox, cz = Math.round(cur.z + uz * gap) + oz;
          const d = Math.hypot(cx - cur.x, cz - cur.z);
          if (d > gap + 0.15 || d < 1.9) continue;
          const score = Math.hypot(tx - (cx + 0.5), tz - (cz + 0.5));
          if (score < bestScore) {
            bestScore = score;
            best = { x: cx, z: cz };
          }
        }
      }
      if (!best) break;
      let y = cur.y;
      if (needUp > 0 && (needUp >= stepsLeft || rng() < 0.6)) y++;
      else if (needUp < -1) y--;
      cur = { x: best.x, z: best.z, y };
      const cells = wide ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]];
      for (const [ox, oz] of cells) {
        set(cur.x + ox, y, cur.z + oz, biome.stone);
        stoneCells.push([cur.x + ox, y, cur.z + oz]);
        for (let yy = y + 1; yy <= y + 3; yy++) set(cur.x + ox, yy, cur.z + oz, 0);
      }
      stones.push({ x: cur.x, y, z: cur.z });
    }
  };
  {
    const a = a0;
    // la orilla real: se busca hacia adentro hasta encontrar suelo de la isla
    // (la forma es irregular y el borde teórico a veces cae en el aire)
    let sx = CX, sz = CZ, sy = -1;
    for (let rr = radiusAt(a) - 2; rr > 1; rr -= 0.5) {
      sx = CX + Math.cos(a - dir * 0.5) * rr;
      sz = CZ + Math.sin(a - dir * 0.5) * rr;
      sy = topAt(Math.floor(sx), Math.floor(sz));
      if (sy > 4) break;
    }
    const st = { x: sx, z: sz, y: Math.max(1, sy) };
    const i0 = islets[0];
    const toward = Math.atan2(st.z - i0.z, st.x - i0.x);
    const end0 = (() => {
      for (let d = i0.r; d > 0; d -= 0.25) {
        const x = i0.x + Math.cos(toward) * d, z = i0.z + Math.sin(toward) * d;
        if (topAt(Math.floor(x), Math.floor(z)) === i0.top) return { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y: i0.top };
      }
      return { x: i0.x, z: i0.z, y: i0.top };
    })();
    pathFrom(st, end0, 2.6, true);
    reserve(sx, sz, 2);
  }
  // último bloque de tierra de una islita en una dirección (el círculo
  // teórico no siempre coincide con las celdas que de verdad tienen suelo)
  const shore = (I, ang) => {
    for (let d = I.r; d > 0; d -= 0.25) {
      const x = I.x + Math.cos(ang) * d, z = I.z + Math.sin(ang) * d;
      if (topAt(Math.floor(x), Math.floor(z)) === I.top) return { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y: I.top };
    }
    return { x: I.x, z: I.z, y: I.top };
  };
  for (let k = 1; k < nIslets; k++) {
    const A = islets[k - 1], B = islets[k];
    const ang = Math.atan2(B.z - A.z, B.x - A.x);
    pathFrom(
      shore(A, ang),
      shore(B, ang + Math.PI),
      2.7 + k * 0.15,
      k === 1
    );
  }

  // ---------- ruinita escondida con un cofre adentro ----------
  const chests = [];
  let ruin = null;
  for (let k = 0; k < 40 && !ruin; k++) {
    const a = rng() * Math.PI * 2, rr = 5 + rng() * (R0 - 9);
    const x = Math.floor(CX + Math.cos(a) * rr), z = Math.floor(CZ + Math.sin(a) * rr);
    if (!isFree(x, z, 4)) continue;
    let T = -1, ok = true;
    for (let oz = -2; oz <= 2 && ok; oz++) {
      for (let ox = -2; ox <= 2; ox++) {
        const t = topAt(x + ox, z + oz);
        if (t < 0) ok = false;
        T = Math.max(T, t);
      }
    }
    if (!ok) continue;
    // piso, paredes con puerta y techito
    for (let oz = -2; oz <= 2; oz++) {
      for (let ox = -2; ox <= 2; ox++) {
        const xx = x + ox, zz = z + oz;
        for (let y = topAt(xx, zz); y <= T; y++) set(xx, y, zz, y === T ? biome.ruin : biome.fill);
        for (let y = T + 1; y <= T + 4; y++) set(xx, y, zz, 0);
        const edge = Math.abs(ox) === 2 || Math.abs(oz) === 2;
        const door = oz === 2 && ox === 0;
        if (edge && !door) for (let y = T + 1; y <= T + 2; y++) set(xx, y, zz, (ox + oz + y) % 3 ? biome.ruin : ID.piedra_musgo);
        // muros un poco caídos, sin techo (para que la cámara quepa)
        if (edge && !door && hash3(xx, T + 3, zz, seed) < 0.45) set(xx, T + 3, zz, biome.ruin);
        top[zz * X + xx] = T;
      }
    }
    set(x - 2, T + 3, z - 2, ID.lampara);
    set(x + 2, T + 3, z - 2, ID.lampara);
    set(x - 1, T + 1, z + 1, ID.hongo);
    ruin = { x: x + 0.5, z: z + 0.5, y: T + 1 };
    chests.push({ x: x + 0.5, y: T + 1, z: z - 0.5, kind: 'ruina', yaw: 0 });
    reserve(x, z, 4);
  }

  // ---------- cofres por la isla ----------
  for (let k = 0, made = 0; k < 120 && made < 3; k++) {
    const a = rng() * Math.PI * 2, rr = 3 + rng() * (R0 - 5);
    const x = Math.floor(CX + Math.cos(a) * rr), z = Math.floor(CZ + Math.sin(a) * rr);
    const T = topAt(x, z);
    if (T < 0 || !isFree(x, z, 2) || get(x, T + 1, z)) continue;
    chests.push({ x: x + 0.5, y: T + 1, z: z + 0.5, kind: 'normal', yaw: rng() * Math.PI * 2 });
    reserve(x, z, 2.5);
    made++;
  }
  // cofre dorado en la cumbre
  const last = islets[islets.length - 1];
  chests.push({ x: Math.floor(last.x) + 0.5, y: last.top + 1, z: Math.floor(last.z) + 0.5, kind: 'oro', yaw: Math.atan2(CX - last.x, CZ - last.z) });

  // ---------- árboles ----------
  const tree = (x, z) => {
    const T = topAt(x, z);
    if (T < 0) return;
    const hgt = 3 + Math.floor(rng() * 3);
    const leaf = biome.leaves[Math.floor(rng() * biome.leaves.length)];
    for (let y = T + 1; y <= T + hgt; y++) set(x, y, z, biome.trunk);
    const cy = T + hgt + 1;
    const rad = 2 + (rng() < 0.3 ? 1 : 0);
    for (let oy = -1; oy <= rad; oy++) {
      for (let oz = -rad; oz <= rad; oz++) {
        for (let ox = -rad; ox <= rad; ox++) {
          const d = Math.hypot(ox, oy * 1.2, oz);
          if (d > rad + 0.3 || (d > rad - 0.4 && hash3(x + ox, cy + oy, z + oz, seed) < 0.35)) continue;
          if (!get(x + ox, cy + oy, z + oz)) set(x + ox, cy + oy, z + oz, leaf);
        }
      }
    }
  };
  const nTrees = 9 + Math.floor(rng() * 6);
  for (let k = 0, made = 0; k < 200 && made < nTrees; k++) {
    const a = rng() * Math.PI * 2, rr = 2 + rng() * (R0 - 3);
    const x = Math.floor(CX + Math.cos(a) * rr), z = Math.floor(CZ + Math.sin(a) * rr);
    if (topAt(x, z) < 0 || !isFree(x, z, 2)) continue;
    if (distC(x, z) > radiusAt(Math.atan2(z - CZ, x - CX)) - 2.5) continue;
    tree(x, z);
    reserve(x, z, 3);
    made++;
  }

  // ---------- cristales a la vista y flores ----------
  let crystals = 0;
  const crystalSpot = (x, z) => {
    const T = topAt(x, z);
    if (T < 0 || get(x, T + 1, z)) return;
    set(x, T + 1, z, ID.cristal_estelar);
    crystals++;
    if (rng() < 0.6 && !get(x + 1, T + 1, z)) {
      set(x + 1, T + 1, z, ID.cristal_estelar);
      crystals++;
    }
  };
  for (let k = 0, made = 0; k < 80 && made < 4; k++) {
    const a = rng() * Math.PI * 2, rr = 4 + rng() * (R0 - 5);
    const x = Math.floor(CX + Math.cos(a) * rr), z = Math.floor(CZ + Math.sin(a) * rr);
    if (!isFree(x, z, 1)) continue;
    crystalSpot(x, z);
    made++;
  }
  for (const isl of islets.slice(1, -1)) crystalSpot(Math.floor(isl.x + 1), Math.floor(isl.z));
  for (let k = 0; k < 140; k++) {
    const x = Math.floor(rng() * X), z = Math.floor(rng() * Z);
    const T = topAt(x, z);
    if (T < 0 || get(x, T + 1, z) || get(x, T, z) !== biome.top) continue;
    if (!isFree(x, z, 0.5)) continue;
    set(x, T + 1, z, biome.flowers[Math.floor(rng() * biome.flowers.length)]);
  }
  // por si un árbol tapó la llegada o el portal
  for (const p of [spawn, portal]) {
    for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) for (let y = p.y; y < p.y + 4; y++) set(Math.floor(p.x) + ox, y, Math.floor(p.z) + oz, 0);
  }

  return { X, Y, Z, blocks, meta, seed, biome, spawn, portal, chests, islets, stones: stones.length, stoneCells, crystals, ruin };
}
