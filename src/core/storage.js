// Guardado local: la isla y el perfil viven en el teléfono (localStorage).
import { encodeWorld, decodeWorld } from '../../shared/state.js';
import { uid } from '../../shared/rng.js';
import { ID } from '../../shared/blocks.js';

const K_PROFILE = 'islanube.profile.v1';
const K_WORLD = 'islanube.world.v1';
const K_WORLD_PREV = 'islanube.world.prev.v1';

export const DEFAULT_LOOKS = {
  // Sheggy: pelo negro alborotado, lentes rectangulares, todo de negro y un toque rojo
  jorge: { skin: '#f6d6bd', hair: '#17151b', hairStyle: 'despeinado', shirt: '#25232b', pants: '#25232b', hat: '', glasses: 'rectangulares', bag: '', shoes: '#e0414f', pattern: '', earrings: '' },
  // Nayo: blanquita, pelo negro lacio y largo, blusa de puntitos y aros dorados
  nayo: { skin: '#fff4ee', hair: '#17151b', hairStyle: 'lacio', top: 'blusa', shirt: '#26345e', pants: '#25232b', hat: '', glasses: '', bag: '', shoes: '#ff9ec4', pattern: 'puntos', earrings: 'aros' },
  otro: { skin: '#ffe0c7', hair: '#8a5a3c', hairStyle: 'chongo', shirt: '#a8ecd0', pants: '#ffd99e', hat: '', glasses: '', bag: '', shoes: '#ffffff' },
};
export const DEFAULT_PETS = {
  jorge: { kind: 'yorki', color: '#d8b48c', accent: '#9c9ca6', name: 'Chuy', on: true },
  nayo: { kind: 'poodle', color: '#fbfaf6', accent: '#efe8de', name: 'Odi', on: true, buddy: { kind: 'poodle_ondulado', color: '#f2e4d0', accent: '#e4cdaa', name: 'Teo', on: true } },
  otro: { kind: 'conejito', color: '#ffffff', accent: '#ffc6dc', name: 'Algodón', on: true },
};

export function defaultProfile(who = 'otro', name = 'Jugador') {
  return {
    v: 1,
    clientId: uid(16),
    who,
    name,
    look: { ...(DEFAULT_LOOKS[who] || DEFAULT_LOOKS.otro) },
    pet: { ...(DEFAULT_PETS[who] || DEFAULT_PETS.otro) },
    inv: {
      [ID.tierra]: 16, [ID.tablones]: 24, [ID.ladrillo_rosa]: 16, [ID.ladrillo_celeste]: 12,
      [ID.vidrio]: 8, [ID.lampara]: 4, [ID.flor_rosa]: 4, [ID.banca]: 1, [ID.nube]: 10,
    },
    hotbar: [0, ID.tablones, ID.ladrillo_rosa, ID.ladrillo_celeste, ID.vidrio, ID.lampara, ID.nube],
    xp: 0,
    emotes: ['saludo', 'corazon', 'abrazo', 'chocala', 'baile', 'risa', 'sentarse', 'dormir'],
    settings: { music: 0.5, sfx: 0.8, quality: 'auto', camera: 'third', sens: 1, invertY: false, fps: false },
    tutorial: { done: false },
    seen: {},
    lastRoom: null,
    created: Date.now(),
  };
}

function safeParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export function loadProfile() {
  const p = safeParse(localStorage.getItem(K_PROFILE));
  if (!p || !p.clientId) return null;
  const base = defaultProfile(p.who || 'otro', p.name || 'Jugador');
  const merged = { ...base, ...p };
  merged.look = { ...base.look, ...(p.look || {}) };
  merged.pet = { ...base.pet, ...(p.pet || {}) };
  merged.settings = { ...base.settings, ...(p.settings || {}) };
  merged.tutorial = { ...base.tutorial, ...(p.tutorial || {}) };
  merged.inv = { ...(p.inv || {}) };
  if (!Array.isArray(merged.hotbar) || merged.hotbar.length !== 7) merged.hotbar = base.hotbar;
  return merged;
}

export function saveProfile(p) {
  try {
    localStorage.setItem(K_PROFILE, JSON.stringify(p));
  } catch (e) {
    console.warn('no se pudo guardar el perfil', e);
  }
}

export function loadWorld() {
  const o = safeParse(localStorage.getItem(K_WORLD));
  if (!o) return null;
  try {
    return decodeWorld(o);
  } catch (e) {
    console.warn('isla guardada dañada', e);
    return null;
  }
}

export function saveWorld(w) {
  try {
    localStorage.setItem(K_WORLD, JSON.stringify(encodeWorld(w)));
    return true;
  } catch (e) {
    console.warn('no se pudo guardar la isla', e);
    return false;
  }
}

// Guarda una copia de la isla antes de reemplazarla por la de la pareja.
export function backupWorld(w) {
  try {
    localStorage.setItem(K_WORLD_PREV, JSON.stringify({ savedAt: Date.now(), world: encodeWorld(w) }));
  } catch {}
}

export function loadBackup() {
  const o = safeParse(localStorage.getItem(K_WORLD_PREV));
  if (!o || !o.world) return null;
  try {
    return { savedAt: o.savedAt, world: decodeWorld(o.world) };
  } catch {
    return null;
  }
}

export function exportFile(world, profile) {
  return JSON.stringify({
    type: 'isla-nube-respaldo',
    version: 1,
    exportedAt: new Date().toISOString(),
    world: encodeWorld(world),
    profile: { ...profile, lastRoom: null },
  });
}

export function parseImport(text) {
  const o = safeParse(text);
  if (!o || o.type !== 'isla-nube-respaldo' || !o.world) throw new Error('Ese archivo no es un respaldo de Isla Nube');
  const world = decodeWorld(o.world);
  return { world, profile: o.profile || null };
}

export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch {}
}
