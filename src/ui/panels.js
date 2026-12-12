// Ventanas del juego: inventario y taller, tienda, misiones, álbum, logros,
// personalizar, buzón, sala, ajustes y respaldo.
import { h, downloadBlob } from '../core/util.js';
import { BLOCKS, ID } from '../../shared/blocks.js';
import * as store from '../core/storage.js';
import { createWorld } from '../../shared/state.js';
import {
  RECIPES, SHOP, isUnlocked, levelFromXp, levelProgress, questsFor, questProgress, ACHIEVEMENTS, ALBUM_SECTIONS,
  BASE_COLORS, SKIN_COLORS, HAIR_COLORS, catalogItem,
} from '../game/progression.js';
import { HAIR_STYLES, HATS, GLASSES, BAGS, EARRINGS, PATTERNS } from '../player/avatar.js';
import { PET_KINDS } from '../player/pet.js';
import { TOPS, BOTTOMS, FOOTWEAR, NECKS, isDress } from '../player/outfit.js';
import { MODES } from '../minigames/registry.js';
import { loveLine } from '../game/love.js';
import { STATIONS } from '../../shared/constants.js';

const CAT_NAMES = { natural: 'Naturaleza', construccion: 'Construcción', deco: 'Luces', mueble: 'Muebles', especial: 'Especiales' };

function itemCard(island, id, { count = null, sel = false, onclick, locked = false, price = null, extra = null } = {}) {
  const b = BLOCKS[id];
  return h('div', { class: `item ${sel ? 'sel' : ''} ${locked ? 'locked' : ''}`, onclick },
    h('img', { src: island.iconFor(id), alt: '' }),
    h('div', {}, b ? b.name : '?'),
    count !== null ? h('span', { class: 'count' }, String(count)) : null,
    price !== null ? h('div', { class: 'price' }, `⭐ ${price}`) : null,
    extra
  );
}

export function menuPanel(island) {
  const g = island.game;
  const m = g.ui.modal({
    title: 'Menú',
    narrow: false,
    render: (body) => {
      const grid = h('div', { class: 'menu-grid', style: { margin: '0 auto', gridTemplateColumns: 'repeat(5, 1fr)' } });
      const b = (icon, label, fn, cls = '') => grid.appendChild(h('button', { class: `btn ${cls}`, style: { flexDirection: 'column', minHeight: '74px', fontSize: '14px', padding: '8px 6px' }, onclick: () => { m.close(); fn(); } }, h('span', { style: { fontSize: '26px' } }, icon), label));
      b('🎒', 'Inventario y Taller', () => island.openPanel('inventario'), 'pink');
      b('🛍️', 'Tienda', () => island.openPanel('tienda'), 'yellow');
      b('📜', 'Misiones', () => island.openPanel('misiones'), 'sky');
      b('📖', 'Álbum', () => island.openPanel('album'), 'lav');
      b('🏆', 'Logros', () => island.openPanel('logros'), 'mint');
      b('👗', 'Personalizar', () => island.openPanel('personalizar'), 'pink');
      b('🗺️', 'Guía de la isla', () => island.openPanel('guia'), 'mint');
      b('💞', 'Sala y pareja', () => island.showRoomCode(), 'sky');
      b('⚙️', 'Ajustes', () => settingsPanel(g));
      b('🏠', 'Salir al inicio', async () => {
        if (await g.ui.confirm('Tu isla queda guardada en este teléfono.', { title: '¿Salir al inicio?', yes: 'Salir' })) g.leaveToMenu();
      });
      body.appendChild(grid);
      const d = g.world.data;
      const lp = levelProgress(d.islandXp);
      const mine = levelProgress(g.profile.xp);
      body.appendChild(h('p', { class: 'muted center', style: { marginTop: '12px' } },
        `Isla nivel ${lp.lv} · ${g.profile.name} nivel ${mine.lv} · Racha juntos: ${d.streak.count} día${d.streak.count === 1 ? '' : 's'} 🔥`));
      const love = loveLine();
      if (love) body.appendChild(h('p', { class: 'center', style: { margin: '4px 0 0', fontSize: '15px', fontWeight: '800', color: '#e0567f' } }, love));
    },
  });
}

// Guía: qué hay en la isla y un atajo para llegar a cada lugar.
const GUIDE = [
  { key: 'padel', icon: '🎾', name: 'Pádel', desc: 'Cancha con paredes de vidrio. 1 vs 1 o juntos contra bots.' },
  { key: 'asado', icon: '🍖', name: 'Asado', desc: 'Pedidos mexicanos y hondureños: ¡que no se queme nada!' },
  { key: 'escondidas', icon: '👀', name: 'Escondidas', desc: 'Disfrázate de mueble o busca con dron y cámaras.' },
  { key: 'carrera', icon: '☁️', name: 'Carrera de nubes', desc: 'Saltos sobre nubes de algodón contra el reloj.' },
  { key: 'karts', icon: '🏎️', name: 'Carrera de carritos', desc: 'Derrapes, turbos y cajitas sorpresa contra Odi, Teo, Chuy y sus amigos.' },
  { key: 'portal', icon: '🧭', name: 'Expediciones', desc: 'Islas nuevas con cofres, cristales y una cumbre.' },
  { key: 'campana', icon: '🔔', name: 'Noche de defensa', desc: 'De noche, toquen la campanita para que lleguen los Gruñones.' },
  { key: 'lucero', icon: '✨', name: 'Lucero de la isla', desc: 'El corazón de la isla. Aquí se ve su nivel.' },
  { key: 'buzon', icon: '💌', name: 'Buzón', desc: 'Déjense notas: el otro las ve al entrar.' },
];

export function guidePanel(island) {
  const g = island.game;
  const m = g.ui.modal({
    title: '🗺️ Guía de la isla',
    render: (body) => {
      const list = h('div', { class: 'list' });
      for (const it of GUIDE) {
        const info = MODES[it.key === 'portal' ? 'expedicion' : it.key]?.info;
        const rec = info?.recordText?.(g.world.data) || '';
        list.appendChild(h('div', { class: 'row' },
          h('div', { style: { fontSize: '28px', width: '40px', textAlign: 'center' } }, it.icon),
          h('div', { class: 'grow' }, h('div', { class: 't1' }, it.name), h('div', { class: 't2' }, it.desc), rec ? h('div', { class: 't2', style: { color: 'var(--pink-d)' } }, rec) : null),
          h('button', { class: 'btn tiny sky', onclick: () => { m.close(); island.travelTo(it.key); } }, '🚶 Llevarme')
        ));
      }
      body.appendChild(list);
    },
  });
}

export function inventoryPanel(island, tab = 'inventario') {
  const g = island.game;
  const p = g.profile;
  const m = g.ui.modal({
    title: 'Inventario y Taller',
    tabs: [{ key: 'inventario', label: '🎒 Inventario' }, { key: 'taller', label: '🔨 Taller' }],
    tab,
    render: (body, t) => {
      if (t === 'inventario') {
        body.appendChild(h('p', { class: 'muted', style: { margin: '0 0 8px' } }, `Toca un objeto para ponerlo en la casilla ${island.sel + 1} de tu barra.`));
        const ids = Object.keys(p.inv).map(Number).filter((id) => p.inv[id] > 0 && BLOCKS[id]);
        if (!ids.length) body.appendChild(h('p', { class: 'center' }, 'Tu mochila está vacía. ¡Rompe bloques para juntar materiales!'));
        const groups = {};
        for (const id of ids) (groups[BLOCKS[id].cat] ||= []).push(id);
        const hand = h('div', { class: 'grid-items' },
          h('div', { class: `item ${p.hotbar[island.sel] === 0 ? 'sel' : ''}`, onclick: () => { island.assignSlot(0); m.refresh(); } },
            h('div', { class: 'icon' }, '✋'), h('div', {}, 'Mano (romper)'))
        );
        body.appendChild(hand);
        for (const cat of Object.keys(CAT_NAMES)) {
          if (!groups[cat]) continue;
          body.appendChild(h('h3', { class: 'section-title' }, CAT_NAMES[cat]));
          const grid = h('div', { class: 'grid-items' });
          for (const id of groups[cat].sort((a, b) => a - b)) {
            grid.appendChild(itemCard(island, id, { count: p.inv[id], sel: p.hotbar[island.sel] === id, onclick: () => { island.assignSlot(id); g.audio.sfx('ui'); m.refresh(); } }));
          }
          body.appendChild(grid);
        }
      } else {
        const d = g.world.data;
        body.appendChild(h('p', { class: 'muted', style: { margin: '0 0 8px' } }, 'Recetas sencillas: junta materiales y fabrica. Desbloquea más en la Tienda 🛍️'));
        const list = h('div', { class: 'list' });
        for (const r of RECIPES) {
          const unlocked = !r.lock || isUnlocked(d, r.lock);
          if (r.lock === 'r:replica_corazon' && !(unlocked && p.seen?.heart)) continue; // secreto: solo quien lo encontró
          const can = unlocked && r.need.every(([id, n]) => (p.inv[id] || 0) >= n);
          const needTxt = r.need.map(([id, n]) => `${n}× ${BLOCKS[id].name} (${p.inv[id] || 0})`).join(' + ');
          list.appendChild(
            h('div', { class: 'row', style: unlocked ? {} : { opacity: 0.55 } },
              h('img', { src: island.iconFor(r.out), style: { width: '44px', height: '44px' } }),
              h('div', { class: 'grow' }, h('div', { class: 't1' }, `${r.n}× ${BLOCKS[r.out].name}`), h('div', { class: 't2' }, unlocked ? needTxt : '🔒 Se desbloquea en la tienda')),
              unlocked
                ? h('button', { class: `btn small ${can ? 'mint' : ''}`, disabled: !can, onclick: () => { island.craft(r); m.refresh(); } }, 'Fabricar')
                : null
            )
          );
        }
        body.appendChild(list);
      }
    },
  });
  return m;
}

function shopIcon(item) {
  const icons = { recipe: '📜', hat: '🎩', glasses: '👓', bag: '🎒', pet: '🐾', color: '🎨', emote: '💃' };
  return item.icon || icons[item.type] || '⭐';
}

export function shopPanel(island, items = null, title = 'Tienda de la isla') {
  const g = island.game;
  const m = g.ui.modal({
    title,
    tabs: items ? null : [
      { key: 'recipe', label: '📜 Recetas' },
      { key: 'ropa', label: '👗 Ropa' },
      { key: 'acc', label: '💍 Accesorios' },
      { key: 'pet', label: '🐾 Mascotas' },
      { key: 'otros', label: '🎨 Colores y emotes' },
    ],
    render: (body, tab) => {
      const d = g.world.data;
      const lv = levelFromXp(d.islandXp);
      body.appendChild(h('div', { class: 'row', style: { marginBottom: '10px' } }, h('div', { class: 'grow t1' }, `Tienes ⭐ ${d.stars} estrellitas`), h('span', { class: 'pill' }, `Isla nivel ${lv}`)));
      let list = items || SHOP.filter((s) => {
        if (tab === 'recipe') return s.type === 'recipe';
        if (tab === 'ropa') return ['top', 'bottom', 'feet'].includes(s.type);
        if (tab === 'acc') return ['hat', 'glasses', 'bag', 'neck'].includes(s.type);
        if (tab === 'pet') return s.type === 'pet';
        return s.type === 'color' || s.type === 'emote';
      });
      const grid = h('div', { class: 'grid-items', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' } });
      for (const it of list) {
        const owned = it.bundle ? false : isUnlocked(d, it.key);
        const lockedLv = (it.level || 1) > lv;
        const cost = it.cost;
        grid.appendChild(
          h('div', { class: `item ${lockedLv ? 'locked' : ''}`, style: { minHeight: '150px' } },
            it.type === 'color' ? h('div', { class: 'swatch', style: { background: it.hex, width: '48px', height: '48px' } }) : it.blockId ? h('img', { src: island.iconFor(it.blockId) }) : h('div', { class: 'icon' }, shopIcon(it)),
            h('div', { style: { fontSize: '13px' } }, it.name),
            owned
              ? h('div', { class: 'pill', style: { background: '#d9f7e8', color: '#2f8f5f' } }, '✓ Tuyo')
              : lockedLv
                ? h('div', { class: 't2 muted' }, `🔒 Isla nivel ${it.level}`)
                : h('button', { class: 'btn tiny yellow', disabled: d.stars < cost, onclick: () => island.buy(it, () => m.refresh()) }, `⭐ ${cost}`)
          )
        );
      }
      body.appendChild(grid);
    },
  });
  return m;
}

export function questsPanel(island) {
  const g = island.game;
  g.ui.modal({
    title: 'Misiones',
    narrow: false,
    render: (body) => {
      const d = g.world.data;
      const q = questsFor();
      const synced = d.quests.day === q.day;
      body.appendChild(h('p', { class: 'muted', style: { margin: '0 0 8px' } }, 'Las mismas para los dos. ¡Cuentan las cosas que hagan juntos!'));
      const row = (x, kind) => {
        const prog = synced || kind === 'w' ? questProgress(d, x, kind) : 0;
        const claimed = (kind === 'w' ? d.quests.wclaimed : d.quests.dclaimed)[x.id];
        const done = prog >= x.n;
        return h('div', { class: 'row' },
          h('div', { style: { fontSize: '28px' } }, claimed ? '✅' : done ? '🎁' : kind === 'w' ? '🌟' : '📜'),
          h('div', { class: 'grow' }, h('div', { class: 't1' }, x.text), h('div', { class: 'bar' }, h('div', { style: { width: `${(prog / x.n) * 100}%` } })), h('div', { class: 't2' }, `${prog}/${x.n} · ⭐ ${x.stars}`)),
          claimed ? null : h('button', { class: `btn small ${done ? 'yellow' : ''}`, disabled: !done, onclick: () => { island.claimQuest(x, kind); setTimeout(() => body.isConnected && body.parentElement && g.ui.modals.at(-1)?.refresh(), 250); } }, done ? '¡Cobrar!' : 'En curso')
        );
      };
      body.appendChild(h('h3', { class: 'section-title' }, 'De hoy'));
      const l = h('div', { class: 'list' });
      for (const x of q.daily) l.appendChild(row(x, 'd'));
      body.appendChild(l);
      body.appendChild(h('h3', { class: 'section-title' }, 'De la semana'));
      body.appendChild(h('div', { class: 'list' }, row(q.weekly, 'w')));
    },
  });
}

export function albumPanel(island) {
  const g = island.game;
  const sections = [...ALBUM_SECTIONS];
  const d = g.world.data;
  const tabs = sections.map((s) => ({ key: s.key, label: s.name }));
  // la pieza especial solo se ve en el teléfono de quien ya la descubrió
  if (g.profile.seen?.heart) tabs.unshift({ key: 'especial', label: '💛 Especial' });
  g.ui.modal({
    title: 'Álbum de colección',
    tabs,
    render: (body, tab) => {
      const dd = g.world.data;
      if (tab === 'especial') {
        const at = new Date(dd.album['especial:corazon'] || g.profile.seen.heart);
        body.appendChild(
          h('div', { class: 'card center', style: { background: 'linear-gradient(#fff6e8,#ffe9d6)' } },
            h('div', { style: { fontSize: '64px' } }, '🤎'),
            h('h2', { style: { margin: '6px 0', color: '#a0643a' } }, 'Corazón de madera'),
            h('p', { style: { fontSize: '26px', margin: '4px 0', color: '#7a4526' } }, '15 de julio'),
            h('p', { class: 'muted' }, `Encontrado el ${at.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}`),
            dd.heart.together ? h('p', {}, '💞 Lo vieron juntos') : null,
            h('p', { class: 'muted', style: { fontSize: '13px' } }, 'Algo hecho con cariño, para siempre en su isla.')
          )
        );
        return;
      }
      const sec = sections.find((s) => s.key === tab);
      const got = sec.entries.filter((e) => dd.album[e.id]).length;
      body.appendChild(h('p', { class: 'muted', style: { margin: '0 0 8px' } }, `${got} de ${sec.entries.length} descubiertos`));
      const grid = h('div', { class: 'grid-items' });
      for (const e of sec.entries) {
        const has = !!dd.album[e.id];
        grid.appendChild(
          h('div', { class: `item ${has ? '' : 'locked'}` },
            e.blockId ? h('img', { src: island.iconFor(e.blockId), style: has ? {} : { filter: 'grayscale(1) brightness(1.4)' } }) : h('div', { class: 'icon' }, has ? e.icon : '❔'),
            h('div', {}, has ? e.name : '???')
          )
        );
      }
      body.appendChild(grid);
    },
  });
}

export function achievementsPanel(island) {
  const g = island.game;
  g.ui.modal({
    title: 'Logros',
    render: (body) => {
      const d = g.world.data;
      const got = ACHIEVEMENTS.filter((a) => d.ach[a.id]).length;
      body.appendChild(h('p', { class: 'muted', style: { margin: '0 0 8px' } }, `${got} de ${ACHIEVEMENTS.length} logros`));
      const list = h('div', { class: 'list' });
      for (const a of ACHIEVEMENTS) {
        const has = !!d.ach[a.id];
        list.appendChild(h('div', { class: 'row', style: has ? {} : { opacity: 0.6 } }, h('div', { style: { fontSize: '28px' } }, has ? '🏆' : '🔒'), h('div', { class: 'grow' }, h('div', { class: 't1' }, a.name), h('div', { class: 't2' }, a.desc)), h('span', { class: 'pill' }, `⭐ ${a.stars}`)));
      }
      body.appendChild(list);
    },
  });
}

function swatches(colors, current, onPick, d) {
  const row = h('div', { class: 'swatches' });
  for (const c of colors) row.appendChild(h('button', { class: `swatch ${c === current ? 'sel' : ''}`, style: { background: c }, onclick: () => onPick(c) }));
  // colores especiales comprados
  for (const it of SHOP.filter((s) => s.type === 'color' && isUnlocked(d, s.key))) {
    row.appendChild(h('button', { class: `swatch ${it.hex === current ? 'sel' : ''}`, style: { background: it.hex }, onclick: () => onPick(it.hex) }));
  }
  return row;
}

function choiceRow(options, current, onPick, unlockedFn) {
  const row = h('div', { class: 'menu-row', style: { justifyContent: 'flex-start' } });
  for (const [k, name] of Object.entries(options)) {
    const ok = unlockedFn ? unlockedFn(k) : true;
    row.appendChild(h('button', { class: `btn tiny ${k === current ? 'pink' : ''}`, style: ok ? {} : { opacity: 0.45 }, onclick: () => (ok ? onPick(k) : null) }, ok ? name : `🔒 ${name}`));
  }
  return row;
}

export function customizePanel(island) {
  const g = island.game;
  const p = g.profile;
  island.portrait(true);
  const m = g.ui.modal({
    title: 'Personalizar',
    tabs: [{ key: 'avatar', label: '🧸 Avatar' }, { key: 'ropa', label: '👗 Ropa' }, { key: 'acc', label: '💍 Accesorios' }, { key: 'mascota', label: '🐾 Mascota' }],
    onClose: () => {
      island.portrait(false);
      g.saveProfile();
      g.session.updateProfile();
    },
    render: (body, tab) => {
      const d = g.world.data;
      const L = p.look;
      const set = (k, v) => {
        L[k] = v;
        island.applyLook();
        g.audio.sfx('pop');
        m.refresh();
      };
      if (tab === 'avatar') {
        const nameIn = h('input', { class: 'field', maxlength: 16, value: p.name, style: { fontSize: '17px', minHeight: '44px' } });
        nameIn.addEventListener('change', () => {
          p.name = nameIn.value.trim().slice(0, 16) || p.name;
          island.applyLook();
          g.session.sendOp({ t: 'name', cid: p.clientId, name: p.name });
        });
        body.append(
          h('h3', { class: 'section-title' }, 'Nombre'), nameIn,
          h('h3', { class: 'section-title' }, 'Piel'), swatches(SKIN_COLORS, L.skin, (c) => set('skin', c), { unlocks: {} }),
          h('h3', { class: 'section-title' }, 'Peinado'), choiceRow(HAIR_STYLES, L.hairStyle, (k) => set('hairStyle', k)),
          h('h3', { class: 'section-title' }, 'Color de pelo'), swatches(HAIR_COLORS, L.hair, (c) => set('hair', c), d)
        );
      } else if (tab === 'ropa') {
        const dress = isDress(L.top);
        body.append(
          h('h3', { class: 'section-title' }, 'Arriba'), choiceRow(TOPS, L.top || '', (k) => set('top', k), (k) => !k || isUnlocked(d, 'top:' + k)),
          h('h3', { class: 'section-title' }, dress ? 'Color del vestido' : 'Color de arriba'), swatches(BASE_COLORS, L.shirt, (c) => set('shirt', c), d),
          h('h3', { class: 'section-title' }, 'Estampado'), choiceRow(PATTERNS, L.pattern || '', (k) => set('pattern', k)),
          h('h3', { class: 'section-title' }, 'Abajo'), dress ? h('p', { class: 'muted', style: { fontSize: '13px' } }, 'Con vestido no hace falta nada abajo 👗') : choiceRow(BOTTOMS, L.bottom || '', (k) => set('bottom', k), (k) => !k || isUnlocked(d, 'bottom:' + k)),
          dress ? null : h('h3', { class: 'section-title' }, 'Color de abajo'), dress ? null : swatches(BASE_COLORS, L.pants, (c) => set('pants', c), d),
          h('h3', { class: 'section-title' }, 'Zapatos'), choiceRow(FOOTWEAR, L.feet || '', (k) => set('feet', k), (k) => !k || isUnlocked(d, 'feet:' + k)),
          h('h3', { class: 'section-title' }, 'Color de zapatos'), swatches(BASE_COLORS, L.shoes, (c) => set('shoes', c), d),
          h('p', { class: 'muted', style: { fontSize: '13px' } }, '🔒 Consigue más ropa en la tienda, en cofres y con el comerciante 🛍️')
        );
      } else if (tab === 'acc') {
        body.append(
          h('h3', { class: 'section-title' }, 'Cabeza'), choiceRow(HATS, L.hat || '', (k) => set('hat', k), (k) => !k || isUnlocked(d, 'hat:' + k)),
          h('h3', { class: 'section-title' }, 'Lentes'), choiceRow(GLASSES, L.glasses || '', (k) => set('glasses', k), (k) => !k || isUnlocked(d, 'glasses:' + k)),
          h('h3', { class: 'section-title' }, 'Aretes'), choiceRow(EARRINGS, L.earrings || '', (k) => set('earrings', k)),
          h('h3', { class: 'section-title' }, 'Cuello'), choiceRow(NECKS, L.neck || '', (k) => set('neck', k), (k) => !k || isUnlocked(d, 'neck:' + k)),
          h('h3', { class: 'section-title' }, 'Bolsa o mochila'), choiceRow(BAGS, L.bag || '', (k) => set('bag', k), (k) => !k || isUnlocked(d, 'bag:' + k)),
          h('p', { class: 'muted', style: { fontSize: '13px' } }, '🔒 Desbloquea más en la tienda 🛍️')
        );
      } else {
        const P = p.pet;
        const setP = (k, v) => {
          P[k] = v;
          island.applyPet();
          g.audio.sfx('pop');
          m.refresh();
        };
        const nameIn = h('input', { class: 'field', maxlength: 14, value: P.name, style: { fontSize: '17px', minHeight: '44px' } });
        nameIn.addEventListener('change', () => (P.name = nameIn.value.trim().slice(0, 14) || P.name));
        body.append(
          h('div', { class: 'row' }, h('div', { class: 'grow t1' }, 'Que me acompañe'), h('button', { class: `toggle ${P.on !== false ? 'on' : ''}`, onclick: () => setP('on', P.on === false) })),
          h('h3', { class: 'section-title' }, 'Nombre'), nameIn,
          h('h3', { class: 'section-title' }, 'Tipo'), choiceRow(PET_KINDS, P.kind, (k) => setP('kind', k), (k) => isUnlocked(d, 'pet:' + k)),
          h('h3', { class: 'section-title' }, 'Color'), swatches(BASE_COLORS.concat(['#fbfaf6', '#fff6ea', '#d8b48c', '#e8c49a', '#fff1a8']), P.color, (c) => setP('color', c), d),
          h('h3', { class: 'section-title' }, 'Detalle (orejas, cachetes)'), swatches(BASE_COLORS.concat(['#efe8de', '#9c9ca6', '#a7744c']), P.accent, (c) => setP('accent', c), d)
        );
        // compañerito: una segunda mascota que sigue a la primera
        const B = P.buddy;
        const bOn = !!(B && B.on !== false);
        const setB = (k, v) => {
          P.buddy = P.buddy || { kind: 'poodle_ondulado', color: '#f2e4d0', accent: '#e4cdaa', name: 'Teo', on: true };
          P.buddy[k] = v;
          island.applyPet();
          g.audio.sfx('pop');
          m.refresh();
        };
        body.append(
          h('h3', { class: 'section-title' }, '🐾 Compañerito'),
          h('p', { class: 'muted', style: { fontSize: '13px', margin: '0 0 6px' } }, `Una segunda mascota que sigue a ${P.name || 'tu mascota'}.`),
          h('div', { class: 'row' }, h('div', { class: 'grow t1' }, bOn ? `Que venga ${B.name}` : 'Que venga un compañerito'), h('button', { class: `toggle ${bOn ? 'on' : ''}`, onclick: () => setB('on', !bOn) }))
        );
        if (bOn) {
          const bName = h('input', { class: 'field', maxlength: 14, value: B.name || '', style: { fontSize: '17px', minHeight: '44px' } });
          bName.addEventListener('change', () => { B.name = bName.value.trim().slice(0, 14) || B.name; island.applyPet(); });
          body.append(
            h('h3', { class: 'section-title' }, 'Nombre del compañerito'), bName,
            h('h3', { class: 'section-title' }, 'Tipo'), choiceRow(PET_KINDS, B.kind, (k) => setB('kind', k), (k) => isUnlocked(d, 'pet:' + k)),
            h('h3', { class: 'section-title' }, 'Color'), swatches(BASE_COLORS.concat(['#fbfaf6', '#f2e4d0', '#d8b48c', '#e8c49a', '#fff1a8']), B.color, (c) => setB('color', c), d),
            h('h3', { class: 'section-title' }, 'Detalle'), swatches(BASE_COLORS.concat(['#efe8de', '#e4cdaa', '#9c9ca6', '#a7744c']), B.accent, (c) => setB('accent', c), d)
          );
        }
      }
    },
  });
  m.el.style.width = 'min(430px, 56vw)';
  m.el.parentElement.style.justifyContent = 'flex-start';
  m.el.parentElement.style.background = 'rgba(90,70,104,0.08)';
}

// nombre de la pareja (para los textos)
function partnerName(g, island) {
  const r = island.partner();
  if (r?.name) return r.name;
  return g.profile.who === 'nayo' ? 'Sheggy' : g.profile.who === 'jorge' ? 'Nayo' : 'tu pareja';
}

export function mailboxPanel(island, tab = null) {
  const g = island.game;
  const me = () => g.profile.clientId;
  const giftsForMe = () => (g.world.data.gifts || []).filter((x) => x.by !== me());
  const m = g.ui.modal({
    title: '💌 Buzón',
    narrow: false,
    tabs: [{ key: 'notas', label: '💌 Notitas' }, { key: 'frasco', label: '🫙 Frasco' }, { key: 'regalos', label: giftsForMe().length ? `🎁 Regalos (${giftsForMe().length})` : '🎁 Regalos' }],
    tab: tab || (giftsForMe().length ? 'regalos' : 'notas'),
    render: (body, t) => {
      const d = g.world.data;
      const pn = partnerName(g, island);
      const later = () => setTimeout(() => !m.closed && m.refresh(), 300);
      if (t === 'frasco') {
        const mine = (d.jar || []).filter((n) => n.by === me());
        const forMe = (d.jar || []).filter((n) => n.by !== me()).length;
        body.append(
          h('p', { class: 'center', style: { fontSize: '16px', margin: '0 0 10px' } }, `Llena el frasco con muchas notitas: cada día que ${pn} entre a la isla le saldrá una sorpresa 💗`),
          h('button', { class: 'btn pink wide', onclick: async () => {
            const text = await g.ui.prompt('Una notita para el frasco', { multiline: true, max: 280, placeholder: `Algo bonito para ${pn}…`, ok: '🫙 Meter al frasco' });
            if (text) {
              g.session.sendOp({ t: 'jarAdd', id: Math.random().toString(36).slice(2, 10), from: g.profile.name, by: me(), text });
              g.audio.sfx('pop');
              g.ui.toast('Notita guardada en el frasco 🫙', 'pink');
              later();
            }
          } }, '✍️ Meter una notita al frasco'),
          h('div', { class: 'row', style: { justifyContent: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' } },
            h('div', { class: 'pill' }, `🫙 ${mine.length} tuya${mine.length === 1 ? '' : 's'} esperando a ${pn}`),
            h('div', { class: 'pill', style: { background: '#fff0f6' } }, forMe ? `💗 Hay ${forMe} para ti (sale una cada día)` : '💗 Ninguna para ti… todavía')
          )
        );
        if (mine.length) {
          const list = h('div', { class: 'list', style: { marginTop: '12px' } });
          for (const n of [...mine].reverse()) {
            list.appendChild(h('div', { class: 'note' },
              h('div', { class: 'txt', style: { fontSize: '15px' } }, n.text),
              h('button', { class: 'btn tiny', style: { marginTop: '6px' }, onclick: async () => { if (await g.ui.confirm('¿Sacar esta notita del frasco?', { yes: 'Sacarla' })) { g.session.sendOp({ t: 'jarDel', id: n.id }); later(); } } }, '🗑️ Sacar')
            ));
          }
          body.appendChild(list);
        }
        return;
      }
      if (t === 'regalos') {
        const forMe = giftsForMe();
        const sent = (d.gifts || []).filter((x) => x.by === me());
        if (forMe.length) {
          body.appendChild(h('h3', { class: 'section-title' }, 'Para ti'));
          const grid = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))' } });
          for (const gf of forMe) {
            grid.appendChild(h('div', { class: 'item', style: { minHeight: '140px' } },
              h('div', { class: 'icon', style: { fontSize: '44px' } }, '🎁'),
              h('div', { style: { fontSize: '14px' } }, `De ${gf.from || pn}`),
              h('button', { class: 'btn tiny pink', onclick: () => island.openGift(gf, () => !m.closed && m.refresh()) }, '✨ Abrir')
            ));
          }
          body.appendChild(grid);
        }
        body.appendChild(h('h3', { class: 'section-title' }, `Envolver un regalo para ${pn}`));
        body.appendChild(h('p', { class: 'muted', style: { fontSize: '13px', margin: '0 0 8px' } }, 'Elige algo de tu inventario (un ramo de rosas, unos brownies, un mueble…) y escríbele un mensajito.'));
        const inv = g.profile.inv;
        const ids = Object.keys(inv).map(Number).filter((id) => inv[id] > 0 && BLOCKS[id]).sort((x, y) => (BLOCKS[y].food ? 1 : 0) - (BLOCKS[x].food ? 1 : 0) || x - y);
        if (!ids.length) body.appendChild(h('p', { class: 'center muted' }, 'Tu inventario está vacío. ¡Haz algo bonito en el Taller!'));
        const grid = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(96px,1fr))' } });
        for (const id of ids) {
          grid.appendChild(h('button', { class: 'item', style: { minHeight: '104px' }, onclick: async () => {
            const max = Math.min(99, inv[id]);
            let n = 1;
            if (max > 1 && !BLOCKS[id].food && BLOCKS[id].pass !== 'model') n = Math.min(max, 8);
            const text = await g.ui.prompt(`🎁 Regalar ${n > 1 ? n + ' × ' : ''}${BLOCKS[id].name}`, { multiline: true, max: 200, placeholder: `Un mensajito para ${pn} (opcional)`, ok: '🎀 Envolver' });
            if (text === null || text === undefined) return;
            if (!(inv[id] >= n)) return;
            inv[id] -= n;
            g.profileDirty = true;
            g.saveProfile();
            g.session.sendOp({ t: 'gift', id: Math.random().toString(36).slice(2, 10), from: g.profile.name, by: me(), item: id, n, text: text || '' });
            g.audio.sfx('fanfare');
            island.particles.confetti(island.ctrl.pos.x, island.ctrl.pos.y + 1.5, island.ctrl.pos.z, 24);
            g.ui.toast(`🎀 Regalo envuelto: ${pn} lo verá en su buzón`, 'pink', 3200);
            later();
          } },
            h('img', { src: island.iconFor(id), style: { width: '44px', height: '44px' } }),
            h('div', { style: { fontSize: '12px' } }, BLOCKS[id].name),
            h('div', { class: 't2 muted' }, `× ${inv[id]}`)
          ));
        }
        body.appendChild(grid);
        if (sent.length) {
          body.appendChild(h('h3', { class: 'section-title' }, 'Esperando a que los abra'));
          body.appendChild(h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } }, ...sent.map((gf) => h('div', { class: 'pill' }, `🎁 ${gf.n > 1 ? gf.n + ' × ' : ''}${BLOCKS[gf.item]?.name || 'Regalo'}`))));
        }
        return;
      }
      body.appendChild(h('button', { class: 'btn pink wide', onclick: async () => {
        const text = await g.ui.prompt('Escribe una notita', { multiline: true, max: 280, placeholder: 'Tu pareja la verá al entrar…', ok: 'Dejar en el buzón' });
        if (text) {
          g.session.sendOp({ t: 'note', id: Math.random().toString(36).slice(2, 10), from: g.profile.name, by: me(), text });
          g.audio.sfx('pop');
          g.ui.toast('Notita guardada en el buzón 💌', 'pink');
          later();
        }
      } }, '✍️ Escribir notita'));
      const notes = [...d.notes].reverse();
      if (!notes.length) body.appendChild(h('p', { class: 'center muted' }, 'Todavía no hay notitas. ¡Deja la primera!'));
      const list = h('div', { class: 'list', style: { marginTop: '12px' } });
      for (const n of notes) {
        const mine = n.by === me();
        const unread = !mine && !n.read?.[me()];
        const tag = n.jar ? ' · 🫙 del frasco' : n.gift ? ' · 🎁 regalo' : '';
        list.appendChild(
          h('div', { class: 'note', style: unread ? { borderLeftColor: '#ff7fa8', background: '#fff3f8' } : {} },
            h('div', { class: 'who' }, `${n.from || '???'} · ${new Date(n.ts).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${tag}${unread ? ' · nueva' : ''}`),
            h('div', { class: 'txt' }, n.text),
            n.gift && BLOCKS[n.gift] ? h('div', { class: 'row', style: { gap: '8px', marginTop: '6px', alignItems: 'center' } }, h('img', { src: island.iconFor(n.gift), style: { width: '32px', height: '32px' } }), h('span', { class: 't2' }, `${n.n > 1 ? n.n + ' × ' : ''}${BLOCKS[n.gift].name}`)) : null,
            mine || n.id === 'pista' || n.by === 'isla' ? h('button', { class: 'btn tiny', style: { marginTop: '6px' }, onclick: async () => { if (await g.ui.confirm('¿Borrar esta notita?', { yes: 'Borrar' })) { g.session.sendOp({ t: 'noteDel', id: n.id }); later(); } } }, '🗑️ Borrar') : null
          )
        );
        if (unread) g.session.sendOp({ t: 'noteRead', id: n.id, who: me() });
      }
      body.appendChild(list);
    },
  });
  return m;
}

export function roomPanel(island, highlight = false) {
  const g = island.game;
  const s = g.session;
  g.ui.modal({
    title: s.mode === 'online' ? 'Sala para jugar juntos' : 'Jugar juntos',
    narrow: true,
    render: (body) => {
      if (s.mode !== 'online') {
        body.append(
          h('p', { class: 'center' }, 'Estás en modo solo. Para jugar con tu pareja, sal al inicio y crea una sala: tu isla se compartirá con ella.'),
          h('div', { class: 'menu-row' }, h('button', { class: 'btn pink', onclick: () => { g.ui.closeAll(); g.leaveToMenu(); } }, 'Ir al inicio'))
        );
        return;
      }
      const code = s.code || '…';
      body.append(
        h('p', { class: 'center muted', style: { margin: '0' } }, highlight ? '¡Sala creada! Pásale este código a tu pareja:' : 'Código de la sala'),
        h('div', { class: 'center', style: { fontSize: '54px', letterSpacing: '14px', color: '#ff7fa8', margin: '6px 0 10px', fontWeight: 900 } }, code),
        h('div', { class: 'menu-row' },
          h('button', { class: 'btn small sky', onclick: async () => {
            const text = `¡Ven a nuestra Isla Nube! Código de sala: ${code}\n${location.origin}`;
            try {
              if (navigator.share) await navigator.share({ title: 'Isla Nube', text });
              else {
                await navigator.clipboard.writeText(text);
                g.ui.toast('Copiado 📋');
              }
            } catch {}
          } }, '📤 Compartir'),
          h('button', { class: 'btn small', onclick: async () => { try { await navigator.clipboard.writeText(code); g.ui.toast('Código copiado 📋'); } catch {} } }, '📋 Copiar')
        )
      );
      const list = h('div', { class: 'list', style: { marginTop: '12px' } });
      for (const mm of s.members) {
        list.appendChild(h('div', { class: 'row' }, h('span', { class: `dot ${mm.online ? 'on' : ''}`, style: { width: '12px', height: '12px', borderRadius: '50%', background: mm.online ? '#6ad39b' : '#ccc' } }), h('div', { class: 'grow t1' }, mm.name + (mm.id === s.myId ? ' (tú)' : '')), mm.id === s.hostId ? h('span', { class: 'pill' }, 'anfitrión') : null));
      }
      if (s.members.length < 2) list.appendChild(h('div', { class: 'row muted' }, '⏳ Esperando a tu pareja…'));
      body.appendChild(list);
    },
  });
}

export function settingsPanel(g) {
  const p = g.profile;
  if (!p) return;
  const m = g.ui.modal({
    title: 'Ajustes',
    tabs: [{ key: 'juego', label: '🎮 Juego' }, { key: 'isla', label: '🏝️ Isla' }, { key: 'datos', label: '💾 Datos' }],
    render: (body, tab) => {
      const s = p.settings;
      const save = () => {
        g.applySettings();
        g.saveProfile();
      };
      const slider = (label, key, min, max, step) => {
        const input = h('input', { type: 'range', min, max, step, value: s[key] });
        input.addEventListener('input', () => {
          s[key] = Number(input.value);
          save();
        });
        return h('div', { class: 'row' }, h('div', { class: 't1', style: { width: '120px' } }, label), h('div', { class: 'grow' }, input));
      };
      const toggle = (label, on, fn) => h('div', { class: 'row' }, h('div', { class: 'grow t1' }, label), h('button', { class: `toggle ${on ? 'on' : ''}`, onclick: () => { fn(!on); m.refresh(); } }));
      const choice = (label, opts, cur, fn) => {
        const row = h('div', { class: 'menu-row', style: { justifyContent: 'flex-start', flex: 1 } });
        for (const [k, n] of opts) row.appendChild(h('button', { class: `btn tiny ${k === cur ? 'pink' : ''}`, onclick: () => { fn(k); m.refresh(); } }, n));
        return h('div', { class: 'row' }, h('div', { class: 't1', style: { width: '120px' } }, label), row);
      };
      if (tab === 'juego') {
        body.append(
          slider('🎵 Música', 'music', 0, 1, 0.05),
          slider('🔊 Efectos', 'sfx', 0, 1, 0.05),
          choice('✨ Calidad', [['auto', 'Auto'], ['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], s.quality, (k) => g.setQuality(k)),
          choice('🎥 Cámara', [['third', '3ª persona'], ['first', '1ª persona']], s.camera, (k) => { s.camera = k; save(); g.island?.setCameraMode(k); }),
          slider('👆 Sensibilidad', 'sens', 0.4, 2.2, 0.1),
          toggle('Invertir vista vertical', s.invertY, (v) => { s.invertY = v; save(); }),
          toggle('Mostrar FPS', s.fps, (v) => { s.fps = v; save(); }),
          toggle('Repetir tutorial al entrar', !p.tutorial.done, (v) => { p.tutorial.done = !v; save(); }),
          document.fullscreenEnabled ? h('button', { class: 'btn small', style: { marginTop: '10px' }, onclick: () => document.documentElement.requestFullscreen?.().catch(() => {}) }, '⛶ Pantalla completa') : null
        );
      } else if (tab === 'isla') {
        const w = g.world;
        if (!w) {
          body.appendChild(h('p', { class: 'center muted' }, 'Entra a tu isla para cambiar estas opciones.'));
          return;
        }
        const d = w.data;
        const op = (k, v) => {
          if (g.session.mode === 'none') {
            d.settings[k] = v;
            store.saveWorld(w);
          } else g.session.sendOp({ t: 'set', k, v });
          setTimeout(() => !m.closed && m.refresh(), 200);
        };
        body.append(
          toggle('🌙 Noches de defensa (Gruñones)', d.settings.defense, (v) => op('defense', v)),
          h('p', { class: 'muted', style: { margin: '2px 6px 8px', fontSize: '13px' } }, 'Si la apagan, las noches son solo para construir y mirar estrellas.'),
          choice('☀️ Día', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']], d.settings.dayMin, (k) => op('dayMin', k)),
          choice('🌙 Noche', [[2, '2 min'], [3, '3 min'], [5, '5 min']], d.settings.nightMin, (k) => op('nightMin', k))
        );
      } else {
        body.appendChild(backupContent(g, () => m.close()));
      }
    },
  });
}

function backupContent(g, closeParent) {
  const wrap = h('div', { class: 'list' });
  wrap.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'Tu isla se guarda sola en este teléfono. Haz un respaldo de vez en cuando por si cambias de celular.'));
  wrap.appendChild(h('button', { class: 'btn sky', onclick: () => {
    const w = g.world || store.loadWorld();
    if (!w) {
      g.ui.toast('Todavía no tienes isla');
      return;
    }
    const txt = store.exportFile(w, g.profile);
    const d = new Date();
    downloadBlob(new Blob([txt], { type: 'application/json' }), `isla-nube-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`);
    g.ui.toast('Respaldo descargado 💾');
  } }, '⬇️ Exportar respaldo'));
  const file = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      const { world, profile } = store.parseImport(await f.text());
      if (!(await g.ui.confirm('Esto reemplaza tu isla actual por la del respaldo (la actual queda como copia anterior).', { title: '¿Importar respaldo?', yes: 'Importar' }))) return;
      g.importWorld(world, profile);
      closeParent?.();
    } catch (e) {
      g.ui.toast(e.message || 'No se pudo leer el archivo');
    }
    file.value = '';
  });
  wrap.appendChild(file);
  wrap.appendChild(h('button', { class: 'btn lav', onclick: () => file.click() }, '⬆️ Importar respaldo'));
  const prev = store.loadBackup();
  if (prev) {
    wrap.appendChild(h('button', { class: 'btn', onclick: async () => {
      if (!(await g.ui.confirm(`Volver a la copia del ${new Date(prev.savedAt).toLocaleString('es-MX')}?`, { title: 'Restaurar copia anterior', yes: 'Restaurar' }))) return;
      g.importWorld(prev.world, null);
      closeParent?.();
    } }, '↩️ Restaurar copia anterior'));
  }
  wrap.appendChild(h('button', { class: 'btn small', style: { marginTop: '14px' }, onclick: async () => {
    if (!(await g.ui.confirm('Se crea una isla nueva desde cero (tu inventario se queda). La isla actual queda como copia anterior.', { title: '¿Empezar una isla nueva?', yes: 'Isla nueva' }))) return;
    g.importWorld(createWorld(), null, true);
    closeParent?.();
  } }, '🌱 Empezar isla nueva'));
  return wrap;
}

export function backupPanel(g) {
  const m = g.ui.modal({ title: 'Respaldo', narrow: true, render: (body) => body.appendChild(backupContent(g, () => m.close())) });
}

export function merchantPanel(island, items) {
  return shopPanel(island, items, '🛒 Don Algodón, el comerciante');
}

export function achievementName(id) {
  return ACHIEVEMENTS.find((a) => a.id === id)?.name || 'Logro';
}

// El Lucero de la isla: resumen, récords y atajos.
export function luceroPanel(island) {
  const g = island.game;
  g.ui.modal({
    title: '✨ Lucero de la isla',
    narrow: false,
    render: (body) => {
      const d = g.world.data;
      const lp = levelProgress(d.islandXp);
      const rec = d.records;
      const S = (k) => d.stats[k] || 0;
      body.append(
        h('p', { class: 'center', style: { margin: '0 0 10px' } }, 'El Lucero guarda la luz de su isla. Algunas noches, los Gruñones vienen a querer llevárselo… ¡y también la comida del asador!'),
        h('div', { class: 'row' }, h('div', { style: { fontSize: '30px' } }, '🏝️'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Isla nivel ${lp.lv}`), h('div', { class: 'bar' }, h('div', { style: { width: `${Math.round(lp.frac * 100)}%` } })), h('div', { class: 't2' }, `${lp.cur} / ${lp.need} para el siguiente nivel`)))
      );
      const list = h('div', { class: 'list', style: { marginTop: '10px' } });
      const row = (icon, label, val) => list.appendChild(h('div', { class: 'row' }, h('div', { style: { fontSize: '24px', width: '34px', textAlign: 'center' } }, icon), h('div', { class: 'grow t1' }, label), h('span', { class: 'pill' }, String(val))));
      row('⭐', 'Estrellitas ganadas en total', S('starsEarned'));
      row('🔥', 'Racha de días juntos (mejor)', `${d.streak.count} (${d.streak.best || 0})`);
      row('📅', 'Días jugados', Object.keys(d.days).length);
      row('🧱', 'Bloques colocados', S('placed'));
      row('🎾', 'Partidos de pádel ganados', S('padelWins'));
      row('🍖', 'Récord del asado', rec.asado || 0);
      row('🌙', 'Noches defendidas', S('nightsDefended'));
      row('🌊', 'Mejor oleada en defensa', rec.defensa || 0);
      row('👀', 'Veces que se encontraron', S('hideFound'));
      row('🧭', 'Islas exploradas', S('expeditions'));
      if (rec.carrera) row('☁️', 'Mejor carrera de nubes', `${rec.carrera.toFixed(1)} s`);
      body.appendChild(list);
      body.appendChild(
        h('div', { class: 'menu-row', style: { marginTop: '12px' } },
          h('button', { class: 'btn yellow small', onclick: () => { g.ui.closeAll(); island.openPanel('tienda'); } }, '🛍️ Tienda'),
          h('button', { class: 'btn sky small', onclick: () => { g.ui.closeAll(); island.openPanel('misiones'); } }, '📜 Misiones'),
          h('button', { class: 'btn mint small', onclick: () => { g.ui.closeAll(); island.openPanel('logros'); } }, '🏆 Logros')
        )
      );
    },
  });
}
