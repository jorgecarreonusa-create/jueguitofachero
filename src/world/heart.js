// El corazón de madera: un marco en forma de corazón, hueco por dentro, con una
// tabla de madera atravesada a la mitad donde se pueden sentar los dos.
// En el borde lleva tallado "Siempre serás mi chiquilla" y un corazoncito, y en
// el frente de la tabla, "15 de julio". Vive siempre en la cuevita detrás de la
// cascada.
import * as THREE from 'three';
import { heartPath } from './models.js';
import { makeWoodTexture } from './textures.js';
import { HEART } from '../../shared/constants.js';

export const HEART_K = 1.6; // tamaño del corazón (alto total ≈ 1.81·K)
const INNER = 0.8; // escala del hueco
const TIP_Y = HEART.y + 0.12; // la punta descansa en una basecita de madera
export const HEART_POS = new THREE.Vector3(HEART.x + 0.5, TIP_Y + 0.95 * HEART_K, HEART.z + 0.5);
export const HEART_DATE = '15 de julio';
export const HEART_WORDS = 'Siempre serás mi chiquilla';

// La tabla para sentarse, a la mitad del corazón.
const PLANK_YN = -0.22; // altura normalizada dentro de la forma
const PLANK_H = 0.16;
const PLANK_D = 0.36;
const PLANK_L = 2.2;
const PLANK_Y = HEART_POS.y + PLANK_YN * HEART_K;
export const HEART_SEAT = {
  x: HEART_POS.x,
  z: HEART_POS.z,
  top: PLANK_Y + PLANK_H / 2,
  spots: [-0.36, 0.36],
};
// mitad del grosor del marco (para que nadie lo atraviese caminando)
export const HEART_HALF_DEPTH = 0.15;
export const HEART_HALF_WIDTH = 0.95 * HEART_K + 0.05;

const FONT = `900 %spx ui-rounded, 'Nunito', 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif`;

// Puntos de control del corazón (mismas curvas que heartPath).
const HP = [
  [0, -0.95], [-0.15, -0.78], [-0.95, -0.35], [-0.95, 0.18],
  [-0.95, 0.62], [-0.55, 0.86], [-0.28, 0.86],
  [-0.1, 0.86], [0, 0.72], [0, 0.58],
  [0, 0.72], [0.1, 0.86], [0.28, 0.86],
  [0.55, 0.86], [0.95, 0.62], [0.95, 0.18],
  [0.95, -0.35], [0.15, -0.78], [0, -0.95],
];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function bez(a, b, c, d, t) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

// Muestras del contorno a escala s (coordenadas normalizadas).
function sampleHeart(s, per = 120) {
  const pts = [];
  for (let i = 0; i + 3 < HP.length; i += 3) {
    const [a, b, c, d] = [HP[i], HP[i + 1], HP[i + 2], HP[i + 3]];
    for (let k = i === 0 ? 0 : 1; k <= per; k++) {
      const t = k / per;
      pts.push({ x: bez(a[0], b[0], c[0], d[0], t) * s, y: bez(a[1], b[1], c[1], d[1], t) * s, seg: i / 3 });
    }
  }
  return pts;
}

function heartCanvasPath(g, P, s, jitter = 0, rnd = Math.random) {
  const j = () => 1 + (rnd() - 0.5) * jitter;
  g.beginPath();
  const p0 = P(HP[0][0] * s, HP[0][1] * s);
  g.moveTo(p0[0], p0[1]);
  for (let i = 1; i < HP.length; i += 3) {
    const k1 = s * j(), k2 = s * j();
    const a = P(HP[i][0] * k1, HP[i][1] * k1);
    const b = P(HP[i + 1][0] * k2, HP[i + 1][1] * k2);
    const c = P(HP[i + 2][0] * s, HP[i + 2][1] * s);
    g.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]);
  }
  g.closePath();
}

function carveText(g, ch, x, y, ang) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = 'rgba(255,230,192,0.8)';
  g.fillText(ch, 1.5, 2.5);
  g.fillStyle = '#4a2612';
  g.fillText(ch, 0, 0);
  g.fillStyle = 'rgba(28,10,2,0.38)';
  g.fillText(ch, -1, -1.6);
  g.restore();
}

function smallHeart(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.95);
  g.bezierCurveTo(x - s * 0.15, y + s * 0.78, x - s * 0.95, y + s * 0.35, x - s * 0.95, y - s * 0.18);
  g.bezierCurveTo(x - s * 0.95, y - s * 0.62, x - s * 0.55, y - s * 0.86, x - s * 0.28, y - s * 0.86);
  g.bezierCurveTo(x - s * 0.1, y - s * 0.86, x, y - s * 0.72, x, y - s * 0.58);
  g.bezierCurveTo(x, y - s * 0.72, x + s * 0.1, y - s * 0.86, x + s * 0.28, y - s * 0.86);
  g.bezierCurveTo(x + s * 0.55, y - s * 0.86, x + s * 0.95, y - s * 0.62, x + s * 0.95, y - s * 0.18);
  g.bezierCurveTo(x + s * 0.95, y + s * 0.35, x + s * 0.15, y + s * 0.78, x, y + s * 0.95);
  g.closePath();
}

// Corazoncito tallado y pintado de rosita.
function paintedHeart(g, x, y, s) {
  smallHeart(g, x + 1.5, y + 2.5, s);
  g.fillStyle = 'rgba(255,230,192,0.8)';
  g.fill();
  smallHeart(g, x, y, s);
  g.fillStyle = '#5a2a16';
  g.fill();
  smallHeart(g, x, y + 0.5, s * 0.78);
  g.fillStyle = '#e0566f';
  g.fill();
  smallHeart(g, x - s * 0.22, y - s * 0.3, s * 0.22);
  g.fillStyle = 'rgba(255,220,225,0.7)';
  g.fill();
}

// Frente del marco: veta de madera que sigue la curva del corazón + tallados.
function frameTexture() {
  const W = 1024, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const P = (x, y) => [W / 2 + (x * W) / 2, H / 2 - (y * H) / 2];
  const rnd = seeded(715);
  g.fillStyle = '#c58a58';
  g.fillRect(0, 0, W, H);
  // veta: corazones concéntricos con variaciones
  for (let s = INNER - 0.04; s <= 1.04; s += 0.0042) {
    const dark = rnd() < 0.55;
    g.strokeStyle = dark ? `rgba(112,62,28,${0.08 + rnd() * 0.2})` : `rgba(255,222,172,${0.05 + rnd() * 0.14})`;
    g.lineWidth = 1 + rnd() * 3.2;
    heartCanvasPath(g, P, s + (rnd() - 0.5) * 0.003, 0.012, rnd);
    g.stroke();
  }
  // nuditos de la madera
  const mid = sampleHeart((1 + INNER) / 2, 60);
  for (const f of [0.06, 0.33, 0.62, 0.9]) {
    const p = mid[Math.floor(f * (mid.length - 1))];
    const [x, y] = P(p.x, p.y);
    for (let r = 3; r < 15; r += 3) {
      g.strokeStyle = `rgba(92,48,20,${0.35 - r * 0.018})`;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x, y, r * 1.5, r, rnd() * Math.PI, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // bordes un poquito más oscuros (desgaste) y brillo cálido
  g.lineWidth = 14;
  g.strokeStyle = 'rgba(90,46,18,0.22)';
  heartCanvasPath(g, P, 1.0);
  g.stroke();
  heartCanvasPath(g, P, INNER);
  g.stroke();
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(255,226,180,0.25)';
  heartCanvasPath(g, P, 0.975);
  g.stroke();

  // texto tallado a lo largo de los lóbulos
  const sm = (1 + INNER) / 2 + 0.008;
  const pts = sampleHeart(sm, 240);
  const L = [0];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = P(pts[i - 1].x, pts[i - 1].y);
    const [bx, by] = P(pts[i].x, pts[i].y);
    L.push(L[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  const at = (d) => {
    let i = 1;
    while (i < L.length - 1 && L[i] < d) i++;
    const t = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    const [ax, ay] = P(pts[i - 1].x, pts[i - 1].y);
    const [bx, by] = P(pts[i].x, pts[i].y);
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, ang: Math.atan2(by - ay, bx - ax) };
  };
  // ápices de los lóbulos y la muesca de en medio
  let apexL = 0, apexR = 0, bestL = -9, bestR = -9;
  pts.forEach((p, i) => {
    if (p.seg >= 1 && p.seg <= 2 && p.y > bestL) { bestL = p.y; apexL = i; }
    if (p.seg >= 3 && p.seg <= 4 && p.y > bestR) { bestR = p.y; apexR = i; }
  });
  const notch = pts.findIndex((p) => p.seg === 3) - 1; // fin del tramo que baja a la muesca
  g.font = FONT.replace('%s', 52);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const placeWord = (word, start, dir = 1) => {
    const ws = [...word].map((ch) => g.measureText(ch).width * 1.02);
    const total = ws.reduce((a, b) => a + b, 0);
    let d = dir > 0 ? start : start - total;
    [...word].forEach((ch, i) => {
      const p = at(d + ws[i] / 2);
      carveText(g, ch, p.x, p.y, p.ang);
      d += ws[i];
    });
  };
  const [left, right] = ['Siempre serás', 'mi chiquilla'];
  // "Siempre serás" termina poco antes de la muesca; "mi chiquilla" empieza poco después
  const endL = L[apexL] + 0.5 * (L[notch] - L[apexL]);
  const startR = L[notch] + 0.5 * (L[apexR] - L[notch]);
  placeWord(left, endL, -1);
  placeWord(right, startR, 1);
  // corazoncito en la muesca
  const np = at(L[notch]);
  paintedHeart(g, np.x, np.y + 4, 21);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Veta recta para la tabla.
function plankCanvas(W, H, seed) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const rnd = seeded(seed);
  g.fillStyle = '#c08453';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < H * 0.9; i++) {
    const y = rnd() * H;
    const dark = rnd() < 0.6;
    g.strokeStyle = dark ? `rgba(110,60,26,${0.06 + rnd() * 0.16})` : `rgba(255,222,172,${0.05 + rnd() * 0.12})`;
    g.lineWidth = 1 + rnd() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    const amp = 1 + rnd() * 4;
    for (let x = 0; x <= W; x += 64) g.lineTo(x, y + Math.sin(x * 0.006 + i) * amp);
    g.stroke();
  }
  g.strokeStyle = 'rgba(90,46,18,0.3)';
  g.lineWidth = 6;
  g.strokeRect(0, 0, W, H);
  return c;
}

function plankFrontTexture() {
  const W = 1536, H = 112;
  const c = plankCanvas(W, H, 1507);
  const g = c.getContext('2d');
  g.font = FONT.replace('%s', 78);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const tw = g.measureText(HEART_DATE).width;
  carveText(g, HEART_DATE, W / 2, H / 2 + 3, 0);
  paintedHeart(g, W / 2 - tw / 2 - 46, H / 2 + 2, 20);
  paintedHeart(g, W / 2 + tw / 2 + 46, H / 2 + 2, 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,240,200,1)');
  grd.addColorStop(0.3, 'rgba(255,220,160,0.6)');
  grd.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(30, 8, 4, 48);
  g.fillRect(8, 30, 48, 4);
  return new THREE.CanvasTexture(c);
}

export class WoodenHeart {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.copy(HEART_POS);
    scene.add(this.group);
    const K = HEART_K;
    this.disposables = [];
    const keep = (x) => (this.disposables.push(x), x);

    // --- el marco (borde de madera con el hueco en medio) ---
    const shape = heartPath(new THREE.Shape(), K);
    shape.holes.push(heartPath(new THREE.Path(), K * INNER));
    const depth = 0.22;
    const geo = keep(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 3, curveSegments: 40 }));
    geo.translate(0, 0, -depth / 2);
    // separar tapas (frente / atrás) de los costados, y mapear las tapas a la textura
    const caps = geo.groups[0], sides = geo.groups[1];
    const half = caps.count / 2;
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const zA = pos.getZ(caps.start), zB = pos.getZ(caps.start + half);
    const frontFirst = zA > zB;
    for (let i = caps.start; i < caps.start + caps.count; i++) {
      const isFront = (i < caps.start + half) === frontFirst;
      const u = (pos.getX(i) / K + 1) / 2, v = (pos.getY(i) / K + 1) / 2;
      // atrás se espeja para que el texto también se lea desde ese lado
      uv.setXY(i, isFront ? u : 1 - u, v);
    }
    uv.needsUpdate = true;
    geo.clearGroups();
    geo.addGroup(frontFirst ? caps.start : caps.start + half, half, 0);
    geo.addGroup(frontFirst ? caps.start + half : caps.start, half, 0);
    geo.addGroup(sides.start, sides.count, 1);
    this.frontTex = keep(frameTexture());
    const sideCanvas = makeWoodTexture(256, 3);
    this.sideTex = keep(new THREE.CanvasTexture(sideCanvas));
    this.sideTex.colorSpace = THREE.SRGBColorSpace;
    this.sideTex.wrapS = this.sideTex.wrapT = THREE.RepeatWrapping;
    const lit = (map) => keep(new THREE.MeshLambertMaterial({ map, emissive: new THREE.Color('#ffe6cc'), emissiveMap: map, emissiveIntensity: 0.62 }));
    const matFront = lit(this.frontTex);
    const matSide = lit(this.sideTex);
    this.frame = new THREE.Mesh(geo, [matFront, matSide]);
    this.group.add(this.frame);

    // --- la tabla para sentarse ---
    const plankGeo = keep(new THREE.BoxGeometry(PLANK_L, PLANK_H, PLANK_D));
    this.plankFront = keep(plankFrontTexture());
    this.plankTop = keep(new THREE.CanvasTexture(plankCanvas(1024, 168, 2207)));
    this.plankTop.colorSpace = THREE.SRGBColorSpace;
    const mTop = lit(this.plankTop);
    const mFront = lit(this.plankFront);
    // orden de caras: +x, -x, +y, -y, +z (frente), -z
    this.plank = new THREE.Mesh(plankGeo, [matSide, matSide, mTop, mTop, mFront, mTop]);
    this.plank.position.set(0, PLANK_Y - HEART_POS.y, 0);
    this.group.add(this.plank);
    // dos tarugos que la sostienen al marco
    const pegGeo = keep(new THREE.CylinderGeometry(0.05, 0.05, PLANK_D + 0.04, 8));
    pegGeo.rotateX(Math.PI / 2);
    for (const sx of [-1, 1]) {
      const peg = new THREE.Mesh(pegGeo, matSide);
      peg.position.set(sx * (PLANK_L / 2 - 0.08), PLANK_Y - HEART_POS.y, 0);
      this.group.add(peg);
    }

    // --- basecita donde descansa la punta ---
    const baseGeo = keep(new THREE.BoxGeometry(0.8, 0.16, 0.5));
    const base = new THREE.Mesh(baseGeo, matSide);
    base.position.set(0, HEART.y + 0.08 - HEART_POS.y, 0);
    this.group.add(base);

    // brillo cálido detrás (se ve a través del hueco)
    const glowC = document.createElement('canvas');
    glowC.width = glowC.height = 128;
    const gg = glowC.getContext('2d');
    const grd = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,210,150,0.55)');
    grd.addColorStop(1, 'rgba(255,190,130,0)');
    gg.fillStyle = grd;
    gg.fillRect(0, 0, 128, 128);
    this.glowTex = keep(new THREE.CanvasTexture(glowC));
    const glowMat = keep(new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.glow = new THREE.Sprite(glowMat);
    this.glow.scale.setScalar(4.4);
    this.glow.position.set(0, 0.1, -0.45);
    this.group.add(this.glow);

    // pocas partículas brillantes alrededor
    const n = 18;
    this.sp = [];
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.sp.push({ a: Math.random() * Math.PI * 2, r: 1.25 + Math.random() * 0.6, y: (Math.random() - 0.4) * 2.2, s: 0.25 + Math.random() * 0.45 });
    this.spGeo = keep(new THREE.BufferGeometry());
    this.spGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.spTex = keep(sparkleTexture());
    this.spMat = keep(new THREE.PointsMaterial({ size: 0.16, map: this.spTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b0 }));
    this.points = new THREE.Points(this.spGeo, this.spMat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // luz cálida suave (solo afecta modelos cercanos)
    this.light = new THREE.PointLight(0xffc890, 1.4, 6, 2);
    this.light.position.set(0, 0.1, 1.1);
    this.group.add(this.light);
    this.t = 0;
  }

  update(dt, camPos) {
    this.t += dt;
    // si está lejos, nos ahorramos el trabajo
    const far = camPos && camPos.distanceToSquared(HEART_POS) > 900;
    this.points.visible = !far;
    this.light.visible = !far;
    if (far) return;
    const arr = this.spGeo.attributes.position.array;
    this.sp.forEach((p, i) => {
      p.a += dt * p.s;
      arr[i * 3] = Math.cos(p.a) * p.r;
      arr[i * 3 + 1] = p.y + Math.sin(this.t * p.s * 2 + i) * 0.12;
      arr[i * 3 + 2] = Math.sin(p.a) * 0.5;
    });
    this.spGeo.attributes.position.needsUpdate = true;
    this.glow.material.opacity = 0.75 + Math.sin(this.t * 1.6) * 0.2;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose?.();
    this.disposables = [];
  }
}
