// Eventos aleatorios de la isla: lluvia de estrellas, arcoíris y el comerciante.
// Se deciden con una semilla por "ranura" de tiempo del reloj compartido, así los
// dos teléfonos ven exactamente lo mismo sin mandarse nada extra.
import * as THREE from 'three';
import { mulberry32, hashStr } from '../../shared/rng.js';
import { ID, BLOCKS } from '../../shared/blocks.js';
import { MB, toonVC, textSprite, disposeObject } from '../world/models.js';
import { merchantPanel } from '../ui/panels.js';
import { SHOP, isUnlocked } from './progression.js';

const SLOT_MS = 7 * 60 * 1000;
const DUR = { fugaces: 160000, arcoiris: 150000, comerciante: 250000 };
const MERCHANT_POS = { x: 27.5, z: 35.5 };

let starTex = null;
function starTexture() {
  if (starTex) return starTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,250,210,0.9)');
  grd.addColorStop(1, 'rgba(255,230,150,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#ffe680';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 9 : 21;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.stroke();
  starTex = new THREE.CanvasTexture(c);
  starTex.colorSpace = THREE.SRGBColorSpace;
  return starTex;
}

function merchantModel() {
  const m = new MB();
  // carrito
  m.box(1.3, 0.55, 0.7, '#ffd1e0', 0, 0.55, 0, { r: 0.08 });
  m.box(1.36, 0.08, 0.76, '#fff7ea', 0, 0.86, 0, { r: 0.03 });
  for (const x of [-0.45, 0.45]) m.cyl(0.2, 0.2, 0.08, '#c9a27e', x, 0.22, 0.38, { rx: Math.PI / 2, seg: 14 });
  for (const x of [-0.6, 0.6]) m.cyl(0.03, 0.03, 0.9, '#fff7ea', x, 1.3, -0.25);
  for (let i = 0; i < 6; i++) m.box(0.24, 0.06, 0.8, i % 2 ? '#fff' : '#a9d8ff', -0.6 + i * 0.24, 1.78, -0.05, { rx: -0.25 });
  // frascos y paquetitos
  m.sphere(0.1, '#ffe27a', -0.4, 0.98, 0.1);
  m.sphere(0.1, '#cdb8f5', -0.15, 0.98, 0.15);
  m.box(0.18, 0.16, 0.18, '#a8ecd0', 0.2, 0.98, 0.12, { r: 0.04 });
  m.box(0.16, 0.2, 0.16, '#ffb3c7', 0.45, 1.0, 0.1, { r: 0.04 });
  // Don Algodón: una nubecita esponjosa con bigotito y sombrerito
  const bx = 0, by = 1.35, bz = -0.75;
  m.sphere(0.42, '#ffffff', bx, by, bz, { seg: 14 });
  m.sphere(0.3, '#fbfbff', bx - 0.35, by - 0.08, bz + 0.05);
  m.sphere(0.3, '#fbfbff', bx + 0.35, by - 0.08, bz + 0.05);
  m.sphere(0.26, '#ffffff', bx, by + 0.32, bz - 0.05);
  m.sphere(0.05, '#3d2a24', bx - 0.13, by + 0.08, bz + 0.38);
  m.sphere(0.05, '#3d2a24', bx + 0.13, by + 0.08, bz + 0.38);
  m.sphere(0.06, '#ffb3c7', bx - 0.25, by - 0.02, bz + 0.33, { sz: 0.4 });
  m.sphere(0.06, '#ffb3c7', bx + 0.25, by - 0.02, bz + 0.33, { sz: 0.4 });
  m.sphere(0.07, '#8a6a58', bx - 0.07, by - 0.06, bz + 0.4, { sx: 1.5, sy: 0.6, sz: 0.6 });
  m.sphere(0.07, '#8a6a58', bx + 0.07, by - 0.06, bz + 0.4, { sx: 1.5, sy: 0.6, sz: 0.6 });
  m.cyl(0.2, 0.22, 0.04, '#9c82e0', bx, by + 0.55, bz - 0.04, { seg: 16 });
  m.cyl(0.13, 0.14, 0.2, '#9c82e0', bx, by + 0.66, bz - 0.04, { seg: 16 });
  m.cyl(0.14, 0.14, 0.05, '#ffe27a', bx, by + 0.6, bz - 0.04, { seg: 16 });
  return m.mesh(toonVC());
}

// Lo que vende hoy: paquetes de bloques raros y algún antojito de la tienda con descuento.
function merchantItems(slot, data) {
  const r = mulberry32(hashStr('comerciante' + slot));
  const bundles = [
    [ID.cristal_estelar, 4, 30], [ID.miel, 6, 18], [ID.caramelo, 6, 22], [ID.nieve, 10, 15], [ID.hojas_lavanda, 8, 14],
    [ID.vidrio_rosa, 6, 20], [ID.lampara_estrella, 2, 28], [ID.algodon_amarillo, 8, 16], [ID.algodon_lavanda, 8, 16],
    [ID.hongo, 4, 12], [ID.piedra_lisa, 12, 14], [ID.tablones_blancos, 12, 14], [ID.farol, 1, 22], [ID.peluche, 1, 30],
    [ID.sombrilla, 1, 24], [ID.arco_flores, 1, 35], [ID.fuente, 1, 60], [ID.cama_mascota, 1, 20],
  ];
  const items = [];
  const pool = [...bundles];
  for (let i = 0; i < 4 && pool.length; i++) {
    const [id, n, cost] = pool.splice(Math.floor(r() * pool.length), 1)[0];
    items.push({ key: `m:${slot}:${id}`, type: 'bundle', name: `${n}× ${BLOCKS[id].name}`, cost, blockId: id, bundle: n, level: 1 });
  }
  const cos = SHOP.filter((s) => s.type !== 'recipe' && !isUnlocked(data, s.key));
  if (cos.length) {
    const it = cos[Math.floor(r() * cos.length)];
    items.push({ ...it, cost: Math.max(5, Math.round(it.cost * 0.7)), level: 1, name: `${it.name} (−30%)` });
  }
  return items;
}

export class IslandEvents {
  constructor(island) {
    this.island = island;
    this.scene = island.scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.cur = null;
    this.active = false;
    this.stars = [];
    this.merchant = null;
    this.t = 0;
  }

  plan(slot) {
    const seed = hashStr(`${this.island.world.seed}:${slot}`);
    const r = mulberry32(seed);
    const x = r();
    let type = 'none';
    if (x < 0.24) type = 'fugaces';
    else if (x < 0.44) type = 'arcoiris';
    else if (x < 0.66) type = 'comerciante';
    const start = slot * SLOT_MS + 15000;
    return { slot, type, start, end: start + (DUR[type] || 0), seed };
  }

  reset() {
    this.stop();
    this.cur = null;
  }

  update(dt, now) {
    this.t += dt;
    const slot = Math.floor(now / SLOT_MS);
    if (!this.cur || this.cur.slot !== slot) {
      this.stop();
      this.cur = this.plan(slot);
    }
    const c = this.cur;
    let on = c.type !== 'none' && now >= c.start && now < c.end;
    if (on && c.type === 'arcoiris' && this.island.isNight()) on = false;
    if (on && !this.active) this.begin(c);
    else if (!on && this.active) this.stop();
    if (!this.active) return;
    if (c.type === 'fugaces') this.updateStars(dt);
    if (this.merchant) {
      this.merchant.position.y = this.merchantY + Math.abs(Math.sin(this.t * 2)) * 0.03;
      this.merchantBody.rotation.y = Math.sin(this.t * 0.8) * 0.15;
    }
  }

  begin(c) {
    const isl = this.island, g = isl.game;
    this.active = true;
    if (c.type === 'arcoiris') {
      isl.sky.rainbowTarget = 1;
      if (isl.started) {
        g.ui.toast('🌈 ¡Salió un arcoíris!', 'sky', 3200);
        g.audio.sfx('sparkle');
      }
      g.album('ev:arcoiris');
    } else if (c.type === 'fugaces') {
      this.spawnStars(c);
      if (isl.started) {
        g.ui.toast('🌠 ¡Lluvia de estrellas! Atrápalas antes de que se apaguen', 'yellow', 3800);
        g.audio.sfx('sparkle');
      }
    } else if (c.type === 'comerciante') {
      this.spawnMerchant(c);
      if (isl.started) {
        g.ui.toast('🛒 Don Algodón, el comerciante, llegó a la plaza', 'lav', 3800);
        g.audio.sfx('bell');
      }
    }
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.island.sky.rainbowTarget = 0;
    for (const s of this.stars) {
      this.group.remove(s.sprite);
      s.sprite.material.dispose();
    }
    this.stars = [];
    if (this.merchant) {
      this.group.remove(this.merchant);
      disposeObject(this.merchant);
      this.merchant = null;
    }
  }

  spawnStars(c) {
    const v = this.island.mainVoxel;
    const r = mulberry32(c.seed ^ 0x5bd1);
    const tex = starTexture();
    const d = this.island.data;
    const ev = `fugaces:${c.slot}`;
    for (let i = 0; i < 14; i++) {
      let x = 0, z = 0, y = -1;
      for (let k = 0; k < 12 && y < 8; k++) {
        const a = r() * Math.PI * 2, rr = 4 + r() * 20;
        x = Math.floor(32 + Math.cos(a) * rr);
        z = Math.floor(32 + Math.sin(a) * rr);
        y = v.height[z * v.X + x];
      }
      if (y < 8) continue;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.setScalar(0.9);
      const gy = y + 1.4;
      sprite.position.set(x + 0.5, gy + 40, z + 0.5);
      this.group.add(sprite);
      const picked = d.picked.ev === ev && d.picked.ids[String(i)];
      sprite.visible = !picked;
      this.stars.push({ i, sprite, x: x + 0.5, y: gy, z: z + 0.5, delay: r() * 6, picked: !!picked, t: 0 });
    }
  }

  updateStars(dt) {
    const isl = this.island, g = isl.game, p = isl.ctrl.pos;
    const ev = `fugaces:${this.cur.slot}`;
    for (const s of this.stars) {
      if (s.picked) continue;
      s.t += dt;
      const fall = Math.max(0, Math.min(1, (s.t - s.delay) / 1.4));
      const y = s.y + (1 - fall) * (1 - fall) * 40;
      s.sprite.position.y = y + (fall >= 1 ? Math.sin(this.t * 2 + s.i) * 0.15 : 0);
      s.sprite.material.rotation = this.t * 0.6 + s.i;
      if (fall >= 1 && Math.abs(p.x - s.x) < 1.2 && Math.abs(p.z - s.z) < 1.2 && Math.abs(p.y + 0.8 - s.y) < 1.8) {
        s.picked = true;
        s.sprite.visible = false;
        isl.particles.sparkle(s.x, s.y, s.z, 14, '#ffe680', 1);
        g.audio.sfx('star');
        g.session.sendOp({ t: 'pick', ev, id: String(s.i), n: 3 });
        g.addXp(3);
        g.album('ev:fugaces');
        g.ui.toast('🌠 +3 ⭐', 'yellow', 1200);
      }
    }
  }

  onOp(op) {
    if (op.t !== 'pick' || !this.cur || op.ev !== `fugaces:${this.cur.slot}`) return;
    const s = this.stars.find((x) => String(x.i) === op.id);
    if (s && !s.picked) {
      s.picked = true;
      s.sprite.visible = false;
      this.island.particles.sparkle(s.x, s.y, s.z, 8, '#ffe680', 1);
    }
  }

  spawnMerchant(c) {
    const v = this.island.mainVoxel;
    const root = new THREE.Group();
    this.merchantBody = merchantModel();
    root.add(this.merchantBody);
    const label = textSprite('Don Algodón 🛒', { size: 30, scale: 0.0075 });
    label.position.set(0, 2.55, -0.4);
    root.add(label);
    const gy = v.groundBelow(MERCHANT_POS.x, 20, MERCHANT_POS.z);
    this.merchantY = gy > 0 ? gy : 12;
    root.position.set(MERCHANT_POS.x, this.merchantY, MERCHANT_POS.z);
    root.rotation.y = Math.PI * 0.5;
    this.group.add(root);
    this.merchant = root;
  }

  interactAt(p) {
    if (!this.merchant || !this.active) return null;
    if (Math.hypot(p.x - MERCHANT_POS.x, p.z - MERCHANT_POS.z) > 2.6) return null;
    return { label: '🛒 Ver a Don Algodón', fn: () => this.openMerchant() };
  }

  openMerchant() {
    const isl = this.island, g = isl.game;
    g.album('ev:comerciante');
    g.audio.sfx('open');
    merchantPanel(isl, merchantItems(this.cur.slot, isl.data));
  }

  dispose() {
    this.stop();
    this.scene.remove(this.group);
  }
}
