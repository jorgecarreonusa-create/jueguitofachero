// Días especiales de la isla: el cumpleaños de Nayo (30 de diciembre), el de
// Sheggy (19 de abril), el 15 de julio (aniversario de novios), el 16 de mayo
// (su primer beso), cada mesiversario (los días 15) y cada 100 días de novios. Ese día la plaza se llena de globos,
// hay pastel con velitas (o farolitos de corazón), una notita en el buzón y un
// regalito. Para probar otra fecha: agrega ?dia=MM-DD a la dirección.
import * as THREE from 'three';
import { MB, heartPath, disposeObject } from '../world/models.js';
import { PLAZA } from '../../shared/constants.js';
import { ID } from '../../shared/blocks.js';
import { today, daysSince, monthsSince, NOVIOS, FIRST_KISS } from './love.js';

export const SPECIAL_DAYS = [
  { m: 7, d: 15, key: 'nuestro_dia', kind: 'love', colors: ['#ff9ec4', '#ffd0dc', '#ffe27a', '#ffffff'] },
  { m: 12, d: 30, key: 'cumple_nayo', kind: 'bday', who: 'nayo', fallback: 'Nayo', colors: ['#ff9ec4', '#26345e', '#25232b', '#ffffff', '#ffb3c7'] },
  { m: 4, d: 19, key: 'cumple_sheggy', kind: 'bday', who: 'jorge', fallback: 'Sheggy', colors: ['#e0414f', '#25232b', '#ffffff', '#9fd0ff', '#ffe27a'] },
  { m: 5, d: 16, key: 'primer_beso', kind: 'love', colors: ['#ff6f91', '#ffd0dc', '#e0314f', '#ffffff'] },
];
const LOVE_COLORS = ['#ff9ec4', '#e0314f', '#ffd0dc', '#ffffff', '#ff8fb8'];

export function specialToday() {
  const t = today();
  const s = SPECIAL_DAYS.find((x) => x.m === t.m && x.d === t.d);
  if (s) {
    if ((s.key === 'nuestro_dia' && t.y < NOVIOS.y) || (s.key === 'primer_beso' && t.y <= FIRST_KISS.y)) return null;
    return { ...s, year: t.y, yrs: t.y - (s.key === 'primer_beso' ? FIRST_KISS.y : NOVIOS.y) };
  }
  const dn = daysSince(NOVIOS, t);
  // mesiversario: cada 15 de mes
  if (t.d === NOVIOS.d && dn > 0) return { key: 'mesiversario', kind: 'love', mes: monthsSince(NOVIOS, t), colors: LOVE_COLORS, year: `${t.y}-${t.m}` };
  // cada 100 días de novios
  if (dn > 0 && dn % 100 === 0) return { key: 'cien_dias', kind: 'love', days: dn, colors: LOVE_COLORS, year: `${t.y}-${t.m}-${t.d}` };
  return null;
}

// textos de cada día especial
function loveTexts(d, found) {
  const hint = 'Dicen que hoy algo brilla detrás de la cascada…';
  switch (d.key) {
    case 'nuestro_dia':
      return d.yrs > 0
        ? { title: `💛 ¡Feliz aniversario! ${d.yrs} año${d.yrs > 1 ? 's' : ''} de novios`, sub: found ? 'Hoy el corazón de la cascada brilla más que nunca' : hint, note: `Feliz aniversario 💛 Hoy cumplen ${d.yrs} año${d.yrs > 1 ? 's' : ''} de novios (desde el ${NOVIOS.label}). Que se sigan enamorando como el primer día.` }
        : { title: '💛 Feliz 15 de julio', sub: found ? 'Hoy el corazón de la cascada brilla más que nunca' : hint, note: 'Feliz 15 de julio 💛 Hoy la isla brilla un poquito más por ustedes dos.' };
    case 'primer_beso':
      return { title: `💋 Hoy hace ${d.yrs} año${d.yrs > 1 ? 's' : ''} de su primer beso`, sub: found ? 'Vayan a sentarse juntos en la tablita del corazón 🤎' : hint, note: `Un día como hoy, el ${FIRST_KISS.label}, se dieron su primer beso 💋 ¡Feliz aniversario de ese momento tan bonito!` };
    case 'mesiversario':
      return { title: `💗 ¡Feliz mesiversario! ${d.mes} mes${d.mes > 1 ? 'es' : ''} de novios`, sub: 'Enamorándose cada día como el primero', note: `¡Feliz mesiversario! 💗 Hoy cumplen ${d.mes} mes${d.mes > 1 ? 'es' : ''} de novios. Que nunca se les acaben los detalles.` };
    default:
      return { title: `💯 ¡${d.days} días de novios!`, sub: 'Y todos los que faltan 💗', note: `¡${d.days} días de novios! 💯💗 La isla lo festeja con ustedes.` };
  }
}

const CAKE = { x: PLAZA.x + 2.5, z: PLAZA.z + 2.5 };

export class Celebrations {
  constructor(island) {
    this.island = island;
    this.game = island.game;
    this.group = new THREE.Group();
    island.scene.add(this.group);
    this.day = null;
    this.t = 0;
    this.balloons = [];
    this.lanterns = [];
    this.flames = [];
    this.cake = null;
    this.blownUntil = 0;
    this.check(true);
  }

  // nombre de quien cumple, como se llama ahora en la isla
  nameFor(day) {
    const g = this.game;
    if (!day.who) return '';
    if (g.profile.who === day.who) return g.profile.name;
    const r = this.island.partner();
    return r?.name || day.fallback;
  }

  check(first = false) {
    const day = specialToday();
    const key = day ? `${day.key}:${day.year}` : null;
    if (key === this.dayKey) return;
    this.clear();
    this.dayKey = key;
    this.day = day;
    if (!day) return;
    this.build(day);
    if (!first) this.greet();
  }

  build(day) {
    const v = this.island.mainVoxel;
    const groundAt = (x, z) => {
      const y = v.groundBelow(x, 30, z);
      return y > -5 ? y : 12;
    };
    // globos alrededor de la plaza
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const r = 6.2 + (i % 3) * 0.7;
      const x = PLAZA.x + 0.5 + Math.cos(a) * r, z = PLAZA.z + 0.5 + Math.sin(a) * r;
      const col = day.colors[i % day.colors.length];
      const m = new MB();
      if (day.kind === 'love') {
        const g = new THREE.ExtrudeGeometry(heartPath(new THREE.Shape(), 0.32), { depth: 0.18, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 10 });
        g.translate(0, 0, -0.09);
        m.add(g, col, 0, 0, 0);
      } else {
        m.sphere(0.32, col, 0, 0, 0, { sy: 1.18, seg: 14, segY: 10 });
        m.cone(0.06, 0.08, col, 0, -0.4, 0, { rx: Math.PI, seg: 6 });
      }
      m.cyl(0.006, 0.006, 1.6, '#ffffff', 0, -1.2, 0, { seg: 4 });
      const mesh = m.mesh();
      const gy = groundAt(Math.floor(x), Math.floor(z));
      mesh.position.set(x, gy + 2.1 + (i % 2) * 0.35, z);
      mesh.userData = { y0: mesh.position.y, ph: i * 1.3 };
      this.group.add(mesh);
      this.balloons.push(mesh);
    }
    // pastel con velitas (cumpleaños) o farolitos de corazón (15 de julio)
    const cx = CAKE.x + 0.5, cz = CAKE.z + 0.5;
    const gy = groundAt(Math.floor(CAKE.x), Math.floor(CAKE.z));
    if (day.kind === 'bday') {
      const m = new MB();
      const [c1, c2] = day.who === 'nayo' ? ['#ffc6d8', '#26345e'] : ['#ffffff', '#e0414f'];
      m.cyl(0.62, 0.62, 0.06, '#ffffff', 0, 0.03, 0, { seg: 20 });
      m.cyl(0.52, 0.52, 0.34, c1, 0, 0.23, 0, { seg: 20 });
      m.cyl(0.38, 0.38, 0.28, '#fff6ea', 0, 0.54, 0, { seg: 20 });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        m.sphere(0.055, c2, Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5, { seg: 8, segY: 6 });
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        m.sphere(0.045, '#ff9ec4', Math.cos(a) * 0.37, 0.68, Math.sin(a) * 0.37, { seg: 8, segY: 6 });
      }
      m.sphere(0.08, '#ff5f7f', 0, 0.72, 0, { seg: 10, segY: 8 });
      const candles = [[-0.16, -0.08], [0.16, -0.08], [0, 0.15], [-0.08, 0.02], [0.1, 0.08]];
      candles.forEach(([x, z], i) => m.cyl(0.022, 0.022, 0.2, ['#9fd0ff', '#ffe27a', '#cdb8f5', '#a8ecd0', '#ffb3c7'][i % 5], x, 0.78, z, { seg: 6 }));
      this.cake = m.mesh();
      this.cake.position.set(cx, gy, cz);
      this.group.add(this.cake);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.95 });
      this.flameMat = flameMat;
      this.flameGeo = new THREE.ConeGeometry(0.035, 0.1, 6);
      for (const [x, z] of candles) {
        const f = new THREE.Mesh(this.flameGeo, flameMat);
        f.position.set(cx + x, gy + 0.94, cz + z);
        this.group.add(f);
        this.flames.push(f);
      }
      this.light = new THREE.PointLight(0xffd08a, 0.8, 4, 2);
      this.light.position.set(cx, gy + 1.3, cz);
      this.group.add(this.light);
    } else {
      // farolitos de corazón que flotan y brillan
      for (let i = 0; i < 10; i++) {
        const g = new THREE.ExtrudeGeometry(heartPath(new THREE.Shape(), 0.2), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 8 });
        g.translate(0, 0, -0.05);
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? '#ffb3c7' : '#ffd88a') });
        const mesh = new THREE.Mesh(g, mat);
        const a = (i / 10) * Math.PI * 2;
        mesh.position.set(PLAZA.x + 0.5 + Math.cos(a) * 3.4, groundAt(PLAZA.x, PLAZA.z) + 2.6 + (i % 3) * 0.4, PLAZA.z + 0.5 + Math.sin(a) * 3.4);
        mesh.userData = { y0: mesh.position.y, ph: i * 0.9, a, mat };
        this.group.add(mesh);
        this.lanterns.push(mesh);
      }
    }
  }

  greet() {
    const g = this.game, d = this.day, isl = this.island;
    if (!d) return;
    const name = this.nameFor(d);
    const mine = d.who && g.profile.who === d.who;
    const seenKey = `cel:${d.key}:${d.year}`;
    if (d.kind === 'bday') {
      g.ui.banner(`🎂 ¡Feliz cumpleaños, ${name}!`, 3600, mine ? 'Hoy toda la isla está de fiesta por ti 🎈' : `Hoy cumple ${name}: ¡déjale una notita en el buzón! 💌`);
    } else {
      const tx = loveTexts(d, g.profile.seen?.heart);
      g.ui.banner(tx.title, 3600, tx.sub);
    }
    g.audio.sfx('fanfare');
    isl.particles.confetti(isl.ctrl.pos.x, isl.ctrl.pos.y + 2, isl.ctrl.pos.z, 50);
    g.album(`cel:${d.key}`);
    // regalito (una vez al año en cada teléfono)
    const p = g.profile;
    p.seen = p.seen || {};
    if (!p.seen[seenKey]) {
      p.seen[seenKey] = Date.now();
      g.saveProfile();
      if (d.kind === 'bday') {
        g.session.sendOp({ t: 'unlock', item: 'hat:fiesta' });
        g.addStars(mine ? 40 : 20, 'cumple');
        setTimeout(() => g.ui.toast(mine ? '🎁 Regalo de cumpleaños: gorrito de fiesta y 40 estrellitas' : '🎁 Por la fiesta: gorrito de fiesta y 20 estrellitas', 'yellow', 4200), 3800);
      } else if (d.key === 'nuestro_dia') {
        g.session.sendOp({ t: 'unlock', item: 'glasses:corazon' });
        g.addStars(30, 'nuestro_dia');
        setTimeout(() => g.ui.toast('🎁 Regalo: lentes de corazón y 30 estrellitas', 'yellow', 4200), 3800);
      } else if (d.key === 'primer_beso') {
        g.session.sendOp({ t: 'unlock', item: 'r:cena' });
        g.addStars(30, 'primer_beso');
        setTimeout(() => g.ui.toast('🎁 Regalo: receta de cena romántica y 30 estrellitas', 'yellow', 4200), 3800);
      } else if (d.key === 'mesiversario') {
        isl.gain(ID.ramo_rosas, 1);
        g.addStars(15, 'mesiversario');
        setTimeout(() => g.ui.toast('🎁 Regalo: un ramo de rosas rojas y 15 estrellitas', 'yellow', 4200), 3800);
      } else {
        isl.gain(ID.chocolates, 1);
        g.addStars(25, 'cien_dias');
        setTimeout(() => g.ui.toast('🎁 Regalo: una caja de chocolates y 25 estrellitas', 'yellow', 4200), 3800);
      }
    }
    // notita de la isla en el buzón (la deja el anfitrión una sola vez)
    if (g.session.isHost()) {
      const text = d.kind === 'bday'
        ? (d.who === 'nayo'
          ? `¡Feliz cumpleaños, ${name}! 🎂 Toda la isla se vistió de fiesta para ti. Que hoy te llenen de abrazos, pastel y mucho amor. 💖`
          : `¡Feliz cumpleaños, ${name}! 🎂 La isla preparó globos y pastel para celebrarte. ¡Que tengas un día increíble! ❤️`)
        : loveTexts(d, false).note;
      g.session.sendOp({ t: 'note', id: `cel-${d.key}-${d.year}`, from: 'La isla 🏝️', by: 'isla', text, sys: true });
    }
  }

  interactAt(p) {
    if (!this.cake || !this.day) return null;
    const dx = p.x - (CAKE.x + 0.5), dz = p.z - (CAKE.z + 0.5);
    if (dx * dx + dz * dz > 2.4 * 2.4) return null;
    if (performance.now() < this.blownUntil) return null;
    return { label: '🎂 Soplar las velitas', fn: () => this.blow() };
  }

  blow() {
    const g = this.game, isl = this.island;
    this.blownUntil = performance.now() + 20000;
    for (const f of this.flames) f.visible = false;
    if (this.light) this.light.visible = false;
    const c = this.cake.position;
    isl.particles.burst(c.x, c.y + 1, c.z, '#ffffff', 14, { speed: 1.2, life: 0.8, grav: -1, up: 0.6 });
    isl.particles.confetti(c.x, c.y + 1.2, c.z, 40);
    g.audio.sfx('fanfare');
    g.ui.banner('✨ ¡Pide un deseo! ✨', 2600);
    isl.faceTowards(c);
    isl.doEmote('celebrar', { silent: true });
    g.session.relay({ k: 'cake' });
  }

  onRelay(d) {
    if (d.k === 'cake' && this.cake && performance.now() > this.blownUntil) {
      this.blownUntil = performance.now() + 20000;
      for (const f of this.flames) f.visible = false;
      if (this.light) this.light.visible = false;
      const c = this.cake.position;
      this.island.particles.confetti(c.x, c.y + 1.2, c.z, 30);
      return true;
    }
    return d.k === 'cake';
  }

  update(dt) {
    this.t += dt;
    this.checkT = (this.checkT || 0) - dt;
    if (this.checkT <= 0) {
      this.checkT = 30;
      this.check(false);
    }
    if (!this.day) return;
    for (const b of this.balloons) {
      b.position.y = b.userData.y0 + Math.sin(this.t * 1.2 + b.userData.ph) * 0.18;
      b.rotation.y = Math.sin(this.t * 0.6 + b.userData.ph) * 0.4;
    }
    for (const l of this.lanterns) {
      const u = l.userData;
      l.position.y = u.y0 + Math.sin(this.t * 0.9 + u.ph) * 0.25;
      l.rotation.y += dt * 0.6;
    }
    if (this.flames.length) {
      const lit = performance.now() >= this.blownUntil;
      for (let i = 0; i < this.flames.length; i++) {
        const f = this.flames[i];
        f.visible = lit;
        f.scale.set(1, 0.85 + Math.sin(this.t * 14 + i * 2) * 0.18, 1);
      }
      if (this.light) this.light.visible = lit;
    }
    // en el 15 de julio caen corazoncitos cerca de ustedes
    if (this.day.kind === 'love') {
      this.heartT = (this.heartT || 0) - dt;
      if (this.heartT <= 0) {
        this.heartT = 0.7;
        const p = this.island.ctrl.pos;
        this.island.particles.heartsUp(p.x + (Math.random() - 0.5) * 8, p.y + 4 + Math.random() * 2, p.z + (Math.random() - 0.5) * 8, 2, Math.random() < 0.5 ? '#ff9ec4' : '#ffd0dc');
      }
    }
  }

  clear() {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeObject(o);
    }
    this.flameGeo?.dispose();
    this.flameMat?.dispose();
    this.flameGeo = this.flameMat = null;
    this.balloons = [];
    this.lanterns = [];
    this.flames = [];
    this.cake = null;
    this.light = null;
  }

  dispose() {
    this.clear();
    this.island.scene.remove(this.group);
  }
}
