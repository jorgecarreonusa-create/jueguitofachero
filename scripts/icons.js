// Genera los íconos PNG de la app (sin imágenes externas): una islita flotante
// sobre nubes con fondo pastel. Se ejecuta antes de compilar.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('public/icons');
fs.mkdirSync(OUT, { recursive: true });

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function draw(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const top = hex('#ffd6e8'), bot = hex('#c9d8ff');
  const S = maskable ? 0.78 : 0.95; // zona segura para íconos "maskable"
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // coordenadas normalizadas -1..1 centradas
      const x = ((px + 0.5) / size - 0.5) * 2 / S;
      const y = ((py + 0.5) / size - 0.5) * 2 / S;
      let c = mix(top, bot, clamp((py / size), 0, 1));
      // brillo suave
      const g = Math.exp(-((x + 0.3) ** 2 + (y + 0.45) ** 2) * 2.5) * 0.35;
      c = mix(c, [255, 255, 255], g);
      // nubes de abajo
      const clouds = [[-0.55, 0.62, 0.3], [-0.15, 0.7, 0.32], [0.3, 0.66, 0.3], [0.65, 0.6, 0.25], [0.05, 0.55, 0.22]];
      for (const [cx, cy, r] of clouds) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r) c = mix(c, [255, 255, 255], clamp((r - d) * 30, 0, 1));
      }
      // isla: parte de roca (cono invertido)
      const iy = y + 0.05;
      if (iy > -0.05 && iy < 0.55) {
        const half = 0.62 * (1 - (iy + 0.05) / 0.6) ** 0.9;
        if (Math.abs(x) < half) {
          const shade = 0.85 + 0.15 * (x / 0.62);
          c = mix(hex('#c9b6e8'), hex('#a796d6'), clamp(iy * 1.6, 0, 1)).map((v) => v * shade);
          if (iy < 0.06) c = hex('#d8a982');
        }
      }
      // pasto (elipse)
      const ge = ((x) / 0.66) ** 2 + ((iy + 0.06) / 0.12) ** 2;
      if (ge < 1 && iy < 0.02) c = mix(hex('#a6ebbd'), hex('#8fd9a8'), clamp((iy + 0.18) * 4, 0, 1));
      // casita rosa
      if (x > -0.32 && x < -0.02 && iy > -0.38 && iy < -0.1) c = hex('#ffb3c7');
      if (x > -0.22 && x < -0.12 && iy > -0.24 && iy < -0.1) c = hex('#c98d5b');
      if (iy > -0.56 && iy <= -0.38 && Math.abs(x + 0.17) < (iy + 0.58) * 0.95) c = hex('#ff8f9e');
      // arbolito
      const tr = Math.hypot(x - 0.3, iy + 0.36);
      if (x > 0.27 && x < 0.33 && iy > -0.28 && iy < -0.08) c = hex('#b08463');
      if (tr < 0.17) c = mix(hex('#bff2cf'), hex('#8fd9a8'), clamp((iy + 0.5) * 3, 0, 1));
      // estrellita
      const sx = x - 0.55, sy = y + 0.6;
      const ang = Math.atan2(sy, sx), rr = Math.hypot(sx, sy);
      const star = 0.1 * (0.55 + 0.45 * Math.cos(ang * 5));
      if (rr < star) c = hex('#ffe27a');
      const o = (py * size + px) * 4;
      buf[o] = clamp(Math.round(c[0]), 0, 255);
      buf[o + 1] = clamp(Math.round(c[1]), 0, 255);
      buf[o + 2] = clamp(Math.round(c[2]), 0, 255);
      buf[o + 3] = 255;
    }
  }
  return png(size, size, buf);
}

for (const [name, size, mask] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
  ['favicon-32.png', 32, false],
]) {
  fs.writeFileSync(path.join(OUT, name), draw(size, mask));
}
console.log('íconos generados en public/icons');
