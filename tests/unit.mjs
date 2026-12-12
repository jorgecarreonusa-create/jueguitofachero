// Pruebas rápidas sin navegador: generación del mundo, el corazón escondido,
// reglas de bloques, guardado, misiones y que todas las pistas/islas se puedan
// recorrer con la física real del personaje.
//   npm run test:unit
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createWorld, encodeWorld, decodeWorld, applyOp } from '../shared/state.js';
import { idx, heartTemplate } from '../shared/worldgen.js';
import { BLOCKS, ID } from '../shared/blocks.js';
import { HEART, HEART_ZONE, SPAWN, STATIONS, WORLD_X, WORLD_Y, WORLD_Z, isProtected } from '../shared/constants.js';
import { generateExpedition } from '../shared/expedition.js';
import { generateRace } from '../shared/race.js';
import { generateTrack, trackProblems, TRACK_W } from '../shared/kartTrack.js';
import { questsFor } from '../src/game/progression.js';
import { reachable } from './reach.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, passes = 0;
function check(name, ok, extra = '') {
  if (ok) passes++;
  else fails++;
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
}

// ---------- 1. La isla y el corazón de madera ----------
const seeds = [1, 42, 777, 123456, 987654321];
for (const seed of seeds) {
  const w = createWorld(seed);
  // la zona del corazón es idéntica en todas las islas
  let same = true;
  const Zn = HEART_ZONE;
  for (let y = Zn.y0; y <= Zn.y1 && same; y++)
    for (let z = Zn.z0; z <= Zn.z1 && same; z++)
      for (let x = Zn.x0; x <= Zn.x1 && same; x++) {
        const exp = heartTemplate(x, y, z);
        const got = w.blocks[idx(x, y, z)];
        if (exp !== got && !(x === HEART.x - 3 || x === HEART.x + 3)) same = false;
      }
  check(`Isla ${seed}: la cueva del corazón está en su lugar`, same);
  // se puede llegar caminando y saltando desde el inicio hasta la cueva
  const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z ? 0 : w.blocks[idx(x, y, z)]);
  const r = reachable(get, { X: WORLD_X, Y: WORLD_Y, Z: WORLD_Z }, [Math.floor(SPAWN.x), Math.floor(SPAWN.y), Math.floor(SPAWN.z)], (x, y, z) => Math.abs(x + 0.5 - (HEART.x + 0.5)) <= 2 && Math.abs(z - HEART.z) <= 2 && y >= HEART.y && y <= HEART.y + 2);
  check(`Isla ${seed}: se llega al corazón caminando y saltando`, r.ok, r.reason || '');
}

// el corazón no se puede romper ni tapar
{
  const w = createWorld(5);
  const tries = [
    { t: 'b', x: HEART.x, y: HEART.y, z: HEART.z, id: 0 },
    { t: 'b', x: HEART.x, y: HEART.y + 1, z: HEART.z, id: ID.piedra },
    { t: 'b', x: 47, y: 13, z: 20, id: ID.piedra }, // tapar la entrada
    { t: 'b', x: 48, y: 12, z: 21, id: ID.tablones }, // tapar la cascada
  ];
  check('No se puede romper, tapar ni cambiar la zona del corazón', tries.every((op) => applyOp(w, op) === false));
  check('Las estaciones de minijuegos están protegidas', applyOp(w, { t: 'b', x: STATIONS.padel.x, y: 12, z: STATIONS.padel.z, id: ID.piedra }) === false);
  check('Fuera de zonas protegidas sí se construye', applyOp(w, { t: 'b', x: 20, y: 12, z: 50, id: ID.ladrillo_rosa }) === true);
  check('isProtected marca el corazón', isProtected(HEART.x, HEART.y, HEART.z));
}

// sobrevive a guardados e importaciones aunque alguien edite el archivo
{
  const w = createWorld(31);
  for (let y = HEART_ZONE.y0; y <= HEART_ZONE.y1; y++) for (let z = HEART_ZONE.z0; z <= HEART_ZONE.z1; z++) for (let x = HEART_ZONE.x0; x <= HEART_ZONE.x1; x++) w.blocks[idx(x, y, z)] = ID.piedra;
  const back = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w))));
  check('Al cargar/importar, la cueva del corazón se restaura', back.blocks[idx(HEART.x, HEART.y, HEART.z)] === heartTemplate(HEART.x, HEART.y, HEART.z) && back.blocks[idx(47, 13, 20)] === 0);
  const w2 = createWorld(99);
  applyOp(w2, { t: 'b', x: 20, y: 12, z: 50, id: ID.ladrillo_rosa });
  const b2 = decodeWorld(JSON.parse(JSON.stringify(encodeWorld(w2))));
  check('Guardar y cargar conserva lo construido', b2.blocks[idx(20, 12, 50)] === ID.ladrillo_rosa && b2.seed === 99);
  let bad = false;
  try {
    decodeWorld({ nope: 1 });
  } catch {
    bad = true;
  }
  check('Un archivo de respaldo inválido se rechaza sin romper nada', bad);
}

// ---------- 2. Misiones del día: iguales para los dos ----------
{
  const d = new Date(2026, 6, 15, 10);
  const a = questsFor(d), b = questsFor(new Date(2026, 6, 15, 22));
  check('Misiones: 3 diarias y 1 semanal', a.daily.length === 3 && !!a.weekly);
  check('Misiones: las mismas para los dos el mismo día', JSON.stringify(a) === JSON.stringify(b));
  const c = questsFor(new Date(2026, 6, 16, 10));
  check('Misiones: cambian al día siguiente', JSON.stringify(a.daily) !== JSON.stringify(c.daily));
}

// ---------- 3. Carreras de nubes: todas se pueden terminar ----------
{
  let bad = 0;
  for (let s = 1; s <= 120; s++) {
    const G = generateRace(s * 7919);
    const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= G.X || y >= G.Y || z >= G.Z ? 0 : G.blocks[(y * G.Z + z) * G.X + x]);
    const F = G.finish;
    const r = reachable(get, G, [Math.floor(G.start.x), G.start.y, Math.floor(G.start.z)], (x, y, z) => x >= F.x0 && x <= F.x1 && z >= F.z0 && z <= F.z1, { water: false, maxDrop: 6 });
    if (!r.ok) bad++;
  }
  check('Carrera de nubes: 120 pistas, todas se pueden terminar', bad === 0, bad ? `${bad} imposibles` : '');
}

// ---------- 4. Islas de expedición: cofre de la cumbre alcanzable ----------
{
  let bad = 0, slow = 0;
  const badSeeds = [];
  for (let s = 1; s <= 60; s++) {
    const t0 = performance.now();
    const G = generateExpedition(s * 104729);
    if (performance.now() - t0 > 60) slow++;
    const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= G.X || y >= G.Y || z >= G.Z ? 0 : G.blocks[(y * G.Z + z) * G.X + x]);
    const gold = G.chests.find((c) => c.kind === 'oro');
    const r = reachable(get, G, [Math.floor(G.spawn.x), Math.floor(G.spawn.y) + 1, Math.floor(G.spawn.z)], (x, y, z) => Math.hypot(x + 0.5 - gold.x, z + 0.5 - gold.z) < 2.2 && Math.abs(y - gold.y) <= 1.5, { water: true, maxDrop: 10 });
    if (!r.ok) {
      bad++;
      badSeeds.push(s * 104729);
    }
  }
  check('Expediciones: 60 islas, la cumbre siempre se alcanza', bad === 0, bad ? `${bad} imposibles (semillas ${badSeeds.join(', ')})` : '');
  check('Expediciones: se generan rápido', slow === 0);
}

// ---------- 5. Nada de marcas ni personajes de otros ----------
{
  const banned = /snoopy|peanuts|hello ?kitty|sanrio|cinnamoroll|minecraft|creeper|rainbow ?six|\bsiege\b|pok[eé]mon|pikachu|nintendo|kirby|disney|mario\b|zelda|fortnite|roblox|overcooked|animal crossing|\bcrocs\b|\btakis\b|mario ?kart/i;
  const hits = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(js|mjs|html|css|json|webmanifest)$/.test(f)) {
        const txt = readFileSync(p, 'utf8');
        const m = txt.match(banned);
        if (m) hits.push(`${p.slice(ROOT.length + 1)}: ${m[0]}`);
      }
    }
  };
  for (const d of ['src', 'shared', 'server', 'public']) walk(join(ROOT, d));
  hits.push(...['index.html'].filter((f) => banned.test(readFileSync(join(ROOT, f), 'utf8'))));
  check('Sin marcas ni personajes existentes en el código', hits.length === 0, hits.join(', '));
}

// ---------- 6. "15 de julio" y la frase están en el corazón ----------
{
  const heart = readFileSync(join(ROOT, 'src/world/heart.js'), 'utf8');
  check('El corazón lleva "15 de julio" tallado', heart.includes('15 de julio'));
  check('El corazón lleva "Siempre serás mi chiquilla"', /Siempre ser[aá]s mi chiquilla/.test(heart));
}

// ---------- 7. pistas de carritos ----------
{
  let bad = 0, minR = Infinity;
  for (let seed = 1; seed <= 150; seed++) {
    const T = generateTrack(seed * 977);
    if (trackProblems(T).length || T.boxes.length < 6 || T.pads.length < 2) bad++;
    for (let i = 0; i < T.M; i++) if (T.curv[i] > 0) minR = Math.min(minR, 1 / T.curv[i]);
  }
  check('Las pistas de carritos no se cruzan ni tienen curvas imposibles (150 semillas)', bad === 0, `${bad} malas`);
  check('La curva más cerrada se puede tomar', minR >= TRACK_W * 0.7, `radio mínimo ${minR.toFixed(1)}`);
  const a = generateTrack(4242), b = generateTrack(4242);
  check('La misma semilla da la misma pista en los dos teléfonos', a.M === b.M && a.px.every((v, i) => v === b.px[i]));
}

console.log(`\n${passes} bien, ${fails} mal`);
process.exit(fails ? 1 : 0);
