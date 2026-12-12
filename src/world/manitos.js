// Logo de "Manitos de Amor", la fundación de Nayo, dibujado con código:
// círculo azul con aro amarillo, un corazón amarillo al centro y cinco
// manitas de colores alrededor, con rayitos entre ellas.
import * as THREE from 'three';

const HANDS = [
  { a: -90, c: '#ff6fa0' }, // arriba, rosa
  { a: -18, c: '#ff8a3d' }, // derecha, naranja
  { a: 54, c: '#3cc97f' }, // abajo derecha, verde
  { a: 126, c: '#ffffff' }, // abajo izquierda, blanca
  { a: 198, c: '#a36cf0' }, // izquierda, morada
];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// una manita apuntando hacia arriba, con la muñeca en (0,0)
function hand(ctx, s) {
  rr(ctx, -13 * s, -30 * s, 26 * s, 30 * s, 8 * s);
  ctx.fill();
  const fingers = [[-11, 20], [-4.5, 24], [2, 23], [8.5, 19]];
  for (const [x, h] of fingers) {
    rr(ctx, x * s - 0.2 * s, (-30 - h) * s + 4 * s, 5.6 * s, (h + 2) * s, 2.8 * s);
    ctx.fill();
  }
  // pulgar
  ctx.save();
  ctx.translate(12 * s, -12 * s);
  ctx.rotate(0.7);
  rr(ctx, -3 * s, -16 * s, 6 * s, 18 * s, 3 * s);
  ctx.fill();
  ctx.restore();
}

function heart(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + 22 * s);
  ctx.bezierCurveTo(cx - 34 * s, cy - 2 * s, cx - 22 * s, cy - 30 * s, cx, cy - 14 * s);
  ctx.bezierCurveTo(cx + 22 * s, cy - 30 * s, cx + 34 * s, cy - 2 * s, cx, cy + 22 * s);
  ctx.closePath();
}

export function drawManitos(size = 256, { ring = true, bg = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const c = size / 2, s = size / 256;
  if (bg) {
    ctx.fillStyle = '#2a6fe0';
    ctx.beginPath();
    ctx.arc(c, c, c - 2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ring) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.arc(c, c, c - 14 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  // rayitos entre las manos
  ctx.lineCap = 'round';
  for (const H of HANDS) {
    const a = ((H.a + 36) * Math.PI) / 180;
    ctx.strokeStyle = H.c;
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 56 * s, c + Math.sin(a) * 56 * s);
    ctx.lineTo(c + Math.cos(a) * 70 * s, c + Math.sin(a) * 70 * s);
    ctx.stroke();
  }
  // manitas
  for (const H of HANDS) {
    const a = (H.a * Math.PI) / 180;
    ctx.save();
    ctx.translate(c + Math.cos(a) * 40 * s, c + Math.sin(a) * 40 * s);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = H.c;
    hand(ctx, 1.25 * s);
    ctx.restore();
  }
  // corazón con borde blanco
  heart(ctx, c, c + 4 * s, 1.45 * s);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  heart(ctx, c, c + 4 * s, 1.18 * s);
  ctx.fillStyle = '#ffcd3c';
  ctx.fill();
  return cv;
}

let tex = null;
export function manitosTexture() {
  if (!tex) {
    tex = new THREE.CanvasTexture(drawManitos(256));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    tex.userData.shared = true;
  }
  return tex;
}
