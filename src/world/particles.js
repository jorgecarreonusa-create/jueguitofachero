// Partículas baratas (un solo objeto Points con un búfer fijo).
import * as THREE from 'three';

const MAX = 600;

function spriteTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  return t;
}

function heartTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(32, 54);
  g.bezierCurveTo(8, 38, 4, 22, 16, 14);
  g.bezierCurveTo(24, 9, 31, 14, 32, 20);
  g.bezierCurveTo(33, 14, 40, 9, 48, 14);
  g.bezierCurveTo(60, 22, 56, 38, 32, 54);
  g.fill();
  return new THREE.CanvasTexture(c);
}

function starTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 11 : 28;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  return new THREE.CanvasTexture(c);
}

class Pool {
  constructor(scene, tex, blending = THREE.NormalBlending, size = 0.25) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.maxLife = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({ size, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending, sizeAttenuation: true, alphaTest: 0.05 });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.next = 0;
    this.scene = scene;
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -9999;
  }
  spawn(x, y, z, vx, vy, vz, color, life, grav) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r;
    this.col[i * 3 + 1] = color.g;
    this.col[i * 3 + 2] = color.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = grav;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -9999;
        continue;
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = Math.min(1, this.life[i] / this.maxLife[i] * 3);
      this.col[i * 3] *= 0.999 + 0 * f;
    }
    if (any || this.wasAny) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
    this.wasAny = any;
  }
  dispose() {
    this.scene.remove(this.points);
    this.geo.dispose();
    this.mat.map.dispose();
    this.mat.dispose();
  }
}

const tmpC = new THREE.Color();

export class Particles {
  constructor(scene, quality = 1) {
    this.q = quality;
    this.dots = new Pool(scene, spriteTex(), THREE.NormalBlending, 0.22);
    this.hearts = new Pool(scene, heartTex(), THREE.NormalBlending, 0.45);
    this.stars = new Pool(scene, starTex(), THREE.AdditiveBlending, 0.28);
  }
  setQuality(q) {
    this.q = q;
  }
  burst(x, y, z, color, n = 12, { speed = 3, life = 0.7, grav = 9, up = 2 } = {}) {
    tmpC.set(color);
    n = Math.max(2, Math.round(n * this.q));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
      this.dots.spawn(x, y, z, Math.cos(a) * s, up + Math.random() * speed, Math.sin(a) * s, tmpC, life * (0.6 + Math.random() * 0.6), grav);
    }
  }
  blockBreak(x, y, z, color) {
    tmpC.set(color);
    const n = Math.round(14 * this.q);
    for (let i = 0; i < n; i++) {
      const c = tmpC.clone().multiplyScalar(0.85 + Math.random() * 0.3);
      this.dots.spawn(x + Math.random(), y + Math.random(), z + Math.random(), (Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4, c, 0.6 + Math.random() * 0.3, 14);
    }
  }
  heartsUp(x, y, z, n = 8, color = '#ff8fb1') {
    tmpC.set(color);
    n = Math.max(3, Math.round(n * this.q));
    for (let i = 0; i < n; i++) {
      this.hearts.spawn(x + (Math.random() - 0.5) * 0.8, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, 1 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6, tmpC, 1.6 + Math.random() * 0.8, -0.2);
    }
  }
  sparkle(x, y, z, n = 10, color = '#fff6b8', spread = 0.8) {
    tmpC.set(color);
    n = Math.max(2, Math.round(n * this.q));
    for (let i = 0; i < n; i++) {
      this.stars.spawn(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5, tmpC, 0.6 + Math.random() * 0.6, 0.5);
    }
  }
  confetti(x, y, z, n = 30) {
    const cols = ['#ffb3c7', '#a9d8ff', '#cdb8f5', '#a8ecd0', '#ffe27a'];
    n = Math.round(n * this.q);
    for (let i = 0; i < n; i++) {
      tmpC.set(cols[i % cols.length]);
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4;
      this.dots.spawn(x, y, z, Math.cos(a) * s, 3 + Math.random() * 5, Math.sin(a) * s, tmpC, 1.2 + Math.random(), 7);
    }
  }
  update(dt) {
    this.dots.update(dt);
    this.hearts.update(dt);
    this.stars.update(dt);
  }
  dispose() {
    this.dots.dispose();
    this.hearts.dispose();
    this.stars.dispose();
  }
}
