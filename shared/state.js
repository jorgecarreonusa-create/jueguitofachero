// Estado compartido de la isla y operaciones deterministas.
// El servidor y los dos clientes aplican las mismas operaciones en el mismo
// orden, así todos tienen exactamente la misma isla.
import { WORLD_X, WORLD_Y, WORLD_Z, isProtected } from './constants.js';
import { isValidBlock, BLOCKS } from './blocks.js';
import { packBytes, unpackBytes } from './codec.js';
import { generateIsland, stampHeart, idx } from './worldgen.js';
import { uid } from './rng.js';

export const SAVE_VERSION = 1;
export const WORLD_SIZE = WORLD_X * WORLD_Y * WORLD_Z;

export function newWorldData() {
  return {
    stars: 40,
    islandXp: 0,
    unlocks: {},
    album: {},
    ach: {},
    stats: {},
    records: {},
    quests: { day: '', dbase: {}, dclaimed: {}, week: '', wbase: {}, wclaimed: {} },
    notes: [],
    jar: [],
    gifts: [],
    signs: {},
    streak: { count: 0, last: '', best: 0 },
    days: {},
    together: {},
    heart: { found: false, at: 0, by: [], together: false },
    picked: { ev: '', ids: {} },
    settings: { defense: true, dayMin: 10, nightMin: 3 },
    names: {},
    hintSent: false,
  };
}

export function createWorld(seed = Math.floor(Math.random() * 1e9)) {
  const { blocks, meta } = generateIsland(seed);
  return {
    v: SAVE_VERSION,
    worldId: uid(12),
    seed,
    createdAt: Date.now(),
    updatedAt: 0,
    blocks,
    meta,
    data: newWorldData(),
  };
}

export function encodeWorld(w) {
  return {
    v: SAVE_VERSION,
    worldId: w.worldId,
    seed: w.seed,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
    b: packBytes(w.blocks),
    m: packBytes(w.meta),
    data: w.data,
  };
}

function isObj(o) {
  return o && typeof o === 'object' && !Array.isArray(o);
}

function mergeData(base, src) {
  if (!isObj(src)) return base;
  for (const k of Object.keys(base)) {
    if (!(k in src)) continue;
    const bv = base[k], sv = src[k];
    if (isObj(bv) && isObj(sv)) base[k] = mergeData(bv, sv);
    else if (Array.isArray(bv) && Array.isArray(sv)) base[k] = sv;
    else if (typeof bv === typeof sv) base[k] = sv;
  }
  // claves dinámicas dentro de objetos de diccionario
  for (const dict of ['unlocks', 'album', 'ach', 'stats', 'records', 'signs', 'days', 'together', 'names']) {
    if (isObj(src[dict])) base[dict] = { ...src[dict] };
  }
  return base;
}

export function decodeWorld(o) {
  if (!o || typeof o !== 'object' || typeof o.b !== 'string') throw new Error('Archivo de isla no válido');
  const blocks = unpackBytes(o.b, WORLD_SIZE);
  const meta = typeof o.m === 'string' ? unpackBytes(o.m, WORLD_SIZE) : new Uint8Array(WORLD_SIZE);
  for (let i = 0; i < blocks.length; i++) if (!BLOCKS[blocks[i]]) blocks[i] = 0;
  stampHeart(blocks, meta);
  return {
    v: SAVE_VERSION,
    worldId: typeof o.worldId === 'string' ? o.worldId.slice(0, 32) : uid(12),
    seed: Number.isFinite(o.seed) ? o.seed : 1,
    createdAt: Number.isFinite(o.createdAt) ? o.createdAt : Date.now(),
    updatedAt: Number.isFinite(o.updatedAt) ? o.updatedAt : 0,
    blocks,
    meta,
    data: mergeData(newWorldData(), o.data),
  };
}

export function getBlock(w, x, y, z) {
  if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return 0;
  return w.blocks[idx(x, y, z)];
}

function addStat(d, k, n = 1) {
  d.stats[k] = (d.stats[k] || 0) + n;
}

export function prevDay(day) {
  const [y, m, dd] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, dd) - 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

const STR = (s, max) => (typeof s === 'string' ? s.slice(0, max) : '');
const INT = (n) => Number.isInteger(n);

// Aplica una operación. Devuelve true si cambió algo.
export function applyOp(w, op, ts = Date.now()) {
  if (!op || typeof op.t !== 'string') return false;
  const d = w.data;
  let changed = false;
  switch (op.t) {
    case 'b': {
      const { x, y, z, id } = op;
      if (!INT(x) || !INT(y) || !INT(z) || !isValidBlock(id)) return false;
      if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return false;
      if (isProtected(x, y, z)) return false;
      const i = idx(x, y, z);
      const prev = w.blocks[i];
      if (prev === id && w.meta[i] === (op.r | 0)) return false;
      w.blocks[i] = id;
      w.meta[i] = (op.r | 0) & 3;
      if (op.nostat) { changed = true; break; }
      if (id === 0) {
        addStat(d, 'broken');
        const pk = BLOCKS[prev]?.key || '';
        if (pk.startsWith('flor') || pk === 'florecita') addStat(d, 'flowers');
        if (pk === 'tronco') addStat(d, 'logs');
        if (pk === 'piedra' || pk === 'piedra_musgo') addStat(d, 'stones');
      } else {
        addStat(d, 'placed');
        if (BLOCKS[id].pass === 'model') addStat(d, 'furniture');
      }
      changed = true;
      break;
    }
    case 'stars': {
      const n = op.n | 0;
      if (n === 0 || n > 2000 || n < -2000) return false;
      d.stars = Math.max(0, d.stars + n);
      if (n > 0) {
        addStat(d, 'starsEarned', n);
        d.islandXp += n;
      }
      changed = true;
      break;
    }
    case 'xp': {
      const n = op.n | 0;
      if (n <= 0 || n > 2000) return false;
      d.islandXp += n;
      changed = true;
      break;
    }
    case 'buy': {
      const item = STR(op.item, 40);
      const cost = op.cost | 0;
      if (!item || cost < 0 || d.unlocks[item]) return false;
      if (d.stars < cost) return false;
      d.stars -= cost;
      d.unlocks[item] = ts;
      addStat(d, 'bought');
      changed = true;
      break;
    }
    case 'unlock': {
      const item = STR(op.item, 40);
      if (!item || d.unlocks[item]) return false;
      d.unlocks[item] = ts;
      changed = true;
      break;
    }
    case 'stat': {
      const k = STR(op.k, 24);
      const n = op.n | 0;
      if (!k || n <= 0 || n > 5000) return false;
      addStat(d, k, n);
      changed = true;
      break;
    }
    case 'rec': {
      const k = STR(op.k, 24);
      const v = Number(op.v);
      if (!k || !Number.isFinite(v)) return false;
      const low = !!op.low; // récord "más bajo es mejor"
      const cur = d.records[k];
      if (cur === undefined || (low ? v < cur : v > cur)) {
        d.records[k] = v;
        changed = true;
      }
      break;
    }
    case 'album': {
      const id = STR(op.id, 40);
      if (!id || d.album[id]) return false;
      d.album[id] = ts;
      changed = true;
      break;
    }
    case 'ach': {
      const id = STR(op.id, 40);
      if (!id || d.ach[id]) return false;
      d.ach[id] = ts;
      const n = Math.min(500, Math.max(0, op.stars | 0));
      if (n) {
        d.stars += n;
        addStat(d, 'starsEarned', n);
        d.islandXp += n;
      }
      changed = true;
      break;
    }
    case 'qroll': {
      const day = STR(op.day, 12), week = STR(op.week, 10);
      if (day && d.quests.day !== day) {
        d.quests.day = day;
        d.quests.dbase = { ...d.stats };
        d.quests.dclaimed = {};
        changed = true;
      }
      if (week && d.quests.week !== week) {
        d.quests.week = week;
        d.quests.wbase = { ...d.stats };
        d.quests.wclaimed = {};
        changed = true;
      }
      break;
    }
    case 'qclaim': {
      const id = STR(op.id, 40);
      const box = op.kind === 'w' ? d.quests.wclaimed : d.quests.dclaimed;
      if (!id || box[id]) return false;
      box[id] = ts;
      const n = Math.min(500, Math.max(0, op.stars | 0));
      d.stars += n;
      addStat(d, 'starsEarned', n);
      addStat(d, 'quests');
      d.islandXp += n;
      changed = true;
      break;
    }
    case 'note': {
      const text = STR(op.text, 280).trim();
      if (!text) return false;
      const nid = STR(op.id, 32) || String(ts);
      if (d.notes.some((n) => n.id === nid)) return false; // ya estaba
      d.notes.push({ id: nid, from: STR(op.from, 24), by: STR(op.by, 40), text, ts, read: {} });
      while (d.notes.length > 40) d.notes.shift();
      if (!op.sys) addStat(d, 'notes');
      changed = true;
      break;
    }
    case 'noteRead': {
      const n = d.notes.find((x) => x.id === op.id);
      const who = STR(op.who, 24);
      if (!n || !who || n.read[who]) return false;
      n.read[who] = ts;
      changed = true;
      break;
    }
    case 'noteDel': {
      const i = d.notes.findIndex((x) => x.id === op.id);
      if (i < 0) return false;
      d.notes.splice(i, 1);
      changed = true;
      break;
    }
    // frasco de notitas: se llenan muchas y sale una al día para la pareja
    case 'jarAdd': {
      const text = STR(op.text, 280).trim();
      const id = STR(op.id, 32);
      if (!text || !id || d.jar.some((n) => n.id === id) || d.notes.some((n) => n.id === 'f-' + id)) return false;
      d.jar.push({ id, from: STR(op.from, 24), by: STR(op.by, 40), text, ts });
      while (d.jar.length > 300) d.jar.shift();
      addStat(d, 'jar');
      changed = true;
      break;
    }
    case 'jarDel': {
      const i = d.jar.findIndex((x) => x.id === op.id);
      if (i < 0) return false;
      d.jar.splice(i, 1);
      changed = true;
      break;
    }
    case 'jarTake': {
      const who = STR(op.who, 40);
      const i = d.jar.findIndex((x) => x.id === op.id);
      if (i < 0 || !who || d.jar[i].by === who) return false;
      const n = d.jar.splice(i, 1)[0];
      d.notes.push({ id: 'f-' + n.id, from: n.from, by: n.by, text: n.text, ts, read: { [who]: ts }, jar: true });
      while (d.notes.length > 40) d.notes.shift();
      changed = true;
      break;
    }
    // regalos: un objeto del inventario envuelto, con mensajito
    case 'gift': {
      const id = STR(op.id, 32);
      const item = op.item | 0, n = op.n | 0;
      if (!id || d.gifts.some((x) => x.id === id) || d.notes.some((x) => x.id === 'g-' + id)) return false;
      if (!BLOCKS[item] || item <= 0 || n < 1 || n > 99) return false;
      d.gifts.push({ id, from: STR(op.from, 24), by: STR(op.by, 40), item, n, text: STR(op.text, 200).trim(), ts });
      while (d.gifts.length > 30) d.gifts.shift();
      addStat(d, 'gifts');
      changed = true;
      break;
    }
    case 'giftOpen': {
      const who = STR(op.who, 40);
      const i = d.gifts.findIndex((x) => x.id === op.id);
      if (i < 0 || !who || d.gifts[i].by === who) return false;
      const gf = d.gifts.splice(i, 1)[0];
      d.notes.push({ id: 'g-' + gf.id, from: gf.from, by: gf.by, text: '🎁 ' + (gf.text || 'Te dejé un regalito'), ts, read: { [who]: ts }, gift: gf.item, n: gf.n });
      while (d.notes.length > 40) d.notes.shift();
      changed = true;
      break;
    }
    case 'sign': {
      const k = STR(op.k, 20);
      if (!k) return false;
      d.signs[k] = STR(op.text, 60);
      changed = true;
      break;
    }
    case 'day': {
      const day = STR(op.day, 12);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
      if (!d.days[day]) {
        d.days[day] = 1;
        changed = true;
      }
      if (op.together && !d.together[day]) {
        d.together[day] = 1;
        const s = d.streak;
        if (s.last === prevDay(day)) s.count += 1;
        else if (s.last !== day) s.count = 1;
        s.last = day;
        s.best = Math.max(s.best || 0, s.count);
        changed = true;
      }
      // límite de tamaño
      const keys = Object.keys(d.days);
      if (keys.length > 500) for (const k of keys.sort().slice(0, keys.length - 500)) delete d.days[k];
      break;
    }
    case 'heart': {
      const who = STR(op.who, 24);
      if (!d.heart.found) {
        d.heart.found = true;
        d.heart.at = ts;
        changed = true;
      }
      if (who && !d.heart.by.includes(who)) {
        d.heart.by.push(who);
        changed = true;
      }
      if (op.together && !d.heart.together) {
        d.heart.together = true;
        changed = true;
      }
      break;
    }
    case 'pick': {
      const ev = STR(op.ev, 40), id = STR(op.id, 20);
      if (!ev || !id) return false;
      if (d.picked.ev !== ev) d.picked = { ev, ids: {} };
      if (d.picked.ids[id]) return false;
      d.picked.ids[id] = 1;
      const n = Math.min(50, Math.max(0, op.n | 0));
      if (n) {
        d.stars += n;
        addStat(d, 'starsEarned', n);
        d.islandXp += n;
      }
      addStat(d, 'picked');
      changed = true;
      break;
    }
    case 'set': {
      const s = d.settings;
      if (op.k === 'defense' && typeof op.v === 'boolean') s.defense = op.v;
      else if (op.k === 'dayMin' && INT(op.v) && op.v >= 3 && op.v <= 30) s.dayMin = op.v;
      else if (op.k === 'nightMin' && INT(op.v) && op.v >= 1 && op.v <= 10) s.nightMin = op.v;
      else return false;
      changed = true;
      break;
    }
    case 'name': {
      const cid = STR(op.cid, 40), name = STR(op.name, 24);
      if (!cid || !name || d.names[cid] === name) return false;
      d.names[cid] = name;
      changed = true;
      break;
    }
    case 'hint': {
      if (d.hintSent || d.heart.by.length >= 2) return false;
      d.hintSent = true;
      d.notes.push({ id: 'pista', from: '???', text: STR(op.text, 200), ts, read: {} });
      changed = true;
      break;
    }
    default:
      return false;
  }
  if (changed) w.updatedAt = Math.max(w.updatedAt || 0, ts);
  return changed;
}
