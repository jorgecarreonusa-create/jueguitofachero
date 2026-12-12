// Clóset: prendas del avatar (arriba, abajo, zapatos y collares), modeladas
// con formas redonditas. Todo se puede usar con todo; el color de cada prenda
// sale de la paleta del jugador (playera/vestido, pantalón/falda, zapatos).
import * as THREE from 'three';
import { heartPath } from '../world/models.js';

export const TOPS = {
  '': 'Playera',
  blusa: 'Blusa con olanes',
  top: 'Top corto',
  bodysuit: 'Bodysuit',
  hoodie: 'Hoodie',
  polo: 'Camisa polo',
  formal: 'Camisa formal',
  blazer: 'Saco elegante',
  manitos: 'Playera Manitos de Amor',
  vestido: 'Vestido',
  vestido_tirantes: 'Vestido de tirantes',
  vestido_largo: 'Vestido de gala',
};
export const BOTTOMS = { '': 'Pantalón', jeans: 'Jeans', vestir: 'Pantalón de vestir', shorts: 'Shorts', falda: 'Falda', falda_larga: 'Falda larga' };
export const FOOTWEAR = { '': 'Zapatitos', tenis: 'Tenis', zapatos: 'Zapatos de vestir', tacones: 'Tacones', balerinas: 'Balerinas', botines: 'Botines', zuecos: 'Zuecos de hoyitos' };
export const NECKS = { '': 'Nada', perlas: 'Collar de perlas', cadena: 'Cadenita con corazón', corbata: 'Corbata', monito: 'Corbata de moño', mascada: 'Mascada' };

export const isDress = (k) => typeof k === 'string' && k.startsWith('vestido');

const tmp = new THREE.Color();
export function shade(hex, dl) {
  tmp.set(hex);
  const hsl = tmp.getHSL({});
  tmp.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + dl)));
  return '#' + tmp.getHexString();
}
const light = (hex) => new THREE.Color(hex).getHSL({}).l > 0.6;

// radio del torso a cierta altura (cápsula de 0.25 con el centro en 0.27)
function torsoR(y, R = 0.25) {
  if (y > 0.36) return Math.sqrt(Math.max(0, R * R - (y - 0.36) ** 2));
  if (y < 0.18) return Math.sqrt(Math.max(0, R * R - (0.18 - y) ** 2));
  return R;
}
// un punto pegadito al frente del torso
function front(x, y, extra = 0.008, R = 0.25) {
  return Math.sqrt(Math.max(0, torsoR(y, R) ** 2 - x * x)) + extra;
}

// ---------- parte de arriba (y cadera) ----------
// Devuelve cómo van las mangas y de qué color van las piernas.
export function buildTop(m, L, look) {
  const top = look.top || '';
  const sh = L.shirt, sk = L.skin;
  const dress = isDress(top);
  const res = { sleeves: 'long', sleeve: sh, cuff: null, dress, coversTorso: true };
  const capsule = (col, R = 0.25) => m.add(new THREE.CapsuleGeometry(R, 0.18, 4, 12), col, 0, 0.27, 0);
  // cadera: del vestido o del pantalón
  m.sphere(0.25, dress ? sh : L.pants, 0, 0.1, 0, { sy: 0.7, seg: 12 });
  switch (top) {
    case 'blusa': {
      capsule(sh);
      // olanes alrededor del cuello
      const ruf = shade(sh, light(sh) ? -0.06 : 0.12);
      for (let i = 0; i < 11; i++) {
        const a = -1.75 + (i / 10) * 3.5;
        const r = torsoR(0.47) + 0.012;
        m.sphere(0.042, ruf, Math.sin(a) * r, 0.47, Math.cos(a) * r, { sz: 0.55, sy: 0.8, ry: a, seg: 8, segY: 6 });
      }
      res.sleeves = 'puffy';
      break;
    }
    case 'top':
      capsule(sk);
      m.cyl(0.257, 0.257, 0.1, sh, 0, 0.315, 0, { seg: 16 });
      m.sphere(0.257, sh, 0, 0.36, 0, { half: true, seg: 16, segY: 6 });
      res.sleeves = 'none';
      res.coversTorso = 'top';
      break;
    case 'bodysuit':
      capsule(sh);
      // escote cuadrado
      m.box(0.17, 0.06, 0.02, sk, 0, 0.452, front(0, 0.452, -0.006), { r: 0.009 });
      break;
    case 'hoodie': {
      capsule(sh, 0.262);
      const dk = shade(sh, light(sh) ? -0.1 : 0.08);
      m.sphere(0.2, dk, 0, 0.5, -0.22, { sx: 1.35, sy: 0.7, sz: 0.75 });
      m.box(0.29, 0.1, 0.035, dk, 0, 0.17, front(0, 0.17, -0.004, 0.262), { r: 0.03 });
      for (const sx of [-1, 1]) m.cyl(0.011, 0.011, 0.13, '#ffffff', sx * 0.055, 0.39, front(sx * 0.055, 0.39, 0.004, 0.262), { seg: 5 });
      res.cuff = dk;
      res.thick = true;
      break;
    }
    case 'polo': {
      capsule(sh);
      const cl = shade(sh, light(sh) ? -0.07 : 0.1);
      for (const sx of [-1, 1]) m.box(0.11, 0.04, 0.03, cl, sx * 0.065, 0.452, front(sx * 0.065, 0.452, 0.0), { rz: sx * 0.42, r: 0.012 });
      m.box(0.05, 0.11, 0.015, cl, 0, 0.385, front(0, 0.385, 0.002), { r: 0.006 });
      for (const y of [0.41, 0.36]) m.sphere(0.011, '#ffffff', 0, y, front(0, y, 0.014), { seg: 6, segY: 4 });
      res.sleeves = 'short';
      break;
    }
    case 'formal': {
      capsule(sh);
      const cl = light(sh) ? '#f4f2f8' : shade(sh, 0.1);
      for (const sx of [-1, 1]) m.box(0.1, 0.05, 0.025, cl, sx * 0.06, 0.448, front(sx * 0.06, 0.448, 0.0), { rz: sx * 0.62, r: 0.01 });
      const bt = light(sh) ? '#cfc8da' : shade(sh, -0.15);
      for (let i = 0; i < 5; i++) {
        const y = 0.42 - i * 0.07;
        m.sphere(0.012, bt, 0, y, front(0, y, 0.008), { seg: 6, segY: 4 });
      }
      res.cuff = '#ffffff';
      break;
    }
    case 'blazer': {
      capsule(sh);
      const inner = light(sh) ? '#25232b' : '#ffffff';
      m.box(0.12, 0.17, 0.02, inner, 0, 0.385, front(0, 0.385, -0.004), { r: 0.02 });
      const lap = shade(sh, light(sh) ? -0.1 : 0.07);
      for (const sx of [-1, 1]) m.box(0.07, 0.2, 0.025, lap, sx * 0.075, 0.37, front(sx * 0.075, 0.37, 0.002), { rz: sx * 0.36, r: 0.012 });
      for (const y of [0.22, 0.15]) m.sphere(0.014, '#e7c46a', 0, y, front(0, y, 0.008), { seg: 6, segY: 4 });
      m.box(0.05, 0.026, 0.015, '#ff9ec4', -0.14, 0.33, front(-0.14, 0.33, 0.004), { ry: -0.55 });
      break;
    }
    case 'manitos':
      capsule(sh);
      res.logo = true; // el logo se pega como calcomanía (ver avatar.js)
      break;
    case 'vestido':
      capsule(sh);
      m.torus(0.247, 0.02, light(sh) ? shade(sh, -0.12) : '#ffffff', 0, 0.17, 0, { rx: Math.PI / 2, segT: 20, segR: 4 });
      m.cyl(0.25, 0.36, 0.22, sh, 0, 0.05, 0, { seg: 18 });
      res.sleeves = 'puffy';
      res.skirt = [0.25, 0.16, 0.36, -0.06];
      break;
    case 'vestido_tirantes': {
      capsule(sk);
      m.cyl(0.257, 0.257, 0.2, sh, 0, 0.27, 0, { seg: 16 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.035, 0.16, 0.025, sh, sx * 0.12, 0.44, sz * 0.19, { rx: -sz * 0.75, r: 0.01 });
      m.cyl(0.25, 0.34, 0.2, sh, 0, 0.07, 0, { seg: 18 });
      res.skirt = [0.25, 0.17, 0.34, -0.03];
      const bow = light(sh) ? shade(sh, -0.15) : '#ffffff';
      m.cone(0.035, 0.07, bow, -0.035, 0.365, front(0, 0.365, 0.012), { rz: Math.PI / 2, seg: 6 });
      m.cone(0.035, 0.07, bow, 0.035, 0.365, front(0, 0.365, 0.012), { rz: -Math.PI / 2, seg: 6 });
      m.sphere(0.018, bow, 0, 0.365, front(0, 0.365, 0.016), { seg: 6, segY: 4 });
      res.sleeves = 'none';
      res.coversTorso = 'band';
      break;
    }
    case 'vestido_largo': {
      capsule(sk);
      m.cyl(0.257, 0.257, 0.3, sh, 0, 0.27, 0, { seg: 16 });
      const ruf = shade(sh, light(sh) ? -0.06 : 0.1);
      m.torus(0.255, 0.026, ruf, 0, 0.42, 0, { rx: Math.PI / 2, segT: 22, segR: 5 });
      m.torus(0.247, 0.018, ruf, 0, 0.16, 0, { rx: Math.PI / 2, segT: 20, segR: 4 });
      m.cyl(0.25, 0.42, 0.42, sh, 0, -0.06, 0, { seg: 20 });
      // brillitos en la falda
      for (let i = 0; i < 16; i++) {
        const a = i * 2.39996, t = ((i * 0.618) % 1) * 0.8 + 0.1;
        const y = 0.13 - t * 0.38, r = 0.25 + t * 0.17 + 0.004;
        m.sphere(0.011, i % 3 ? '#ffffff' : '#ffe9a8', Math.sin(a) * r, y, Math.cos(a) * r, { seg: 5, segY: 4 });
      }
      res.sleeves = 'none';
      res.coversTorso = 'band';
      res.long = true;
      res.skirt = [0.25, 0.15, 0.42, -0.27];
      break;
    }
    default:
      capsule(sh);
      m.sphere(0.05, '#ffffff', 0, 0.42, 0.24, { sz: 0.4 });
  }
  return res;
}

// ---------- falda / cinturón (cuando no es vestido) ----------
export function buildBottom(m, L, look) {
  const b = look.bottom || '';
  const pc = L.pants;
  if (b === 'jeans') {
    m.torus(0.251, 0.02, '#8a5a3c', 0, 0.14, 0, { rx: Math.PI / 2, segT: 22, segR: 4 });
    m.sphere(0.014, '#e7c46a', 0, 0.14, 0.27, { seg: 6, segY: 4 });
  } else if (b === 'vestir') {
    m.torus(0.251, 0.018, '#25232b', 0, 0.14, 0, { rx: Math.PI / 2, segT: 22, segR: 4 });
    m.box(0.04, 0.03, 0.012, '#e7c46a', 0, 0.14, 0.268, { r: 0.006 });
  } else if (b === 'falda') {
    m.cyl(0.25, 0.34, 0.18, pc, 0, 0.05, 0, { seg: 18 });
  } else if (b === 'falda_larga') {
    m.cyl(0.25, 0.37, 0.34, pc, 0, -0.03, 0, { seg: 20 });
    m.torus(0.365, 0.014, shade(pc, light(pc) ? -0.1 : 0.1), 0, -0.19, 0, { rx: Math.PI / 2, segT: 24, segR: 4 });
  }
}

// ¿Cómo se ven las piernas? 'pants' (enteras), 'skin' o 'shorts'
export function legStyle(look) {
  if (isDress(look.top)) return 'skin';
  const b = look.bottom || '';
  if (b === 'falda' || b === 'falda_larga') return 'skin';
  if (b === 'shorts') return 'shorts';
  return 'pants';
}

// ---------- una pierna con su zapato (pivote en la cadera) ----------
export function buildLeg(lm, L, look, sx) {
  const st = legStyle(look);
  const pc = L.pants, sk = L.skin;
  if (st === 'shorts') {
    lm.cyl(0.082, 0.08, 0.08, pc, 0, -0.03, 0);
    lm.cyl(0.066, 0.062, 0.13, sk, 0, -0.13, 0);
  } else {
    lm.cyl(0.075, 0.07, 0.2, st === 'skin' ? sk : pc, 0, -0.1, 0);
  }
  if (st === 'pants' && look.bottom === 'jeans') {
    lm.box(0.012, 0.17, 0.012, shade(pc, 0.14), sx * 0.071, -0.09, 0);
    lm.torus(0.074, 0.017, shade(pc, 0.12), 0, -0.18, 0, { rx: Math.PI / 2, segT: 14, segR: 4 });
  } else if (st === 'pants' && look.bottom === 'vestir') {
    lm.box(0.008, 0.18, 0.01, shade(pc, light(pc) ? -0.12 : 0.1), 0, -0.1, 0.071);
  }
  buildShoe(lm, L.shoes, look.feet || '');
}

export function buildShoe(lm, c, kind) {
  switch (kind) {
    case 'tenis':
      lm.sphere(0.1, c, 0, -0.232, 0.04, { sz: 1.3, sy: 0.7 });
      lm.box(0.17, 0.045, 0.27, '#ffffff', 0, -0.295, 0.045, { r: 0.02 });
      for (const z of [0.05, 0.09]) lm.box(0.06, 0.012, 0.014, '#ffffff', 0, -0.172 - (z - 0.05) * 0.3, z);
      break;
    case 'zapatos':
      lm.box(0.14, 0.085, 0.25, c, 0, -0.25, 0.05, { r: 0.04 });
      lm.box(0.12, 0.035, 0.07, shade(c, -0.2), 0, -0.3, -0.045);
      lm.sphere(0.014, '#ffffff', 0.03, -0.215, 0.12, { seg: 5, segY: 4 });
      break;
    case 'tacones':
      lm.sphere(0.08, c, 0, -0.245, 0.06, { sz: 1.45, sy: 0.55 });
      lm.cyl(0.018, 0.011, 0.09, c, 0, -0.28, -0.045, { seg: 6 });
      lm.torus(0.066, 0.011, c, 0, -0.205, 0, { rx: Math.PI / 2, segT: 12, segR: 4 });
      break;
    case 'balerinas':
      lm.sphere(0.085, c, 0, -0.255, 0.05, { sz: 1.4, sy: 0.5 });
      lm.sphere(0.02, light(c) ? '#ff9ec4' : '#ffffff', -0.022, -0.222, 0.13, { seg: 6, segY: 4 });
      lm.sphere(0.02, light(c) ? '#ff9ec4' : '#ffffff', 0.022, -0.222, 0.13, { seg: 6, segY: 4 });
      break;
    case 'botines':
      lm.cyl(0.083, 0.086, 0.13, c, 0, -0.16, 0);
      lm.sphere(0.1, c, 0, -0.24, 0.04, { sz: 1.3, sy: 0.75 });
      lm.box(0.1, 0.03, 0.06, shade(c, -0.2), 0, -0.3, -0.05);
      break;
    case 'zuecos': {
      lm.sphere(0.112, c, 0, -0.232, 0.045, { sz: 1.32, sy: 0.82 });
      lm.box(0.18, 0.05, 0.28, shade(c, -0.1), 0, -0.3, 0.045, { r: 0.022 });
      const hole = shade(c, -0.28);
      for (const [x, z] of [[-0.04, 0.06], [0.04, 0.06], [0, 0.1], [-0.04, 0.13], [0.04, 0.13], [0, 0.03]]) lm.sphere(0.014, hole, x, -0.162 - z * 0.25, z, { seg: 5, segY: 4 });
      lm.torus(0.088, 0.014, c, 0, -0.205, -0.01, { rx: Math.PI / 2, segT: 14, segR: 4 });
      lm.sphere(0.022, '#ffe27a', 0.085, -0.205, 0.0, { seg: 6, segY: 4 });
      break;
    }
    default:
      lm.sphere(0.1, c, 0, -0.24, 0.04, { sz: 1.3, sy: 0.75 });
  }
}

// ---------- un brazo según el tipo de manga ----------
export function buildArm(am, L, top, sx, dotsFn) {
  const sk = L.skin;
  const sl = top.sleeves;
  const R = top.thick ? 0.078 : 0.07;
  if (sl === 'long') {
    am.add(new THREE.CapsuleGeometry(R, 0.16, 3, 8), top.sleeve, sx * 0.03, -0.13, 0);
    if (top.cuff) am.torus(R + 0.002, 0.018, top.cuff, sx * 0.035, -0.235, 0, { rx: Math.PI / 2, segT: 12, segR: 4 });
    if (dotsFn) dotsFn(am);
  } else {
    am.add(new THREE.CapsuleGeometry(0.066, 0.16, 3, 8), sk, sx * 0.03, -0.13, 0);
    if (sl === 'short') am.sphere(0.085, top.sleeve, sx * 0.02, -0.04, 0, { sy: 1.05 });
    if (sl === 'puffy') am.sphere(0.1, top.sleeve, sx * 0.02, -0.03, 0, { sy: 0.9 });
  }
  am.sphere(0.075, sk, sx * 0.04, -0.3, 0);
}

// ---------- collares y corbatas ----------
export function buildNeck(m, kind, look) {
  if (!kind) return;
  const R = look.top === 'hoodie' ? 0.262 : 0.25;
  const arc = (n, fn) => {
    for (let i = 0; i < n; i++) {
      const t = -1 + (2 * i) / (n - 1);
      const x = t * 0.15, y = 0.455 - (1 - t * t) * 0.075;
      fn(x, y, front(x, y, 0.014, R), i, t);
    }
  };
  switch (kind) {
    case 'perlas':
      arc(11, (x, y, z) => m.sphere(0.021, '#fffaf2', x, y, z, { seg: 8, segY: 6 }));
      break;
    case 'cadena': {
      arc(17, (x, y, z) => m.sphere(0.008, '#e7b648', x, y, z, { seg: 5, segY: 4 }));
      const g = new THREE.ShapeGeometry(heartPath(new THREE.Shape(), 0.035), 5);
      m.add(g, '#f2c75c', 0, 0.335, front(0, 0.335, 0.016, R));
      break;
    }
    case 'corbata': {
      const c = look.shirt && new THREE.Color(look.shirt).getHSL({}).h > 0.9 ? '#26345e' : '#c94a5a';
      m.box(0.06, 0.05, 0.03, c, 0, 0.445, front(0, 0.445, 0.008, R), { r: 0.012 });
      m.box(0.07, 0.2, 0.018, c, 0, 0.315, front(0, 0.315, 0.01, R), { r: 0.012 });
      m.box(0.05, 0.05, 0.018, c, 0, 0.215, front(0, 0.215, 0.01, R), { rz: Math.PI / 4 });
      break;
    }
    case 'monito': {
      const z = front(0, 0.45, 0.02, R);
      m.cone(0.045, 0.08, '#25232b', -0.045, 0.45, z, { rz: Math.PI / 2, seg: 6 });
      m.cone(0.045, 0.08, '#25232b', 0.045, 0.45, z, { rz: -Math.PI / 2, seg: 6 });
      m.sphere(0.022, '#25232b', 0, 0.45, z + 0.005, { seg: 6, segY: 4 });
      break;
    }
    case 'mascada':
      m.torus(0.2, 0.045, '#ff9ec4', 0, 0.47, 0.02, { rx: Math.PI / 2, segT: 18, segR: 6 });
      m.box(0.07, 0.16, 0.03, '#ff9ec4', -0.1, 0.36, front(-0.1, 0.36, 0.012, R), { rz: 0.18, r: 0.02 });
      m.sphere(0.03, '#ffffff', -0.1, 0.44, front(-0.1, 0.44, 0.03, R), { seg: 6, segY: 4 });
      break;
  }
}
