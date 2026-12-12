// Progresión: niveles, recetas del Taller, tienda, misiones, logros y álbum.
import { ID, BLOCKS } from '../../shared/blocks.js';
import { mulberry32, hashStr, dayKey, weekKey } from '../../shared/rng.js';

// ---------- Niveles ----------
export function levelFromXp(xp) {
  let lv = 1;
  while (xpForLevel(lv + 1) <= xp && lv < 99) lv++;
  return lv;
}
export function xpForLevel(lv) {
  return 40 * (lv - 1) * lv;
}
export function levelProgress(xp) {
  const lv = levelFromXp(xp);
  const a = xpForLevel(lv), b = xpForLevel(lv + 1);
  return { lv, cur: xp - a, need: b - a, frac: (xp - a) / (b - a) };
}

// ---------- Recetas del Taller ----------
// out: [id, cantidad], need: [[id, cantidad], ...], lock: clave de desbloqueo (null = libre)
const R = (key, out, n, need, lock = null) => ({ key, out, n, need, lock });
export const RECIPES = [
  R('tablones', ID.tablones, 4, [[ID.tronco, 1]]),
  R('tablones_blancos', ID.tablones_blancos, 4, [[ID.tronco, 1], [ID.nube, 1]]),
  R('piedra_lisa', ID.piedra_lisa, 2, [[ID.piedra, 2]]),
  R('ladrillo_rosa', ID.ladrillo_rosa, 4, [[ID.piedra, 2], [ID.flor_rosa, 1]]),
  R('ladrillo_celeste', ID.ladrillo_celeste, 4, [[ID.piedra, 2], [ID.flor_celeste, 1]]),
  R('ladrillo_crema', ID.ladrillo_crema, 4, [[ID.piedra, 2], [ID.arena, 1]]),
  R('ladrillo_menta', ID.ladrillo_menta, 4, [[ID.piedra, 2], [ID.hojas, 1]], 'r:ladrillo_menta'),
  R('ladrillo_lavanda', ID.ladrillo_lavanda, 4, [[ID.piedra, 2], [ID.flor_celeste, 1], [ID.flor_rosa, 1]], 'r:ladrillo_lavanda'),
  R('vidrio', ID.vidrio, 2, [[ID.arena, 2]]),
  R('vidrio_rosa', ID.vidrio_rosa, 2, [[ID.arena, 2], [ID.flor_rosa, 1]], 'r:vidrio_rosa'),
  R('tejas', ID.tejas, 4, [[ID.tierra, 3]]),
  R('nube', ID.nube, 3, [[ID.arena, 1], [ID.flor_celeste, 1]]),
  R('lampara', ID.lampara, 1, [[ID.vidrio, 1], [ID.flor_amarilla, 1]]),
  R('lampara_estrella', ID.lampara_estrella, 2, [[ID.vidrio, 1], [ID.cristal_estelar, 1]], 'r:lampara_estrella'),
  R('algodon_rosa', ID.algodon_rosa, 3, [[ID.nube, 1], [ID.flor_rosa, 1]]),
  R('algodon_celeste', ID.algodon_celeste, 3, [[ID.nube, 1], [ID.flor_celeste, 1]]),
  R('algodon_amarillo', ID.algodon_amarillo, 3, [[ID.nube, 1], [ID.flor_amarilla, 1]], 'r:algodon_amarillo'),
  R('algodon_lavanda', ID.algodon_lavanda, 3, [[ID.nube, 1], [ID.flor_celeste, 1], [ID.flor_rosa, 1]], 'r:algodon_lavanda'),
  R('banca', ID.banca, 1, [[ID.tablones, 4]]),
  R('mesa', ID.mesa, 1, [[ID.tablones, 4]]),
  R('silla', ID.silla, 1, [[ID.tablones, 2], [ID.algodon_rosa, 1]]),
  R('letrero', ID.letrero, 1, [[ID.tablones, 2]]),
  R('maceta', ID.maceta, 1, [[ID.tierra, 2], [ID.flor_rosa, 1]]),
  R('cerca', ID.cerca, 2, [[ID.tablones_blancos, 2]]),
  R('alfombra', ID.alfombra, 1, [[ID.algodon_rosa, 2]]),
  R('cojin', ID.cojin, 2, [[ID.algodon_rosa, 1]]),
  R('sombrilla', ID.sombrilla, 1, [[ID.tablones, 1], [ID.algodon_rosa, 2]], 'r:sombrilla'),
  R('columpio', ID.columpio, 1, [[ID.tronco, 2], [ID.tablones, 2], [ID.algodon_celeste, 1]], 'r:columpio'),
  R('farol', ID.farol, 1, [[ID.piedra, 2], [ID.lampara, 1]], 'r:farol'),
  R('cama_mascota', ID.cama_mascota, 1, [[ID.algodon_celeste, 2]], 'r:cama_mascota'),
  R('estante', ID.estante, 1, [[ID.tablones, 6]], 'r:estante'),
  R('parrillita', ID.parrillita, 1, [[ID.piedra, 3], [ID.ladrillo_rosa, 1]], 'r:parrillita'),
  R('arco_flores', ID.arco_flores, 1, [[ID.hojas, 2], [ID.flor_rosa, 2], [ID.flor_amarilla, 1]], 'r:arco_flores'),
  R('peluche', ID.peluche, 1, [[ID.nube, 3]], 'r:peluche'),
  R('cama', ID.cama, 1, [[ID.tablones, 4], [ID.algodon_rosa, 3]], 'r:cama'),
  R('reloj', ID.reloj, 1, [[ID.piedra_lisa, 3]], 'r:reloj'),
  R('fuente', ID.fuente, 1, [[ID.piedra_lisa, 4], [ID.vidrio, 1]], 'r:fuente'),
  R('caramelo', ID.caramelo, 2, [[ID.miel, 1], [ID.flor_rosa, 1]], 'r:caramelo'),
  R('replica_corazon', ID.replica_corazon, 1, [[ID.tablones, 3]], 'r:replica_corazon'),
  // flores y antojos de Nayo
  R('rosa_roja', ID.rosa_roja, 1, [[ID.flor_rosa, 2]]),
  R('tulipan_rosa', ID.tulipan_rosa, 1, [[ID.flor_rosa, 1], [ID.hojas, 1]]),
  R('ramo_rosas', ID.ramo_rosas, 1, [[ID.rosa_roja, 3]]),
  R('ramo_tulipanes', ID.ramo_tulipanes, 1, [[ID.tulipan_rosa, 3]]),
  R('fettuccine', ID.fettuccine, 1, [[ID.nube, 1], [ID.flor_amarilla, 1]]),
  R('helado', ID.helado, 1, [[ID.nube, 1], [ID.tierra, 1]]),
  R('brownies', ID.brownies, 1, [[ID.tierra, 2], [ID.flor_amarilla, 1]]),
  R('chocolates', ID.chocolates, 1, [[ID.tierra, 1], [ID.flor_rosa, 1], [ID.tablones, 1]]),
  R('rollitos', ID.rollitos, 1, [[ID.arena, 1], [ID.flor_rosa, 1], [ID.nube, 1]]),
  R('frasco', ID.frasco, 1, [[ID.vidrio, 2], [ID.algodon_rosa, 1]]),
  R('mural_manitos', ID.mural_manitos, 1, [[ID.tablones, 3], [ID.ladrillo_celeste, 1], [ID.flor_amarilla, 1]]),
  R('cena', ID.cena, 1, [[ID.mesa, 1], [ID.lampara, 1], [ID.rosa_roja, 1]], 'r:cena'),
];

// ---------- Catálogo de la tienda ----------
// type: recipe | hat | glasses | bag | pet | color | emote
const I = (key, type, name, cost, level = 1, extra = {}) => ({ key, type, name, cost, level, ...extra });
export const SHOP = [
  I('r:sombrilla', 'recipe', 'Receta: Sombrilla', 25),
  I('r:cena', 'recipe', 'Receta: Cena romántica', 60, 2),
  I('r:columpio', 'recipe', 'Receta: Columpio', 45),
  I('r:farol', 'recipe', 'Receta: Farol', 30),
  I('r:cama_mascota', 'recipe', 'Receta: Camita de mascota', 25),
  I('r:estante', 'recipe', 'Receta: Estante', 30, 2),
  I('r:parrillita', 'recipe', 'Receta: Parrillita', 40, 2),
  I('r:arco_flores', 'recipe', 'Receta: Arco de flores', 50, 2),
  I('r:peluche', 'recipe', 'Receta: Peluche nube', 35, 2),
  I('r:cama', 'recipe', 'Receta: Cama doble', 60, 3),
  I('r:reloj', 'recipe', 'Receta: Reloj de sol', 45, 3),
  I('r:fuente', 'recipe', 'Receta: Fuentecita', 70, 4),
  I('r:ladrillo_menta', 'recipe', 'Receta: Ladrillo menta', 20),
  I('r:ladrillo_lavanda', 'recipe', 'Receta: Ladrillo lavanda', 20),
  I('r:vidrio_rosa', 'recipe', 'Receta: Vidrio rosa', 25, 2),
  I('r:algodon_amarillo', 'recipe', 'Receta: Algodón amarillo', 20),
  I('r:algodon_lavanda', 'recipe', 'Receta: Algodón lavanda', 20),
  I('r:lampara_estrella', 'recipe', 'Receta: Lámpara estrella', 40, 3),
  I('r:caramelo', 'recipe', 'Receta: Bloque de caramelo', 30, 3),
  I('hat:gorro', 'hat', 'Gorrito con pompón', 30),
  I('hat:flores', 'hat', 'Corona de flores', 40),
  I('hat:orejitas', 'hat', 'Orejitas', 45, 2),
  I('hat:chef', 'hat', 'Gorro de chef', 50, 2),
  I('hat:sombrero', 'hat', 'Sombrero de sol', 45, 2),
  I('hat:nube', 'hat', 'Gorro nube', 60, 3),
  I('hat:corona', 'hat', 'Coronita', 90, 5),
  I('glasses:redondos', 'glasses', 'Lentes redondos', 25),
  I('glasses:corazon', 'glasses', 'Lentes de corazón', 45, 2),
  I('glasses:sol', 'glasses', 'Lentes de sol', 35),
  I('glasses:estrella', 'glasses', 'Lentes estrella', 55, 3),
  I('bag:mochila', 'bag', 'Mochila', 25),
  I('bag:estrella', 'bag', 'Mochila estrella', 50, 2),
  I('bag:conejito', 'bag', 'Mochila conejito', 55, 3),
  I('bag:alitas', 'bag', 'Alitas', 80, 4),
  // clóset
  I('top:top', 'top', 'Top corto', 35, 1, { icon: '🎽' }),
  I('top:hoodie', 'top', 'Hoodie', 35, 1, { icon: '🧥' }),
  I('top:polo', 'top', 'Camisa polo', 30, 1, { icon: '👕' }),
  I('top:vestido', 'top', 'Vestido', 45, 1, { icon: '👗' }),
  I('top:bodysuit', 'top', 'Bodysuit', 40, 2, { icon: '🩱' }),
  I('top:formal', 'top', 'Camisa formal', 40, 2, { icon: '👔' }),
  I('top:vestido_tirantes', 'top', 'Vestido de tirantes', 50, 2, { icon: '👗' }),
  I('top:blazer', 'top', 'Saco elegante', 70, 3, { icon: '🧥' }),
  I('top:vestido_largo', 'top', 'Vestido de gala', 90, 4, { icon: '👗' }),
  I('bottom:shorts', 'bottom', 'Shorts', 25, 1, { icon: '🩳' }),
  I('bottom:falda', 'bottom', 'Falda', 30, 1, { icon: '👗' }),
  I('bottom:vestir', 'bottom', 'Pantalón de vestir', 35, 2, { icon: '👖' }),
  I('bottom:falda_larga', 'bottom', 'Falda larga', 45, 2, { icon: '👗' }),
  I('feet:zuecos', 'feet', 'Zuecos de hoyitos', 40, 1, { icon: '🩴' }),
  I('feet:balerinas', 'feet', 'Balerinas', 35, 1, { icon: '🩰' }),
  I('feet:zapatos', 'feet', 'Zapatos de vestir', 40, 2, { icon: '👞' }),
  I('feet:botines', 'feet', 'Botines', 45, 2, { icon: '🥾' }),
  I('feet:tacones', 'feet', 'Tacones', 55, 3, { icon: '👠' }),
  I('neck:corbata', 'neck', 'Corbata', 30, 1, { icon: '👔' }),
  I('neck:monito', 'neck', 'Corbata de moño', 30, 1, { icon: '🎀' }),
  I('neck:mascada', 'neck', 'Mascada', 35, 1, { icon: '🧣' }),
  I('neck:cadena', 'neck', 'Cadenita con corazón', 45, 2, { icon: '💛' }),
  I('neck:perlas', 'neck', 'Collar de perlas', 50, 2, { icon: '📿' }),
  I('hat:diadema', 'hat', 'Diadema', 20, 1, { icon: '🎀' }),
  I('hat:liston', 'hat', 'Moño de listón', 30, 1, { icon: '🎀' }),
  I('hat:boina', 'hat', 'Boina', 40, 2, { icon: '🧢' }),
  I('hat:diadema_perlas', 'hat', 'Diadema de perlas', 45, 2, { icon: '👑' }),
  I('bag:cruzada', 'bag', 'Bolsa cruzada', 40, 1, { icon: '👜' }),
  I('bag:bolsa', 'bag', 'Bolsa de mano', 50, 2, { icon: '👛' }),
  I('color:champan', 'color', 'Color champán', 15, 1, { hex: '#f3e2c7' }),
  I('color:rosapalo', 'color', 'Color rosa palo', 15, 1, { hex: '#e8b4b8' }),
  I('color:vino', 'color', 'Color vino', 20, 2, { hex: '#7a2a3a' }),
  I('color:esmeralda', 'color', 'Color esmeralda', 20, 2, { hex: '#2f8f6f' }),
  I('pet:gatito', 'pet', 'Mascota: Gatito', 60, 2),
  I('pet:conejito', 'pet', 'Mascota: Conejito', 60, 2),
  I('pet:pollito', 'pet', 'Mascota: Pollito', 60, 3),
  I('color:durazno', 'color', 'Color durazno', 15, 1, { hex: '#ffc9a8' }),
  I('color:cielo', 'color', 'Color cielo profundo', 15, 1, { hex: '#7fb8ff' }),
  I('color:uva', 'color', 'Color uva', 15, 2, { hex: '#a98cf0' }),
  I('color:sandia', 'color', 'Color sandía', 15, 2, { hex: '#ff8fa0' }),
  I('color:pistache', 'color', 'Color pistache', 15, 2, { hex: '#bde6a0' }),
  I('color:noche', 'color', 'Color noche', 20, 3, { hex: '#5d5a9e' }),
  I('color:oro', 'color', 'Color oro suave', 25, 4, { hex: '#f2cf6b' }),
  I('emote:baile', 'emote', 'Emote: Bailecito', 30),
  I('emote:risa', 'emote', 'Emote: Risa', 20),
  I('emote:dormir', 'emote', 'Emote: Siestita', 20, 2),
  I('emote:celebrar', 'emote', 'Emote: ¡Celebrar!', 30, 2),
];
export const FREE = new Set(['top:blusa', 'top:manitos', 'bottom:jeans', 'feet:tenis', 'hat:gorra', 'hat:mono', 'pet:perrito', 'pet:poodle', 'pet:poodle_ondulado', 'pet:yorki', 'glasses:rectangulares', 'emote:saludo', 'emote:corazon', 'emote:abrazo', 'emote:chocala', 'emote:sentarse']);

export const BASE_COLORS = ['#ffffff', '#ffb3c7', '#ff9ec4', '#9fd0ff', '#cdb8f5', '#a8ecd0', '#ffe27a', '#ffd99e', '#8b9ad6', '#3f5f9e', '#26345e', '#e0414f', '#f2a7a7', '#c9a27e', '#5a4668', '#3d2a24', '#25232b', '#5b7db1', '#34507e', '#9a98a6', '#d9c4a5'];
export const SKIN_COLORS = ['#fff4ee', '#fff0e4', '#f6d6bd', '#ffe2cc', '#ffd9bf', '#f2c4a0', '#d9a37e', '#b87d58', '#8f5a3c', '#6b4129'];
export const HAIR_COLORS = ['#17151b', '#3d2a24', '#4a3328', '#6b4434', '#8a5a3c', '#c98d5b', '#f2d08a', '#ffb3c7', '#b9a2f0', '#9fd0ff', '#5a4668'];

export function isUnlocked(data, key) {
  return FREE.has(key) || !!data.unlocks[key];
}

export const EMOTES = [
  { key: 'saludo', icon: '👋', name: 'Hola' },
  { key: 'corazon', icon: '💗', name: 'Corazón' },
  { key: 'abrazo', icon: '🤗', name: 'Abrazo' },
  { key: 'chocala', icon: '🙌', name: 'Chócala' },
  { key: 'sentarse', icon: '🪑', name: 'Sentarse' },
  { key: 'baile', icon: '💃', name: 'Baile' },
  { key: 'risa', icon: '😆', name: 'Risa' },
  { key: 'dormir', icon: '😴', name: 'Siesta' },
  { key: 'celebrar', icon: '🎉', name: 'Celebrar' },
];

// ---------- Misiones ----------
const DAILY_POOL = [
  { id: 'colocar', k: 'placed', n: 30, text: 'Coloca 30 bloques', stars: 15 },
  { id: 'romper', k: 'broken', n: 25, text: 'Rompe 25 bloques', stars: 15 },
  { id: 'flores', k: 'flowers', n: 5, text: 'Recoge 5 flores', stars: 15 },
  { id: 'troncos', k: 'logs', n: 6, text: 'Tala 6 troncos', stars: 15 },
  { id: 'piedras', k: 'stones', n: 10, text: 'Mina 10 piedras', stars: 15 },
  { id: 'padel', k: 'padelGames', n: 1, text: 'Jueguen un partido de pádel', stars: 20 },
  { id: 'padelpts', k: 'padelPoints', n: 12, text: 'Ganen 12 puntos de pádel', stars: 25 },
  { id: 'asado', k: 'asadoServed', n: 8, text: 'Sirvan 8 pedidos en el asado', stars: 20 },
  { id: 'esconde', k: 'hidePlays', n: 1, text: 'Jueguen a las escondidas', stars: 20 },
  { id: 'emotes', k: 'emotesTogether', n: 3, text: 'Hagan 3 emotes juntos', stars: 15 },
  { id: 'banca', k: 'sitTogether', n: 1, text: 'Siéntense juntos en algún lado', stars: 15 },
  { id: 'nota', k: 'notes', n: 1, text: 'Deja una notita en el buzón', stars: 10 },
  { id: 'expe', k: 'expeditions', n: 1, text: 'Visiten una isla de expedición', stars: 20 },
  { id: 'cofres', k: 'chests', n: 2, text: 'Abran 2 cofres', stars: 20 },
  { id: 'muebles', k: 'furniture', n: 3, text: 'Coloca 3 muebles', stars: 15 },
  { id: 'taller', k: 'crafted', n: 5, text: 'Fabrica 5 cosas en el taller', stars: 15 },
  { id: 'foto', k: 'photos', n: 1, text: 'Tómense una foto', stars: 10 },
  { id: 'karts', k: 'kartRaces', n: 1, text: 'Jueguen una carrera de carritos', stars: 20 },
];
const WEEKLY_POOL = [
  { id: 'w_noches', k: 'nightsDefended', n: 2, text: 'Defiendan 2 noches de Gruñones', stars: 90 },
  { id: 'w_padel', k: 'padelWins', n: 3, text: 'Ganen 3 partidos de pádel', stars: 90 },
  { id: 'w_asado', k: 'asadoServed', n: 40, text: 'Sirvan 40 pedidos de asado', stars: 90 },
  { id: 'w_constru', k: 'placed', n: 300, text: 'Coloquen 300 bloques', stars: 80 },
  { id: 'w_expe', k: 'expeditions', n: 3, text: 'Exploren 3 islas de expedición', stars: 90 },
  { id: 'w_cofres', k: 'chests', n: 8, text: 'Abran 8 cofres', stars: 80 },
  { id: 'w_esconde', k: 'hideFound', n: 3, text: 'Encuéntrense 3 veces en escondidas', stars: 90 },
  { id: 'w_karts', k: 'kartWins', n: 3, text: 'Ganen 3 carreras de carritos', stars: 90 },
];

export function questsFor(date = new Date()) {
  const dk = dayKey(date), wk = weekKey(date);
  const r = mulberry32(hashStr('dia' + dk));
  const pool = [...DAILY_POOL];
  const daily = [];
  while (daily.length < 3) daily.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const rw = mulberry32(hashStr('semana' + wk));
  const weekly = WEEKLY_POOL[Math.floor(rw() * WEEKLY_POOL.length)];
  return { day: dk, week: wk, daily, weekly };
}

export function questProgress(data, q, kind) {
  const base = kind === 'w' ? data.quests.wbase : data.quests.dbase;
  const cur = (data.stats[q.k] || 0) - (base[q.k] || 0);
  return Math.max(0, Math.min(q.n, cur));
}

// ---------- Logros ----------
const A = (id, name, desc, test, stars = 20) => ({ id, name, desc, test, stars });
const S = (d, k) => d.stats[k] || 0;
export const ACHIEVEMENTS = [
  A('primer_bloque', 'Primer bloquecito', 'Coloca tu primer bloque', (d) => S(d, 'placed') >= 1, 5),
  A('constructores', 'Constructores', 'Coloquen 500 bloques', (d) => S(d, 'placed') >= 500, 50),
  A('arquitectos', 'Arquitectos de nubes', 'Coloquen 3000 bloques', (d) => S(d, 'placed') >= 3000, 150),
  A('leñadores', 'Leñadores tiernos', 'Talen 50 troncos', (d) => S(d, 'logs') >= 50, 40),
  A('jardineros', 'Jardineros', 'Recojan 40 flores', (d) => S(d, 'flowers') >= 40, 40),
  A('decoradores', 'Decoradores', 'Coloquen 20 muebles', (d) => S(d, 'furniture') >= 20, 50),
  A('primer_saque', 'Primer saque', 'Jueguen su primer partido de pádel', (d) => S(d, 'padelGames') >= 1, 15),
  A('campeones', 'Campeones de pádel', 'Ganen 10 partidos', (d) => S(d, 'padelWins') >= 10, 80),
  A('pared_magica', 'Pared mágica', 'Ganen 50 puntos tras un rebote en el vidrio', (d) => S(d, 'padelWallPoints') >= 50, 60),
  A('parrilleros', 'Parrilleros', 'Sirvan 50 pedidos', (d) => S(d, 'asadoServed') >= 50, 50),
  A('punto_exacto', 'En su punto', 'Logren 30 cocciones perfectas', (d) => S(d, 'asadoPerfect') >= 30, 50),
  A('asado_1000', 'Asado legendario', 'Hagan 600 puntos en un asado', (d) => (d.records.asado || 0) >= 600, 80),
  A('guardianes', 'Guardianes de la isla', 'Defiendan su primera noche', (d) => S(d, 'nightsDefended') >= 1, 30),
  A('noche_10', 'Noches tranquilas', 'Defiendan 10 noches', (d) => S(d, 'nightsDefended') >= 10, 120),
  A('burbujeros', 'Burbujeros', 'Conviertan 100 Gruñones en destellos', (d) => S(d, 'grunones') >= 100, 60),
  A('rescate', 'Te tengo', 'Levanten a su pareja mareada 5 veces', (d) => S(d, 'revives') >= 5, 40),
  A('detectives', 'Detectives', 'Encuéntrense 5 veces en escondidas', (d) => S(d, 'hideFound') >= 5, 50),
  A('exploradores', 'Exploradores', 'Visiten 5 islas de expedición', (d) => S(d, 'expeditions') >= 5, 60),
  A('tesoros', 'Cazatesoros', 'Abran 20 cofres', (d) => S(d, 'chests') >= 20, 60),
  A('fugaces', 'Deseos fugaces', 'Atrapen 30 estrellas fugaces', (d) => S(d, 'picked') >= 30, 40),
  A('cartero', 'Cartitas', 'Dejen 10 notas en el buzón', (d) => S(d, 'notes') >= 10, 30),
  A('apapacho', 'Apapacho', 'Dense 10 abrazos', (d) => S(d, 'hugs') >= 10, 40),
  A('racha_3', 'Racha de 3', 'Jueguen juntos 3 días seguidos', (d) => (d.streak.best || 0) >= 3, 40),
  A('racha_7', 'Una semanita', 'Jueguen juntos 7 días seguidos', (d) => (d.streak.best || 0) >= 7, 100),
  A('misiones', 'Cumplidores', 'Completen 20 misiones', (d) => S(d, 'quests') >= 20, 60),
  A('fotografos', 'Recuerditos', 'Tomen 5 fotos', (d) => S(d, 'photos') >= 5, 25),
];

// ---------- Álbum ----------
export const ALBUM_SECTIONS = [
  { key: 'bloques', name: 'Bloques', entries: BLOCKS.filter((b) => b && b.id && b.pass !== 'water' && b.key !== 'replica_corazon').map((b) => ({ id: 'b:' + b.id, name: b.name, blockId: b.id })) },
  {
    key: 'momentos',
    name: 'Momentos',
    entries: [
      { id: 'ev:arcoiris', name: 'Arcoíris', icon: '🌈' },
      { id: 'ev:fugaces', name: 'Lluvia de estrellas', icon: '🌠' },
      { id: 'ev:comerciante', name: 'Comerciante visitante', icon: '🛒' },
      { id: 'ev:noche', name: 'Noche de defensa', icon: '🌙' },
      { id: 'mg:padel', name: 'Primer partido', icon: '🎾' },
      { id: 'mg:padel_win', name: 'Primera victoria', icon: '🏆' },
      { id: 'mg:asado', name: 'Primer asado', icon: '🍖' },
      { id: 'mg:asado_300', name: 'Asado de 300', icon: '🔥' },
      { id: 'mg:escondidas', name: 'Primeras escondidas', icon: '👀' },
      { id: 'mg:expedicion', name: 'Primera expedición', icon: '🧭' },
      { id: 'mg:parkour', name: 'Cima del parkour', icon: '⛰️' },
      { id: 'mg:carrera', name: 'Carrera de nubes', icon: '☁️' },
      { id: 'mg:karts', name: 'Carrera de carritos', icon: '🏎️' },
      { id: 'mg:karts_win', name: 'Primer lugar en carritos', icon: '🏆' },
      { id: 'pa:abrazo', name: 'Primer abrazo', icon: '🤗' },
      { id: 'pa:chocala', name: 'Primer chócala', icon: '🙌' },
      { id: 'pa:banca', name: 'Juntitos en la banca', icon: '🪑' },
      { id: 'pa:racha', name: 'Racha de 3 días', icon: '🔥' },
      { id: 'cel:nuestro_dia', name: 'Nuestro día', icon: '💛' },
      { id: 'cel:cumple_nayo', name: 'Cumpleaños de Nayo', icon: '🎂' },
      { id: 'cel:cumple_sheggy', name: 'Cumpleaños de Sheggy', icon: '🎂' },
      { id: 'cel:primer_beso', name: 'Aniversario del primer beso', icon: '💋' },
      { id: 'cel:mesiversario', name: 'Mesiversario', icon: '💗' },
      { id: 'cel:cien_dias', name: '100 días más', icon: '💯' },
    ],
  },
];

export function catalogItem(key) {
  return SHOP.find((s) => s.key === key);
}

export { dayKey, weekKey };
