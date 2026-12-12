// Texturas pastel pintadas con código (sin imágenes externas).
import * as THREE from 'three';
import { BLOCKS } from '../../shared/blocks.js';
import { mulberry32 } from '../../shared/rng.js';
import { hexToRgb } from '../core/util.js';

const T = 16; // píxeles por tile
const GRID = 16; // tiles por lado
const SIZE = T * GRID;

function rgb(hex) {
  return hexToRgb(hex);
}
function shade(c, f) {
  return [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
}
function mixc(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

class TileCanvas {
  constructor(data, ox, oy, rnd) {
    this.d = data;
    this.ox = ox;
    this.oy = oy;
    this.rnd = rnd;
  }
  set(x, y, c, a = 255) {
    if (x < 0 || y < 0 || x >= T || y >= T) return;
    const i = ((this.oy + y) * SIZE + this.ox + x) * 4;
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = a;
  }
  get(x, y) {
    const i = ((this.oy + y) * SIZE + this.ox + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  fill(c, noise = 0.06, a = 255) {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) this.set(x, y, shade(c, 1 + (this.rnd() - 0.5) * 2 * noise), a);
  }
  clear() {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) this.set(x, y, [0, 0, 0], 0);
  }
}

const P = {
  pasto_top(t) {
    t.fill(rgb('#a6e8b8'), 0.06);
    for (let i = 0; i < 18; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#c4f3d0'));
    for (let i = 0; i < 10; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#8fd9a8'));
  },
  pasto_side(t) {
    P.tierra(t);
    for (let x = 0; x < T; x++) {
      const h = 3 + (t.rnd() * 3 | 0);
      for (let y = 0; y < h; y++) t.set(x, y, shade(rgb('#a6e8b8'), 1 + (t.rnd() - 0.5) * 0.1));
    }
  },
  tierra(t) {
    t.fill(rgb('#d9b391'), 0.07);
    for (let i = 0; i < 12; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#c49a77'));
    for (let i = 0; i < 6; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#ecc9a8'));
  },
  piedra(t) {
    t.fill(rgb('#c4bfd6'), 0.05);
    for (let i = 0; i < 6; i++) {
      const x = t.rnd() * 13 | 0, y = t.rnd() * 13 | 0;
      t.set(x, y, rgb('#aaa4c2'));
      t.set(x + 1, y, rgb('#aaa4c2'));
      t.set(x, y + 1, rgb('#d8d4e6'));
    }
  },
  piedra_musgo(t) {
    P.piedra(t);
    for (let i = 0; i < 40; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, shade(rgb('#9fd8b0'), 0.95 + t.rnd() * 0.1));
  },
  arena(t) {
    t.fill(rgb('#fbeccb'), 0.04);
    for (let i = 0; i < 16; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#f1dcae'));
  },
  tronco_side(t) {
    t.fill(rgb('#c49674'), 0.05);
    for (let x = 0; x < T; x += 3 + (t.rnd() * 2 | 0)) for (let y = 0; y < T; y++) if (t.rnd() < 0.85) t.set(x, y, rgb('#a87a5a'));
  },
  tronco_top(t) {
    t.fill(rgb('#ecc9a0'), 0.03);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d > 7) t.set(x, y, rgb('#a87a5a'));
        else if (Math.floor(d) % 3 === 0) t.set(x, y, rgb('#d9ae84'));
      }
  },
  hojas(t) {
    t.fill(rgb('#93dcab'), 0.08);
    for (let i = 0; i < 20; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#bdf0cc'));
    for (let i = 0; i < 14; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#78c896'));
  },
  hojas_rosas(t) {
    t.fill(rgb('#ffbfd6'), 0.07);
    for (let i = 0; i < 22; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#ffe1ec'));
    for (let i = 0; i < 12; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#ff9fc0'));
  },
  hojas_lavanda(t) {
    t.fill(rgb('#d6c6ff'), 0.07);
    for (let i = 0; i < 22; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#ece4ff'));
    for (let i = 0; i < 12; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, rgb('#b9a4f0'));
  },
  tablones(t, base = '#e8c39a', line = '#c99d74') {
    t.fill(rgb(base), 0.04);
    for (let y = 0; y < T; y++) {
      if (y % 4 === 3) for (let x = 0; x < T; x++) t.set(x, y, rgb(line));
      const off = (y >> 2) % 2 ? 4 : 11;
      if (y % 4 !== 3) t.set(off, y, rgb(line));
    }
  },
  tablones_blancos(t) {
    P.tablones(t, '#fcf6ee', '#e6dccd');
  },
  ladrillo(t, base, mortar) {
    t.fill(rgb(base), 0.05);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const row = y >> 2;
        const off = row % 2 ? 4 : 0;
        if (y % 4 === 3 || (x + off) % 8 === 7) t.set(x, y, rgb(mortar));
      }
    }
    for (let i = 0; i < 6; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, shade(rgb(base), 1.08));
  },
  ladrillo_rosa: (t) => P.ladrillo(t, '#ffbcd0', '#fff0f5'),
  ladrillo_celeste: (t) => P.ladrillo(t, '#b3dcff', '#f0f8ff'),
  ladrillo_lavanda: (t) => P.ladrillo(t, '#d5c3f7', '#f6f0ff'),
  ladrillo_menta: (t) => P.ladrillo(t, '#b2efd5', '#f0fff8'),
  ladrillo_crema: (t) => P.ladrillo(t, '#fbedcb', '#fffaf0'),
  vidrio(t, tint = [230, 246, 255]) {
    t.clear();
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const edge = x === 0 || y === 0 || x === T - 1 || y === T - 1;
        if (edge) t.set(x, y, shade(tint, 0.92), 235);
        else t.set(x, y, tint, 70);
      }
    for (let i = 3; i < 8; i++) t.set(i, 11 - i, [255, 255, 255], 200);
    for (let i = 5; i < 9; i++) t.set(i + 2, 12 - i, [255, 255, 255], 160);
  },
  vidrio_rosa: (t) => P.vidrio(t, [255, 214, 230]),
  nube(t) {
    t.fill([255, 255, 255], 0.015);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const v = Math.sin(x * 0.8) * Math.cos(y * 0.7) * 0.5 + 0.5;
        if (v < 0.2) t.set(x, y, [240, 244, 255]);
      }
  },
  algodon(t, base) {
    t.fill(rgb(base), 0.03);
    for (let y = 0; y < T; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < T; x += 4) t.set(x, y, shade(rgb(base), 1.07));
  },
  algodon_rosa: (t) => P.algodon(t, '#ffc8dd'),
  algodon_celeste: (t) => P.algodon(t, '#c3e6ff'),
  algodon_amarillo: (t) => P.algodon(t, '#fff1ad'),
  algodon_lavanda: (t) => P.algodon(t, '#e0d0ff'),
  lampara(t) {
    t.fill(rgb('#fff3c4'), 0.02);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (x === 0 || y === 0 || x === T - 1 || y === T - 1) t.set(x, y, rgb('#e8c39a'));
        else t.set(x, y, mixc(rgb('#fffdf0'), rgb('#ffe08a'), Math.min(1, d / 7)));
      }
  },
  lampara_estrella(t) {
    t.fill(rgb('#d9ccff'), 0.03);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const dx = x - 7.5, dy = y - 7.5;
        const a = Math.atan2(dy, dx), r = Math.hypot(dx, dy);
        if (r < 3.2 + 3.2 * Math.max(0, Math.cos(a * 5 + 1.57))) t.set(x, y, rgb('#fff6b8'));
      }
  },
  flor(t, petal, center = '#ffe27a') {
    t.clear();
    for (let y = 8; y < T; y++) t.set(7, y, rgb('#7ccf97'));
    t.set(6, 12, rgb('#7ccf97'));
    t.set(5, 11, rgb('#9fe3b0'));
    t.set(8, 13, rgb('#7ccf97'));
    t.set(9, 12, rgb('#9fe3b0'));
    const P2 = rgb(petal);
    for (const [x, y] of [[7, 2], [6, 3], [7, 3], [8, 3], [5, 4], [6, 4], [8, 4], [9, 4], [5, 5], [6, 5], [8, 5], [9, 5], [6, 6], [7, 6], [8, 6], [7, 7]]) t.set(x, y, P2);
    t.set(7, 4, rgb(center));
    t.set(7, 5, rgb(center));
  },
  flor_rosa: (t) => P.flor(t, '#ff9ec4'),
  flor_amarilla: (t) => P.flor(t, '#ffe27a', '#ffad5c'),
  flor_celeste: (t) => P.flor(t, '#9fd4ff'),
  rosa_roja(t) {
    t.clear();
    const G = rgb('#5fbf7f'), G2 = rgb('#8fdca0');
    for (let y = 7; y < T; y++) t.set(7, y, G);
    for (const [x, y] of [[5, 10], [6, 10], [6, 11], [8, 12], [9, 12], [9, 11], [10, 11]]) t.set(x, y, G2);
    const C = { R: rgb('#e0314f'), D: rgb('#a8182f'), L: rgb('#ff6b81') };
    const shape = ['..RRRR..', '.RRLRRR.', 'RRDDRRLR', 'RDRRDRRR', 'RRDDRDRR', '.RRRRRR.', '..RRRR..'];
    shape.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && t.set(4 + i, 1 + j, C[c])));
  },
  tulipan_rosa(t) {
    t.clear();
    const G = rgb('#5fbf7f'), G2 = rgb('#7fd49a');
    for (let y = 7; y < T; y++) t.set(7, y, G);
    for (const [x, y] of [[6, 14], [5, 13], [5, 12], [4, 11], [4, 10], [8, 14], [9, 13], [9, 12], [10, 11]]) t.set(x, y, G2);
    const C = { P: rgb('#ff8fb8'), D: rgb('#e8689a'), L: rgb('#ffc2d8') };
    const shape = ['L..P..D', 'LP.P.PD', 'LPPPPPD', 'LPPLPPD', 'LPPPPPD', '.PPPPD.', '..DPD..'];
    shape.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && t.set(4 + i, 1 + j, C[c])));
  },
  florecita(t) {
    t.clear();
    const spots = [[3, 11], [11, 12], [7, 9], [5, 14], [12, 8]];
    for (const [x, y] of spots) {
      for (let yy = y + 1; yy < T; yy++) t.set(x, yy, rgb('#8fdca0'));
      t.set(x, y, [255, 252, 240]);
      t.set(x - 1, y, [255, 252, 240]);
      t.set(x + 1, y, [255, 252, 240]);
      t.set(x, y - 1, [255, 252, 240]);
      t.set(x, y + 1 < T ? y + 1 : y, [255, 232, 140]);
      t.set(x, y, [255, 225, 120]);
    }
  },
  pasto_alto(t) {
    t.clear();
    for (let i = 0; i < 9; i++) {
      const x = 1 + i * 1.7 | 0;
      const hgt = 6 + (t.rnd() * 8 | 0);
      for (let y = T - 1; y > T - hgt; y--) t.set(x + ((T - y) > hgt - 3 ? (i % 2 ? 1 : -1) : 0), y, shade(rgb('#9fe3b0'), 0.9 + t.rnd() * 0.2));
    }
  },
  tejas(t) {
    t.fill(rgb('#ffa3a3'), 0.04);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const row = y >> 2;
        const lx = (x + (row % 2 ? 2 : 0)) % 4;
        if (y % 4 === 3) t.set(x, y, rgb('#e88585'));
        else if (lx === 0) t.set(x, y, rgb('#f29393'));
        else if (y % 4 === 0) t.set(x, y, rgb('#ffbdbd'));
      }
  },
  cristal_estelar(t) {
    t.fill(rgb('#c9bbff'), 0.05);
    for (let i = 0; i < 5; i++) {
      const x = t.rnd() * 12 + 2 | 0, y = t.rnd() * 12 + 2 | 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) t.set(x + dx, y + dy, [255, 255, 255]);
    }
    for (let y = 0; y < T; y++) t.set(y, y, rgb('#e6deff'));
  },
  miel(t) {
    t.fill(rgb('#ffd57a'), 0.04);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const hx = (x + (Math.floor(y / 4) % 2) * 2) % 4;
        if (y % 4 === 0 || hx === 0) t.set(x, y, rgb('#f2b84b'));
      }
  },
  hongo(t) {
    t.clear();
    for (let y = 9; y < T; y++) {
      t.set(7, y, [255, 248, 235]);
      t.set(8, y, [255, 248, 235]);
    }
    for (let y = 4; y < 9; y++)
      for (let x = 3; x < 13; x++) {
        if (Math.hypot((x - 7.5) / 5, (y - 8.5) / 4.5) < 1) t.set(x, y, rgb('#ff8fa3'));
      }
    t.set(5, 6, [255, 255, 255]);
    t.set(9, 5, [255, 255, 255]);
    t.set(10, 7, [255, 255, 255]);
  },
  piedra_lisa(t) {
    t.fill(rgb('#e2ddef'), 0.03);
    for (let i = 0; i < T; i++) {
      t.set(i, 0, rgb('#cfc8e2'));
      t.set(0, i, rgb('#cfc8e2'));
      t.set(i, T - 1, rgb('#f2effa'));
      t.set(T - 1, i, rgb('#f2effa'));
    }
  },
  caramelo(t) {
    t.fill(rgb('#ffe3f1'), 0.02);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (((x + y) >> 2) % 2 === 0) t.set(x, y, rgb('#ff9fcf'));
  },
  brote(t) {
    t.clear();
    for (let y = 7; y < T; y++) t.set(7, y, rgb('#8a6a4a'));
    for (const [x, y] of [[5, 6], [6, 5], [6, 6], [8, 4], [9, 4], [9, 5], [8, 5], [7, 6], [4, 7], [10, 6]]) t.set(x, y, rgb('#8fe3a2'));
  },
  nieve(t) {
    t.fill(rgb('#f6fbff'), 0.02);
    for (let i = 0; i < 6; i++) t.set(t.rnd() * T | 0, t.rnd() * T | 0, [220, 235, 255]);
  },
  // tiles extra para cosas del juego
  blanco(t) {
    t.fill([255, 255, 255], 0);
  },
};

export class Atlas {
  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(SIZE, SIZE);
    this.slots = new Map();
    const names = new Set();
    for (const b of BLOCKS) if (b) for (const tn of b.tiles) names.add(tn);
    names.add('blanco');
    let i = 0;
    for (const name of names) {
      const painter = P[name];
      if (!painter) continue;
      const ox = (i % GRID) * T, oy = Math.floor(i / GRID) * T;
      const rnd = mulberry32(i * 977 + 13);
      painter(new TileCanvas(img.data, ox, oy, rnd));
      this.slots.set(name, i);
      i++;
    }
    ctx.putImageData(img, 0, 0);
    this.canvas = canvas;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.uvCache = new Map();
    this.iconCache = new Map();
  }

  uv(name) {
    let r = this.uvCache.get(name);
    if (r) return r;
    const i = this.slots.get(name) ?? this.slots.get('blanco');
    const eps = 0.02 / SIZE;
    const u0 = ((i % GRID) * T) / SIZE + eps, v0 = (Math.floor(i / GRID) * T) / SIZE + eps;
    r = [u0, v0, u0 + T / SIZE - 2 * eps, v0 + T / SIZE - 2 * eps];
    this.uvCache.set(name, r);
    return r;
  }

  // Tiles de un bloque para cada cara: [arriba, lados, abajo]
  faceTiles(b) {
    const t = b.tiles;
    if (t.length === 1) return [t[0], t[0], t[0]];
    if (t.length === 2) return [t[0], t[1], t[0]];
    return t;
  }

  drawTile(ctx, name, dx, dy, dw, dh) {
    const i = this.slots.get(name) ?? 0;
    ctx.drawImage(this.canvas, (i % GRID) * T, Math.floor(i / GRID) * T, T, T, dx, dy, dw, dh);
  }

  // Ícono isométrico de un bloque para la interfaz (dataURL).
  blockIcon(id, size = 64) {
    if (this.iconCache.has(id)) return this.iconCache.get(id);
    const b = BLOCKS[id];
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (!b || b.pass === 'model') {
      this.iconCache.set(id, c.toDataURL());
      return c.toDataURL();
    }
    if (b.pass === 'cross') {
      this.drawTile(ctx, b.tiles[0], size * 0.1, size * 0.05, size * 0.8, size * 0.8);
    } else {
      const [top, side] = this.faceTiles(b);
      const s = size * 0.42;
      const cx = size / 2, cy = size * 0.3;
      // cara de arriba
      ctx.save();
      ctx.setTransform(s / T, (s / T) * 0.5, -(s / T), (s / T) * 0.5, cx, cy - s * 0.5);
      this.drawTile(ctx, top, 0, 0, T, T);
      ctx.restore();
      // cara izquierda
      ctx.save();
      ctx.setTransform(s / T, (s / T) * 0.5, 0, s / T, cx - s, cy);
      this.drawTile(ctx, side, 0, 0, T, T);
      ctx.fillStyle = 'rgba(90,70,104,0.12)';
      ctx.fillRect(0, 0, T, T);
      ctx.restore();
      // cara derecha
      ctx.save();
      ctx.setTransform(s / T, -(s / T) * 0.5, 0, s / T, cx, cy + s * 0.5);
      this.drawTile(ctx, side, 0, 0, T, T);
      ctx.fillStyle = 'rgba(90,70,104,0.24)';
      ctx.fillRect(0, 0, T, T);
      ctx.restore();
    }
    const url = c.toDataURL();
    this.iconCache.set(id, url);
    return url;
  }
}

// Textura de agua que se repite (para estanque y cascada).
export function makeWaterTexture() {
  const S = 32;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = Math.sin((x / S) * Math.PI * 4 + Math.sin((y / S) * Math.PI * 2) * 2) * 0.5 + 0.5;
      const w = Math.sin((y / S) * Math.PI * 6 + x * 0.3) * 0.5 + 0.5;
      const i = (y * S + x) * 4;
      const k = v * 0.6 + w * 0.4;
      img.data[i] = 150 + k * 60;
      img.data[i + 1] = 210 + k * 35;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Textura de veta de madera para el corazón (cálida y "hecha a mano").
export function makeWoodTexture(size = 256, seed = 7) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rnd = mulberry32(seed);
  const knots = [
    [size * 0.3, size * 0.62, 18],
    [size * 0.72, size * 0.35, 12],
  ];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let wx = x + Math.sin(y * 0.03) * 8 + Math.sin(y * 0.11) * 2;
      for (const [kx, ky, kr] of knots) {
        const d = Math.hypot(x - kx, (y - ky) * 0.5);
        wx += (kr * 30) / (d + 10) * Math.sign(x - kx) * 0.3;
      }
      const ring = Math.sin(wx * 0.22) * 0.5 + 0.5;
      const fine = Math.sin(wx * 1.3 + y * 0.02) * 0.5 + 0.5;
      const n = rnd() * 0.06;
      const base = [196, 138, 92];
      const dark = [150, 96, 60];
      const t = ring * 0.55 + fine * 0.15 + n;
      const i = (y * size + x) * 4;
      img.data[i] = base[0] + (dark[0] - base[0]) * t;
      img.data[i + 1] = base[1] + (dark[1] - base[1]) * t;
      img.data[i + 2] = base[2] + (dark[2] - base[2]) * t;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}
