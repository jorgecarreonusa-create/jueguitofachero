// Avatar redondito y tierno, con ropa y accesorios, animado por código.
import * as THREE from 'three';
import { MB, toonMat, textSprite, heartPath, disposeObject } from '../world/models.js';
import { damp } from '../core/util.js';

export const HAIR_STYLES = { corto: 'Corto', largo: 'Largo', coletas: 'Coletas', chongo: 'Chongo', rizos: 'Rizos', calvo: 'Sin pelo' };
export const HATS = { '': 'Nada', gorra: 'Gorra', mono: 'Moñito', gorro: 'Gorrito', flores: 'Corona de flores', chef: 'Gorro de chef', orejitas: 'Orejitas', sombrero: 'Sombrero de sol', corona: 'Coronita', nube: 'Gorro nube' };
export const GLASSES = { '': 'Nada', redondos: 'Lentes redondos', corazon: 'Lentes de corazón', sol: 'Lentes de sol', estrella: 'Lentes estrella' };
export const BAGS = { '': 'Nada', mochila: 'Mochila', nube: 'Mochila nube', estrella: 'Mochila estrella', conejito: 'Mochila conejito', alitas: 'Alitas' };

function part(builder, mat) {
  return builder.mesh(mat);
}

export class Avatar {
  constructor(look = {}, name = '') {
    this.root = new THREE.Group();
    this.look = {};
    this.name = name;
    this.t = Math.random() * 10;
    this.phase = 0;
    this.blink = 0;
    this.nextBlink = 2 + Math.random() * 3;
    this.emote = null;
    this.emoteT = 0;
    this.swingT = -1;
    this.actT = -1;
    this.sit = 0;
    this.dizzy = false;
    this.build(look);
    if (name) this.setName(name);
  }

  build(look) {
    this.look = { ...look };
    const L = {
      skin: look.skin || '#ffe0c7',
      hair: look.hair || '#5b3a29',
      shirt: look.shirt || '#a9d8ff',
      pants: look.pants || '#cdb8f5',
      shoes: look.shoes || '#ffffff',
    };
    if (this.rig) {
      this.root.remove(this.rig);
      disposeObject(this.rig);
    }
    const rig = new THREE.Group();
    this.rig = rig;
    this.root.add(rig);

    // cuerpo
    this.body = new THREE.Group();
    this.body.position.y = 0.3;
    rig.add(this.body);
    const torso = new MB();
    torso.add(new THREE.CapsuleGeometry(0.25, 0.18, 4, 12), L.shirt, 0, 0.27, 0);
    torso.sphere(0.25, L.pants, 0, 0.1, 0, { sy: 0.7, seg: 12 });
    torso.sphere(0.05, '#ffffff', 0, 0.42, 0.24, { sz: 0.4 });
    this.body.add(part(torso));

    // piernas (con pivote en la cadera)
    this.legs = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.12, 0.08, 0);
      const lm = new MB();
      lm.cyl(0.075, 0.07, 0.2, L.pants, 0, -0.1, 0);
      lm.sphere(0.1, L.shoes, 0, -0.24, 0.04, { sz: 1.3, sy: 0.75 });
      pivot.add(part(lm));
      this.body.add(pivot);
      this.legs.push(pivot);
    }
    // brazos
    this.arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.27, 0.4, 0);
      const am = new MB();
      am.add(new THREE.CapsuleGeometry(0.07, 0.16, 3, 8), L.shirt, sx * 0.03, -0.13, 0);
      am.sphere(0.075, L.skin, sx * 0.04, -0.3, 0);
      pivot.add(part(am));
      this.body.add(pivot);
      this.arms.push(pivot);
    }
    // cabeza
    this.head = new THREE.Group();
    this.head.position.y = 0.78;
    this.body.add(this.head);
    const hm = new MB();
    hm.sphere(0.4, L.skin, 0, 0.0, 0, { seg: 18, segY: 14, sy: 0.93 });
    // orejas
    hm.sphere(0.07, L.skin, -0.39, -0.02, 0, { sz: 0.6 });
    hm.sphere(0.07, L.skin, 0.39, -0.02, 0, { sz: 0.6 });
    this.head.add(part(hm));
    // cara
    this.eyes = new THREE.Group();
    const em = new MB();
    for (const sx of [-1, 1]) {
      em.sphere(0.065, '#3d2f47', sx * 0.135, 0, 0, { sy: 1.25, sz: 0.5 });
      em.sphere(0.022, '#ffffff', sx * 0.135 + 0.022, 0.03, 0.03);
    }
    this.eyes.add(part(em));
    this.eyes.position.set(0, -0.01, 0.35);
    this.head.add(this.eyes);
    const fm = new MB();
    fm.sphere(0.06, '#ffadc4', -0.24, -0.1, 0.29, { sz: 0.35, sy: 0.6 });
    fm.sphere(0.06, '#ffadc4', 0.24, -0.1, 0.29, { sz: 0.35, sy: 0.6 });
    fm.torus(0.045, 0.014, '#a0526f', 0, -0.1, 0.355, { arc: Math.PI, rz: Math.PI, segT: 10, segR: 4 });
    this.head.add(part(fm));
    // pelo
    const style = look.hairStyle || 'corto';
    if (style !== 'calvo') {
      const pm = new MB();
      pm.sphere(0.42, L.hair, 0, 0.05, -0.02, { half: true, seg: 18, segY: 8, sy: 0.95 });
      pm.sphere(0.41, L.hair, 0, 0.02, -0.06, { seg: 16, segY: 10, sz: 0.95 });
      // flequillo
      for (let i = -2; i <= 2; i++) pm.sphere(0.1, L.hair, i * 0.1, 0.22 - Math.abs(i) * 0.03, 0.3 - Math.abs(i) * 0.03, { sz: 0.6 });
      if (style === 'largo') {
        pm.box(0.68, 0.6, 0.3, L.hair, 0, -0.32, -0.18, { r: 0.14 });
      } else if (style === 'coletas') {
        pm.sphere(0.15, L.hair, -0.44, -0.12, -0.08);
        pm.sphere(0.15, L.hair, 0.44, -0.12, -0.08);
        pm.sphere(0.05, '#ff8fb1', -0.38, 0.0, -0.06);
        pm.sphere(0.05, '#ff8fb1', 0.38, 0.0, -0.06);
      } else if (style === 'chongo') {
        pm.sphere(0.17, L.hair, 0, 0.44, -0.1);
      } else if (style === 'rizos') {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          pm.sphere(0.1, L.hair, Math.cos(a) * 0.36, 0.12 + Math.sin(i * 1.7) * 0.06, Math.sin(a) * 0.34 - 0.04);
        }
      }
      this.head.add(part(pm));
    }
    // accesorios
    this.addHat(look.hat);
    this.addGlasses(look.glasses);
    this.addBag(look.bag, L);
    // raqueta (solo en pádel)
    const rk = new MB();
    rk.cyl(0.025, 0.025, 0.22, '#5a4668', 0, -0.11, 0);
    rk.add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), '#ff9fbf', 0, -0.36, 0, { rx: Math.PI / 2, sz: 1.2 });
    rk.add(new THREE.CylinderGeometry(0.13, 0.13, 0.045, 16), '#fff', 0, -0.36, 0, { rx: Math.PI / 2, sz: 1.2 });
    this.racket = part(rk);
    this.racket.position.set(0.04, -0.3, 0.05);
    this.racket.visible = false;
    this.arms[1].add(this.racket);
    // lanzador de burbujas (noche de defensa)
    const bl = new MB();
    bl.box(0.12, 0.14, 0.34, '#a9d8ff', 0, 0, 0.12, { r: 0.05 });
    bl.cyl(0.05, 0.07, 0.12, '#ffb3c7', 0, 0.02, 0.34, { rx: Math.PI / 2 });
    bl.sphere(0.06, '#fff', 0, 0.1, 0.05);
    this.blaster = part(bl);
    this.blaster.position.set(0.04, -0.32, 0.1);
    this.blaster.visible = false;
    this.arms[1].add(this.blaster);

    this.root.traverse((o) => {
      if (o.isMesh) o.castShadow = false;
    });
  }

  addHat(hat) {
    if (!hat) return;
    const m = new MB();
    switch (hat) {
      case 'gorra':
        m.sphere(0.43, '#ff9fbf', 0, 0.08, 0, { half: true, seg: 16, segY: 6 });
        m.cyl(0.3, 0.3, 0.03, '#ff9fbf', 0, 0.1, 0.32, { sx: 1.0, sz: 0.7, seg: 14 });
        m.sphere(0.04, '#fff', 0, 0.5, 0);
        break;
      case 'mono':
        m.cone(0.12, 0.2, '#ff7fa8', 0.2, 0.35, 0.1, { rz: Math.PI / 2, seg: 8 });
        m.cone(0.12, 0.2, '#ff7fa8', 0.42, 0.35, 0.1, { rz: -Math.PI / 2, seg: 8 });
        m.sphere(0.07, '#ff5f8f', 0.31, 0.35, 0.1);
        break;
      case 'gorro':
        m.sphere(0.44, '#a9d8ff', 0, 0.06, 0, { half: true, seg: 16, segY: 6 });
        m.torus(0.42, 0.06, '#fff', 0, 0.08, 0, { rx: Math.PI / 2, segT: 18 });
        m.sphere(0.11, '#fff', 0, 0.52, 0);
        break;
      case 'flores':
        m.torus(0.36, 0.035, '#8fd9a8', 0, 0.25, 0, { rx: Math.PI / 2, segT: 18 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          m.sphere(0.065, ['#ff9ec4', '#fff', '#ffe27a', '#cdb8f5'][i % 4], Math.cos(a) * 0.36, 0.27, Math.sin(a) * 0.36);
        }
        break;
      case 'chef':
        m.cyl(0.3, 0.3, 0.22, '#ffffff', 0, 0.38, 0, { seg: 14 });
        m.sphere(0.22, '#ffffff', -0.12, 0.55, 0);
        m.sphere(0.24, '#ffffff', 0.12, 0.57, 0);
        m.sphere(0.22, '#ffffff', 0, 0.6, -0.1);
        break;
      case 'orejitas':
        m.torus(0.4, 0.025, '#ffb3c7', 0, 0.12, 0, { arc: Math.PI, segT: 14 });
        m.cone(0.12, 0.28, '#ffb3c7', -0.26, 0.48, 0, { rz: 0.35, seg: 8 });
        m.cone(0.12, 0.28, '#ffb3c7', 0.26, 0.48, 0, { rz: -0.35, seg: 8 });
        m.cone(0.06, 0.16, '#ffffff', -0.255, 0.46, 0.04, { rz: 0.35, seg: 8 });
        m.cone(0.06, 0.16, '#ffffff', 0.255, 0.46, 0.04, { rz: -0.35, seg: 8 });
        break;
      case 'sombrero':
        m.cyl(0.62, 0.62, 0.03, '#fbe7b5', 0, 0.22, 0, { seg: 20 });
        m.cyl(0.3, 0.34, 0.24, '#fbe7b5', 0, 0.35, 0, { seg: 16 });
        m.cyl(0.345, 0.345, 0.07, '#ff9fbf', 0, 0.28, 0, { seg: 16 });
        break;
      case 'corona':
        m.cyl(0.24, 0.24, 0.12, '#ffd66b', 0, 0.42, 0, { seg: 10, open: true });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          m.cone(0.05, 0.12, '#ffd66b', Math.cos(a) * 0.24, 0.54, Math.sin(a) * 0.24, { seg: 6 });
          m.sphere(0.03, '#ff9ec4', Math.cos(a) * 0.24, 0.42, Math.sin(a) * 0.24 + 0.01);
        }
        break;
      case 'nube':
        m.sphere(0.24, '#ffffff', 0, 0.42, 0);
        m.sphere(0.2, '#ffffff', -0.22, 0.34, 0.02);
        m.sphere(0.2, '#ffffff', 0.22, 0.34, 0.02);
        m.sphere(0.17, '#ffffff', 0, 0.36, 0.2);
        break;
      default:
        return;
    }
    this.head.add(m.mesh());
  }

  addGlasses(g) {
    if (!g) return;
    const m = new MB();
    const z = 0.37;
    switch (g) {
      case 'redondos':
        m.torus(0.09, 0.015, '#5a4668', -0.135, 0, z, { segT: 14 });
        m.torus(0.09, 0.015, '#5a4668', 0.135, 0, z, { segT: 14 });
        m.box(0.08, 0.02, 0.02, '#5a4668', 0, 0.02, z);
        break;
      case 'corazon': {
        for (const sx of [-1, 1]) {
          const s = heartPath(new THREE.Shape(), 0.1);
          const geo = new THREE.ShapeGeometry(s, 6);
          m.add(geo, '#ff7fa8', sx * 0.14, 0, z + 0.01);
        }
        m.box(0.06, 0.02, 0.02, '#ff7fa8', 0, 0.02, z);
        break;
      }
      case 'sol':
        m.box(0.2, 0.12, 0.03, '#3d2f47', -0.13, 0, z, { r: 0.04 });
        m.box(0.2, 0.12, 0.03, '#3d2f47', 0.13, 0, z, { r: 0.04 });
        m.box(0.08, 0.02, 0.02, '#3d2f47', 0, 0.03, z);
        break;
      case 'estrella':
        for (const sx of [-1, 1]) {
          const s = new THREE.Shape();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 0.05 : 0.11;
            const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
            if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          m.add(new THREE.ShapeGeometry(s), '#ffd66b', sx * 0.14, 0, z + 0.01);
        }
        break;
      default:
        return;
    }
    const mesh = m.mesh();
    mesh.material = toonMat('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
    this.head.add(mesh);
  }

  addBag(b, L) {
    if (!b) return;
    const m = new MB();
    switch (b) {
      case 'mochila':
        m.box(0.36, 0.38, 0.18, '#ffd66b', 0, 0.28, -0.3, { r: 0.08 });
        m.box(0.24, 0.14, 0.06, '#ffeaa0', 0, 0.2, -0.4, { r: 0.04 });
        break;
      case 'nube':
        m.sphere(0.16, '#ffffff', 0, 0.32, -0.32);
        m.sphere(0.13, '#ffffff', -0.14, 0.26, -0.3);
        m.sphere(0.13, '#ffffff', 0.14, 0.26, -0.3);
        m.sphere(0.025, '#5a4668', -0.05, 0.3, -0.47);
        m.sphere(0.025, '#5a4668', 0.05, 0.3, -0.47);
        break;
      case 'estrella': {
        const s = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 0.11 : 0.25;
          const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
          if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        m.add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), '#ffe27a', 0, 0.28, -0.42);
        break;
      }
      case 'conejito':
        m.sphere(0.2, '#ffffff', 0, 0.28, -0.32, { sz: 0.8 });
        m.cone(0.06, 0.25, '#ffffff', -0.08, 0.55, -0.32, { seg: 8 });
        m.cone(0.06, 0.25, '#ffffff', 0.08, 0.55, -0.32, { seg: 8 });
        m.sphere(0.025, '#5a4668', -0.06, 0.32, -0.48);
        m.sphere(0.025, '#5a4668', 0.06, 0.32, -0.48);
        m.sphere(0.03, '#ffb3c7', 0, 0.27, -0.49);
        break;
      case 'alitas':
        m.sphere(0.18, '#ffffff', -0.2, 0.35, -0.3, { sx: 1.4, sy: 0.7, sz: 0.3, rz: 0.5 });
        m.sphere(0.18, '#ffffff', 0.2, 0.35, -0.3, { sx: 1.4, sy: 0.7, sz: 0.3, rz: -0.5 });
        break;
      default:
        return;
    }
    this.bag = m.mesh();
    this.body.add(this.bag);
  }

  setLook(look) {
    if (JSON.stringify(look) === JSON.stringify(this.look)) return;
    this.build(look);
  }

  setName(name) {
    this.name = name;
    if (this.tag) {
      this.root.remove(this.tag);
      this.tag.material.map.dispose();
      this.tag.material.dispose();
    }
    if (!name) return;
    this.tag = textSprite(name, { size: 36, scale: 0.0075 });
    this.tag.position.y = 1.75;
    this.root.add(this.tag);
  }

  playEmote(name, dur = 2.4) {
    this.emote = name;
    this.emoteT = dur;
  }
  swing(kind = 'normal') {
    this.swingT = 0;
    this.swingKind = kind;
  }
  act() {
    this.actT = 0;
  }

  // st: {speed, onGround, vy, sitting, swinging...}
  update(dt, st = {}) {
    this.t += dt;
    const speed = st.speed || 0;
    const moving = speed > 0.3 && st.onGround !== false;
    const amp = Math.min(1, speed / 4.5);
    if (moving) this.phase += dt * (6 + speed * 1.3);
    const sw = Math.sin(this.phase);
    let legL = 0, legR = 0, armL = 0, armR = 0, armLz = 0, armRz = 0, bodyY = 0, bodyRot = 0, headTilt = 0, headYaw = 0, rootRotY = 0, bodyTilt = 0;
    if (moving) {
      legL = sw * 0.8 * amp;
      legR = -sw * 0.8 * amp;
      armL = -sw * 0.7 * amp;
      armR = sw * 0.7 * amp;
      bodyY = Math.abs(Math.cos(this.phase)) * 0.06 * amp;
      bodyRot = sw * 0.06 * amp;
      bodyTilt = 0.08 * amp;
    } else {
      bodyY = Math.sin(this.t * 2.2) * 0.012;
      armLz = 0.08 + Math.sin(this.t * 2.2) * 0.03;
      armRz = -0.08 - Math.sin(this.t * 2.2) * 0.03;
    }
    if (st.onGround === false) {
      legL = -0.5;
      legR = 0.3;
      armLz = 0.9;
      armRz = -0.9;
    }
    this.sit = damp(this.sit, st.sitting ? 1 : 0, 12, dt);
    if (this.sit > 0.01) {
      legL = legL * (1 - this.sit) - 1.45 * this.sit;
      legR = legR * (1 - this.sit) - 1.45 * this.sit;
    }
    // emotes
    if (this.emote) {
      this.emoteT -= dt;
      const e = this.emote, k = this.t;
      if (e === 'saludo') {
        armR = -2.6;
        armRz = -0.3 + Math.sin(k * 12) * 0.45;
      } else if (e === 'corazon') {
        armL = -2.4;
        armR = -2.4;
        armLz = -0.5;
        armRz = 0.5;
        headTilt = Math.sin(k * 3) * 0.15;
      } else if (e === 'abrazo') {
        armL = -1.4;
        armR = -1.4;
        armLz = -0.55;
        armRz = 0.55;
        bodyTilt = 0.15;
        headTilt = 0.2;
      } else if (e === 'beso') {
        bodyTilt = 0.24;
        headTilt = Math.sin(k * 2) * 0.05;
        armL = -0.7;
        armR = -0.7;
        armLz = -0.35;
        armRz = 0.35;
      } else if (e === 'chocala') {
        armR = -2.9;
        armRz = -0.15;
      } else if (e === 'baile') {
        rootRotY = k * 7;
        bodyY = Math.abs(Math.sin(k * 8)) * 0.15;
        armL = -2.2 + Math.sin(k * 8) * 0.4;
        armR = -2.2 - Math.sin(k * 8) * 0.4;
      } else if (e === 'risa') {
        bodyRot = Math.sin(k * 30) * 0.08;
        headTilt = -0.2;
        bodyY = Math.abs(Math.sin(k * 15)) * 0.04;
      } else if (e === 'dormir') {
        headTilt = 0.35;
        headYaw = 0.3;
        bodyY = Math.sin(k * 1.5) * 0.02;
      } else if (e === 'sentarse') {
        this.sit = Math.min(1, this.sit + dt * 6);
        legL = legR = -1.45;
      } else if (e === 'celebrar') {
        armL = -2.8;
        armR = -2.8;
        bodyY = Math.abs(Math.sin(k * 10)) * 0.2;
      }
      if (this.emoteT <= 0) this.emote = null;
    }
    if (this.dizzy) {
      headTilt = Math.sin(this.t * 6) * 0.3;
      headYaw = Math.cos(this.t * 6) * 0.3;
      bodyRot = Math.sin(this.t * 3) * 0.15;
    }
    // golpe de pádel / acción
    if (this.swingT >= 0) {
      this.swingT += dt;
      const p = this.swingT / 0.32;
      if (this.swingKind === 'smash') {
        armR = -3.0 + Math.min(1, p) * 2.6;
        armRz = -0.2;
      } else if (this.swingKind === 'lob') {
        armR = 0.6 - Math.sin(Math.min(1, p) * Math.PI) * 2.0;
        armRz = -0.5;
      } else {
        armR = -0.4 - Math.sin(Math.min(1, p) * Math.PI) * 1.2;
        armRz = -1.2 + Math.min(1, p) * 1.8;
        bodyRot = (0.5 - p) * 0.6;
      }
      if (p >= 1) this.swingT = -1;
    }
    if (this.actT >= 0) {
      this.actT += dt;
      const p = this.actT / 0.25;
      armR = -1.6 + Math.sin(Math.min(1, p) * Math.PI) * 1.2;
      if (p >= 1) this.actT = -1;
    }
    // parpadeo
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.13;
      this.nextBlink = 2.5 + Math.random() * 3.5;
    }
    if (this.blink > 0) this.blink -= dt;
    this.eyes.scale.y = this.blink > 0 || this.emote === 'dormir' || this.emote === 'risa' || this.emote === 'beso' ? 0.15 : 1;

    const k = 18;
    this.legs[0].rotation.x = damp(this.legs[0].rotation.x, legL, k, dt);
    this.legs[1].rotation.x = damp(this.legs[1].rotation.x, legR, k, dt);
    this.arms[0].rotation.x = damp(this.arms[0].rotation.x, armL, k, dt);
    this.arms[1].rotation.x = damp(this.arms[1].rotation.x, armR, this.swingT >= 0 ? 40 : k, dt);
    this.arms[0].rotation.z = damp(this.arms[0].rotation.z, armLz, k, dt);
    this.arms[1].rotation.z = damp(this.arms[1].rotation.z, armRz, k, dt);
    this.body.position.y = 0.3 + bodyY - this.sit * 0.18;
    this.body.rotation.y = bodyRot;
    this.body.rotation.x = damp(this.body.rotation.x, bodyTilt, 10, dt);
    this.head.rotation.z = damp(this.head.rotation.z, headTilt, 10, dt);
    this.head.rotation.y = damp(this.head.rotation.y, headYaw, 10, dt);
    this.rig.rotation.y = rootRotY ? rootRotY : damp(this.rig.rotation.y % (Math.PI * 2), 0, 10, dt);
  }

  dispose() {
    disposeObject(this.root);
  }
}

// Sombra redonda falsa (barata) bajo personajes.
let shadowTex = null;
export function blobShadow(size = 0.9) {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grd.addColorStop(0, 'rgba(90,60,110,0.35)');
    grd.addColorStop(1, 'rgba(90,60,110,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, fog: false })
  );
  m.material.userData.sharedMap = true;
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}
