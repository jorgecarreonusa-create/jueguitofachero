// Generación de la isla principal. Determinista según la semilla, pero los
// lugares importantes (plaza, estaciones y la colina con la cascada) siempre
// están en el mismo sitio.
import { WORLD_X, WORLD_Y, WORLD_Z, HEART, HEART_ZONE, STATIONS, PLAZA } from './constants.js';
import { ID } from './blocks.js';
import { mulberry32, fbm2, hash3 } from './rng.js';

export const GROUND = 11; // altura del bloque superior del suelo base

export function idx(x, y, z, X = WORLD_X, Z = WORLD_Z) {
  return (y * Z + z) * X + x;
}

// Colina del noreste (no depende de la semilla).
const HILL = { cx: 49, cz: 16, rx: 11, rz: 9, maxH: 8, cliffZ: 20 };
export function hillTop(x, z) {
  if (z > HILL.cliffZ) return -1;
  const dx = (x - HILL.cx) / HILL.rx, dz = (z - HILL.cz) / HILL.rz;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d >= 1) return -1;
  return GROUND + Math.min(HILL.maxH, Math.ceil((1 - d) * 12));
}

function islandRadius(x, z, seed) {
  const dx = x - 31.5, dz = z - 31.5;
  const ang = Math.atan2(dz, dx);
  const n = fbm2(Math.cos(ang) * 2.2 + 10, Math.sin(ang) * 2.2 + 10, seed + 3, 2);
  return 26 + (n - 0.5) * 6;
}

function nearLandmark(x, z, pad = 0) {
  const dxp = x - PLAZA.x, dzp = z - PLAZA.z;
  if (dxp * dxp + dzp * dzp <= (5.5 + pad) * (5.5 + pad)) return true;
  for (const s of Object.values(STATIONS)) {
    const r = s.r + 2 + pad;
    if (Math.abs(x - s.x) <= r && Math.abs(z - s.z) <= r) return true;
  }
  return false;
}

function inHeartArea(x, z, pad = 0) {
  return x >= HEART_ZONE.x0 - pad && x <= HEART_ZONE.x1 + pad && z >= HEART_ZONE.z0 - pad && z <= HEART_ZONE.z1 + 4 + pad;
}

// Casita inicial (para inspirar a construir).
const HOUSE = { x0: 38, x1: 43, z0: 42, z1: 46 };
function inHouse(x, z, pad = 0) {
  return x >= HOUSE.x0 - pad && x <= HOUSE.x1 + pad && z >= HOUSE.z0 - pad && z <= HOUSE.z1 + pad;
}

// Camino de florecitas: lleva de la plaza hacia la cascada, discreto.
export function flowerPathPoints() {
  const pts = [];
  const a = { x: 36, z: 31 }, b = { x: 44, z: 21.5 };
  const steps = 9;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t + Math.sin(t * Math.PI * 2) * 1.2;
    const z = a.z + (b.z - a.z) * t;
    pts.push({ x: Math.round(x), z: Math.round(z) });
  }
  return pts;
}

export function generateIsland(seed) {
  const X = WORLD_X, Y = WORLD_Y, Z = WORLD_Z;
  const blocks = new Uint8Array(X * Y * Z);
  const meta = new Uint8Array(X * Y * Z);
  const rnd = mulberry32(seed);
  const tops = new Int16Array(X * Z).fill(-1);
  const set = (x, y, z, id, r = 0) => {
    if (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) return;
    const i = idx(x, y, z);
    blocks[i] = id;
    meta[i] = r;
  };
  const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z ? 0 : blocks[idx(x, y, z)]);

  // Terreno base
  for (let z = 0; z < Z; z++) {
    for (let x = 0; x < X; x++) {
      const R = islandRadius(x, z, seed);
      const dx = x - 31.5, dz = z - 31.5;
      const r = Math.sqrt(dx * dx + dz * dz);
      const forced = inHeartArea(x, z, 3);
      if (r > R && !forced) continue;
      const edge = forced ? Math.min(0.85, r / R) : r / R;
      let top = GROUND + Math.round((fbm2(x * 0.09, z * 0.09, seed, 3) - 0.5) * 3.2);
      if (edge > 0.9) top = Math.min(top, GROUND);
      if (nearLandmark(x, z) || inHouse(x, z, 1) || inHeartArea(x, z, 1)) top = GROUND;
      const ht = hillTop(x, z);
      if (ht > 0) top = Math.max(top, ht);
      const depth = 2 + Math.floor(Math.pow(1 - edge, 0.6) * 8 + fbm2(x * 0.15, z * 0.15, seed + 9, 2) * 3);
      const bottom = Math.max(1, top - depth);
      tops[z * X + x] = top;
      for (let y = bottom; y <= top; y++) {
        let id;
        if (y === top) id = edge > 0.92 && ht < 0 ? ID.arena : ID.pasto;
        else if (y >= top - 2) id = ht > 0 && y > GROUND ? ID.piedra : ID.tierra;
        else id = ID.piedra;
        if (y === bottom && hash3(x, y, z, seed) < 0.35) id = ID.nube;
        set(x, y, z, id);
      }
    }
  }

  // Plaza empedrada
  for (let z = PLAZA.z - 5; z <= PLAZA.z + 5; z++) {
    for (let x = PLAZA.x - 5; x <= PLAZA.x + 5; x++) {
      const d = Math.hypot(x - PLAZA.x, z - PLAZA.z);
      if (d > 5.2) continue;
      set(x, GROUND, z, d > 4.2 ? ID.ladrillo_crema : (x + z) % 2 === 0 ? ID.piedra_lisa : ID.ladrillo_crema);
    }
  }
  // Pequeña cerquita de flores alrededor de la plaza
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    const x = Math.round(PLAZA.x + Math.cos(ang) * 6.3), z = Math.round(PLAZA.z + Math.sin(ang) * 6.3);
    if (get(x, GROUND, z) === ID.pasto && get(x, GROUND + 1, z) === 0 && a % 3 !== 0) {
      set(x, GROUND + 1, z, [ID.flor_rosa, ID.flor_amarilla, ID.flor_celeste][a % 3]);
    }
  }

  // Casita
  for (let x = HOUSE.x0; x <= HOUSE.x1; x++) {
    for (let z = HOUSE.z0; z <= HOUSE.z1; z++) {
      set(x, GROUND, z, ID.tablones);
      const wall = x === HOUSE.x0 || x === HOUSE.x1 || z === HOUSE.z0 || z === HOUSE.z1;
      for (let y = GROUND + 1; y <= GROUND + 3; y++) set(x, y, z, wall ? ID.ladrillo_rosa : 0);
    }
  }
  // Puerta y ventanas (al frente, z = z1)
  set(40, GROUND + 1, HOUSE.z1, 0); set(40, GROUND + 2, HOUSE.z1, 0);
  set(41, GROUND + 1, HOUSE.z1, 0); set(41, GROUND + 2, HOUSE.z1, 0);
  set(HOUSE.x0 + 1, GROUND + 2, HOUSE.z1, ID.vidrio); set(HOUSE.x1 - 1, GROUND + 2, HOUSE.z1, ID.vidrio);
  set(HOUSE.x0, GROUND + 2, 44, ID.vidrio); set(HOUSE.x1, GROUND + 2, 44, ID.vidrio);
  // Techo escalonado
  for (let x = HOUSE.x0 - 1; x <= HOUSE.x1 + 1; x++) {
    for (let z = HOUSE.z0 - 1; z <= HOUSE.z1 + 1; z++) {
      set(x, GROUND + 4, z, ID.tejas);
      if (z > HOUSE.z0 && z < HOUSE.z1) set(x, GROUND + 5, z, ID.tejas);
      if (z === 44) set(x, GROUND + 6, z, ID.tejas);
    }
  }
  set(39, GROUND + 3, 43, ID.lampara);
  set(42, GROUND + 1, 43, ID.mesa);
  set(41, GROUND + 1, 43, ID.silla, 1);
  set(39, GROUND + 1, 44, ID.alfombra);
  set(40, GROUND + 1, 44, ID.alfombra);
  set(38 + 1, GROUND + 1, 42 + 1, ID.cama, 0);
  set(42, GROUND + 1, 45, ID.maceta);
  // Sendero a la casa
  for (let z = HOUSE.z1 + 1; z <= HOUSE.z1 + 2; z++) { set(40, GROUND, z, ID.piedra_lisa); set(41, GROUND, z, ID.piedra_lisa); }

  // Árbol gigante de cerezo (noroeste)
  const BT = { x: 14, z: 16 };
  for (let y = GROUND + 1; y <= GROUND + 9; y++) {
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(BT.x + ox, y, BT.z + oz, ID.tronco);
  }
  // raíces
  for (const [ox, oz] of [[-1, 0], [2, 1], [0, 2], [1, -1], [-1, 2], [2, -1]]) set(BT.x + ox, GROUND + 1, BT.z + oz, ID.tronco);
  for (let dy = -3; dy <= 4; dy++) {
    for (let dz = -6; dz <= 6; dz++) {
      for (let dx = -6; dx <= 6; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy * 1.8 + dz * dz);
        if (d < 5.6 + hash3(dx, dy, dz, seed) * 0.8) {
          const x = BT.x + dx + 1, y = GROUND + 12 + dy, z = BT.z + dz + 1;
          if (get(x, y, z) === 0) set(x, y, z, ID.hojas_rosas);
        }
      }
    }
  }
  // banca bajo el gran árbol
  set(BT.x + 3, GROUND + 1, BT.z + 4, ID.banca, 2);

  // Estanque frente a la cascada
  for (let x = 44; x <= 51; x++) {
    for (let z = 22; z <= 26; z++) {
      const edgeCell = x === 44 || x === 51 || z === 26;
      if (edgeCell) { set(x, GROUND, z, ID.arena); continue; }
      set(x, GROUND, z, ID.agua);
      set(x, GROUND + 1, z, 0);
    }
  }

  // Árboles y plantas
  const trees = [];
  let attempts = 0;
  while (trees.length < 30 && attempts < 800) {
    attempts++;
    const x = rnd.int(4, X - 5), z = rnd.int(4, Z - 5);
    const top = tops[z * X + x];
    if (top < 0 || get(x, top, z) !== ID.pasto) continue;
    if (nearLandmark(x, z, 2) || inHouse(x, z, 2) || inHeartArea(x, z, 2)) continue;
    if (Math.hypot(x - BT.x, z - BT.z) < 9) continue;
    if (hillTop(x, z) > 0 && rnd() < 0.6) continue;
    if (trees.some((t) => Math.abs(t.x - x) + Math.abs(t.z - z) < 6)) continue;
    const R = islandRadius(x, z, seed);
    if (Math.hypot(x - 31.5, z - 31.5) > R - 3) continue;
    trees.push({ x, z, top });
  }
  for (const t of trees) {
    const kind = rnd();
    const h = rnd.int(3, 5);
    const leaf = kind < 0.35 ? ID.hojas_rosas : ID.hojas;
    if (kind > 0.85) {
      // arbusto
      set(t.x, t.top + 1, t.z, ID.hojas);
      if (rnd() < 0.5) set(t.x + 1, t.top + 1, t.z, ID.hojas);
      continue;
    }
    for (let y = 1; y <= h; y++) set(t.x, t.top + y, t.z, ID.tronco);
    const cy = t.top + h + 1;
    for (let dy = -2; dy <= 1; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const d = Math.abs(dx) + Math.abs(dz) + Math.max(0, dy) * 1.5 + (dy === -2 ? 1 : 0);
          if (d <= 3 && get(t.x + dx, cy + dy, t.z + dz) === 0) set(t.x + dx, cy + dy, t.z + dz, leaf);
        }
      }
    }
  }

  // Flores, pasto alto y honguitos
  for (let z = 1; z < Z - 1; z++) {
    for (let x = 1; x < X - 1; x++) {
      const top = tops[z * X + x];
      if (top < 0) continue;
      if (get(x, top, z) !== ID.pasto || get(x, top + 1, z) !== 0) continue;
      if (nearLandmark(x, z, 0) || inHeartArea(x, z, 0) || inHouse(x, z, 1)) continue;
      const h = hash3(x, 7, z, seed);
      const fl = fbm2(x * 0.2, z * 0.2, seed + 77, 2);
      if (h < 0.06 + (fl > 0.6 ? 0.1 : 0)) set(x, top + 1, z, [ID.flor_rosa, ID.flor_amarilla, ID.flor_celeste][Math.floor(h * 1000) % 3]);
      else if (h > 0.9) set(x, top + 1, z, ID.pasto_alto);
      else if (h > 0.885 && h < 0.888) set(x, top + 1, z, ID.hongo);
    }
  }

  // Camino de florecitas (pista discreta)
  // rosas rojas y tulipanes rosas (las flores favoritas de Nayo) entre las florecitas
  flowerPathPoints().forEach((p, k) => {
    const top = tops[p.z * X + p.x];
    if (top < 0) return;
    if (get(p.x, top, p.z) === ID.pasto) set(p.x, top + 1, p.z, [ID.rosa_roja, ID.florecita, ID.tulipan_rosa][k % 3]);
  });

  // Farolitos en la plaza
  for (const [x, z] of [[27, 34], [37, 34], [32, 29], [32, 39]]) set(x, GROUND + 1, z, ID.farol);
  set(34, GROUND + 1, 39, ID.banca, 0);
  set(30, GROUND + 1, 29, ID.banca, 2);

  stampHeart(blocks, meta);
  return { blocks, meta };
}

// Plantilla fija de la zona del corazón: siempre igual, en toda partida.
export function heartTemplate(x, y, z) {
  const ht = hillTop(x, z);
  // cueva (con espacio para el corazón grande y para sentarse en él)
  const inCave =
    (x >= 45 && x <= 51 && z >= 15 && z <= 19 && y >= 12 && y <= 15) ||
    (x >= 46 && x <= 50 && z >= 16 && z <= 18 && y === 16) ||
    (x >= 47 && x <= 48 && z === 20 && y >= 12 && y <= 14);
  if (inCave) return 0;
  // cascada (columna de agua frente a la entrada)
  if ((x === 47 || x === 48) && z === 21 && y >= 12 && y <= hillTop(x, 20)) return ID.agua;
  // arroyito arriba de la colina que alimenta la cascada
  if ((x === 47 || x === 48) && z >= 19 && z <= 20 && ht > 0 && y === ht) return ID.agua;
  if (ht > 0) {
    if (y > ht) return 0;
    if (y === ht) return ID.pasto;
    if (y >= GROUND && x >= 44 && x <= 52 && z >= 14 && z <= 20) return ID.piedra_musgo;
    return y >= ht - 2 ? ID.piedra : ID.piedra;
  }
  // suelo normal
  if (y > GROUND) return 0;
  if (y === GROUND) {
    if (x >= 45 && x <= 50 && z === 22) return ID.agua; // borde del estanque
    return ID.pasto;
  }
  return y >= GROUND - 2 ? ID.tierra : ID.piedra;
}

// Fuerza la zona del corazón: cueva y cascada (el corazón de madera es un
// modelo aparte). Se aplica al generar, al cargar, al importar y al recibir
// mundos por la red.
export function stampHeart(blocks, meta) {
  const Z = HEART_ZONE;
  for (let y = Z.y0; y <= Z.y1; y++) {
    for (let z = Z.z0; z <= Z.z1; z++) {
      for (let x = Z.x0; x <= Z.x1; x++) {
        const i = idx(x, y, z);
        const id = heartTemplate(x, y, z);
        blocks[i] = id;
        if (meta) meta[i] = 0;
      }
    }
  }
  // Florecitas a los lados del corazón
  blocks[idx(HEART.x - 3, HEART.y, HEART.z + 1)] = ID.rosa_roja;
  blocks[idx(HEART.x + 3, HEART.y, HEART.z + 1)] = ID.tulipan_rosa;
  blocks[idx(HEART.x - 3, HEART.y, HEART.z - 1)] = ID.flor_rosa;
  blocks[idx(HEART.x + 3, HEART.y, HEART.z + 3)] = ID.hongo;
}
