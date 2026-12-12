// Simulador de recorridos: ¿se puede llegar de A a B caminando y saltando
// con la física real del personaje? Lo usan las pruebas unitarias.
import { BLOCKS } from '../shared/blocks.js';

// ---------- física del personaje (igual que src/player/controller.js) ----------
export const JUMP = 8.7, GRAV = 26, SPEED = 5.2, BODY = 0.56;
// distancia horizontal que alcanza un salto que termina dh bloques más arriba
export function reach(dh) {
  const disc = JUMP * JUMP - 2 * GRAV * dh;
  if (disc < 0) return -1;
  return SPEED * ((JUMP + Math.sqrt(disc)) / GRAV);
}

// BFS sobre celdas donde se puede estar de pie. Caminar a un vecino (subiendo
// 1 como máximo, o bajando lo que sea) o saltar un hueco medido con la física.
export function reachable(get, dims, start, isGoal, { water = true, maxDrop = 8, onVisit = null } = {}) {
  const { X, Y, Z } = dims;
  const solid = (x, y, z) => !!BLOCKS[get(x, y, z)]?.solid;
  const isWater = (x, y, z) => BLOCKS[get(x, y, z)]?.pass === 'water';
  const free = (x, y, z) => y >= 0 && y < Y && !solid(x, y, z);
  const stand = (x, y, z) => x >= 0 && z >= 0 && x < X && z < Z && y > 0 && y < Y - 1 && free(x, y, z) && free(x, y + 1, z) && (solid(x, y - 1, z) || (water && isWater(x, y - 1, z)) || (water && isWater(x, y, z)));
  const key = (x, y, z) => (y * Z + z) * X + x;
  // baja el punto de inicio hasta el suelo
  let [sx, sy, sz] = start;
  while (sy > 1 && !stand(sx, sy, sz)) sy--;
  if (!stand(sx, sy, sz)) return { ok: false, reason: 'inicio no pisable' };
  const seen = new Uint8Array(X * Y * Z);
  const q = [[sx, sy, sz]];
  seen[key(sx, sy, sz)] = 1;
  const R = 4;
  while (q.length) {
    const [x, y, z] = q.pop();
    if (isGoal(x, y, z)) return { ok: true, visited: q.length };
    if (onVisit) onVisit(x, y, z);
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        if (!dx && !dz) continue;
        for (let ny = y + 1; ny >= y - maxDrop; ny--) {
          const nx = x + dx, nz = z + dz;
          if (!stand(nx, ny, nz)) continue;
          const k = key(nx, ny, nz);
          if (seen[k]) break;
          const dh = ny - y;
          const adj = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
          let ok = false;
          if (adj) {
            // caminar (o subir 1 saltando); en diagonal no se cuela entre esquinas
            ok = dh <= 1 && (Math.abs(dx) + Math.abs(dz) === 1 || (free(x + dx, Math.max(y, ny), z) && free(x, Math.max(y, ny), z + dz)));
            if (ok && dh === 1) ok = free(x, y + 2, z); // espacio para saltar
          } else {
            // salto: el cuerpo mide 0.56 de ancho, así que sigue apoyado 0.28 más
            // allá del borde y aterriza en cuanto pisa 0.28 del otro bloque. A eso
            // le sumamos 0.6 de margen porque nadie salta perfecto.
            const edgeGap = Math.hypot(Math.max(0, Math.abs(dx) - 1), Math.max(0, Math.abs(dz) - 1));
            const gap = edgeGap - BODY + 0.6;
            const r = reach(Math.max(dh, -1));
            ok = r > 0 && gap <= r * 0.85 && free(x, y + 2, z);
          }
          if (ok) {
            seen[k] = 1;
            q.push([nx, ny, nz]);
          }
          break; // solo la celda pisable más alta en esa columna
        }
      }
    }
  }
  return { ok: false, reason: 'no se llega' };
}

