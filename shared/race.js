// Carrera de nubes: una pista de obstáculos en el cielo hecha con nubes y
// algodón. Se genera con una semilla (los dos corren la misma pista). Todos
// los saltos están medidos para que se puedan hacer: como mucho 2 bloques de
// hueco, y si hay que subir, solo 1 bloque por salto.
import { ID } from './blocks.js';
import { mulberry32 } from './rng.js';

export const RACE_X = 40;
export const RACE_Y = 40;
export const RACE_Z = 128;

export function generateRace(seed) {
  seed = seed >>> 0;
  const X = RACE_X, Y = RACE_Y, Z = RACE_Z;
  const blocks = new Uint8Array(X * Y * Z);
  const meta = new Uint8Array(X * Y * Z);
  const rng = mulberry32(seed ^ 0x51ed27);
  const I = (x, y, z) => (y * Z + z) * X + x;
  const inB = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z;
  const set = (x, y, z, id) => {
    if (inB(x, y, z)) blocks[I(x, y, z)] = id;
  };
  const get = (x, y, z) => (inB(x, y, z) ? blocks[I(x, y, z)] : 0);
  const TINTS = [ID.nube, ID.nube, ID.algodon_rosa, ID.algodon_celeste, ID.algodon_amarillo];
  const tint = () => TINTS[Math.floor(rng() * TINTS.length)];
  // un bloque de pista con "pelusa" de nube abajo para que se vea esponjoso
  const pad = (x0, z0, w, d, y, id) => {
    for (let z = z0; z < z0 + d; z++) {
      for (let x = x0; x < x0 + w; x++) {
        set(x, y, z, id);
        if (rng() < 0.35) set(x, y - 1, z, ID.nube);
        for (let yy = y + 1; yy <= y + 3; yy++) if (get(x, yy, z) !== ID.lampara) set(x, yy, z, 0);
      }
    }
  };

  let cx = 20, y = 12, cz = 2;
  const checkpoints = [];
  const clampX = () => (cx = Math.max(4, Math.min(X - 6, cx)));
  // salida
  pad(cx - 3, cz, 7, 6, y, ID.algodon_lavanda);
  const start = { x: cx + 0.5, y: y + 1, z: cz + 2.5 };
  checkpoints.push({ x: cx + 0.5, y: y + 1, z: cz + 2.5, z0: cz });
  cz += 6;

  const SEGS = ['camino', 'saltos', 'escalera', 'zigzag', 'puente', 'bajada'];
  let last = '';
  const nSeg = 11;
  for (let s = 0; s < nSeg && cz < Z - 18; s++) {
    let type;
    do type = SEGS[Math.floor(rng() * SEGS.length)];
    while (type === last || (type === 'escalera' && y > Y - 14) || (type === 'bajada' && y < 12));
    last = type;
    const id = tint();
    if (type === 'camino') {
      const len = 6 + Math.floor(rng() * 4);
      for (let i = 0; i < len; i++) {
        if (i % 3 === 2) {
          cx += rng() < 0.5 ? -1 : 1;
          clampX();
        }
        pad(cx - 1, cz, 3, 1, y, id);
        cz++;
      }
    } else if (type === 'saltos') {
      const n = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < n; i++) {
        const up = rng() < 0.35 && y < Y - 12;
        cz += up ? 1 : 1 + Math.floor(rng() * 2); // hueco de 1 o 2 (1 si se sube)
        if (up) y++;
        cx += Math.floor(rng() * 3) - 1;
        clampX();
        pad(cx - 1, cz, 2, 2, y, id);
        cz += 2;
      }
    } else if (type === 'escalera') {
      const n = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < n; i++) {
        cz += 1;
        y++;
        pad(cx - 1, cz, 2, 2, y, id);
        cz += 2;
      }
    } else if (type === 'zigzag') {
      const n = 4;
      let side = rng() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        cz += 1;
        cx += side * 3;
        side = -side;
        clampX();
        pad(cx - 1, cz, 2, 2, y, id);
        cz += 2;
      }
    } else if (type === 'puente') {
      const len = 7 + Math.floor(rng() * 4);
      for (let i = 0; i < len; i++) {
        if (i > 1 && i < len - 1 && rng() < 0.25) {
          cx += rng() < 0.5 ? -1 : 1;
          clampX();
          // un escaloncito en diagonal sigue siendo caminable
          set(cx, y, cz - 1, id);
        }
        pad(cx, cz, 1, 1, y, id);
        cz++;
      }
    } else if (type === 'bajada') {
      const n = 3;
      for (let i = 0; i < n; i++) {
        cz += 1 + Math.floor(rng() * 2);
        y -= 2;
        pad(cx - 1, cz, 3, 2, y, id);
        cz += 2;
      }
    }
    // punto de control cada tres tramos
    if (s % 3 === 2 && s < nSeg - 1) {
      cz += 1;
      pad(cx - 2, cz, 5, 4, y, ID.algodon_lavanda);
      set(cx - 2, y + 1, cz + 1, ID.lampara);
      set(cx + 2, y + 1, cz + 1, ID.lampara);
      checkpoints.push({ x: cx + 0.5, y: y + 1, z: cz + 2, z0: cz });
      cz += 4;
    }
  }
  // meta
  cz += 1;
  pad(cx - 3, cz, 7, 6, y, ID.algodon_lavanda);
  // arco de meta
  for (let h = 1; h <= 4; h++) {
    set(cx - 3, y + h, cz + 1, h % 2 ? ID.algodon_rosa : ID.algodon_celeste);
    set(cx + 3, y + h, cz + 1, h % 2 ? ID.algodon_celeste : ID.algodon_rosa);
  }
  for (let x = cx - 3; x <= cx + 3; x++) set(x, y + 5, cz + 1, x % 2 ? ID.algodon_amarillo : ID.nube);
  set(cx, y + 5, cz + 1, ID.lampara_estrella);
  const finish = { x0: cx - 3, x1: cx + 3, z0: cz, z1: cz + 5, y: y + 1, x: cx + 0.5, z: cz + 3 };
  return { X, Y, Z, blocks, meta, seed, start, checkpoints, finish, length: cz };
}
