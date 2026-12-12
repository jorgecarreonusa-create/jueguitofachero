// Avatar redondito y tierno, con ropa y accesorios, animado por código.
import * as THREE from 'three';
import { MB, toonMat, textSprite, heartPath, disposeObject } from '../world/models.js';
import { damp } from '../core/util.js';
import { buildTop, buildBottom, buildLeg, buildArm, buildNeck } from './outfit.js';
import { manitosTexture } from '../world/manitos.js';

export const HAIR_STYLES = { corto: 'Corto', despeinado: 'Despeinado', largo: 'Largo', lacio: 'Lacio largo', coletas: 'Coletas', chongo: 'Chongo', rizos: 'Rizos', calvo: 'Sin pelo' };
export const HATS = { '': 'Nada', gorra: 'Gorra', mono: 'Moñito', diadema: 'Diadema', diadema_perlas: 'Diadema de perlas', liston: 'Moño de listón', boina: 'Boina', gorro: 'Gorrito', flores: 'Corona de flores', chef: 'Gorro de chef', orejitas: 'Orejitas', sombrero: 'Sombrero de sol', corona: 'Coronita', nube: 'Gorro nube', fiesta: 'Gorrito de fiesta' };
export const GLASSES = { '': 'Nada', rectangulares: 'Lentes rectangulares', redondos: 'Lentes redondos', corazon: 'Lentes de corazón', sol: 'Lentes de sol', estrella: 'Lentes estrella' };
export const EARRINGS = { '': 'Nada', aros: 'Aros dorados', perlitas: 'Perlitas', corazones: 'Corazoncitos' };
export const PATTERNS = { '': 'Liso', puntos: 'Puntitos', rayas: 'Rayitas' };
export const BAGS = { '': 'Nada', bolsa: 'Bolsa de mano', cruzada: 'Bolsa cruzada', mochila: 'Mochila', nube: 'Mochila nube', estrella: 'Mochila estrella', conejito: 'Mochila conejito', alitas: 'Alitas' };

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
    const top = buildTop(torso, L, look);
    if (!top.dress) buildBottom(torso, L, look);
    buildNeck(torso, look.neck, look);
    const dark = new THREE.Color(L.shirt).getHSL({}).l < 0.62;
    const dotCol = look.patternColor || (dark ? '#ffffff' : '#ff8fb1');
    const pat = top.coversTorso === true && !top.logo ? look.pattern : top.coversTorso === 'band' && look.pattern === 'puntos' ? 'puntos-band' : '';
    if (pat === 'puntos' || pat === 'puntos-band') {
      const rows = pat === 'puntos' ? [[0.24, 9, 0, 0.252], [0.33, 9, 0.5, 0.252], [0.42, 8, 0, 0.24]] : [[0.22, 9, 0, 0.259], [0.31, 9, 0.5, 0.259]];
      for (const [y, n, off, r] of rows) {
        for (let i = 0; i < n; i++) {
          const a = ((i + off) / n) * Math.PI * 2;
          torso.sphere(0.032, dotCol, Math.sin(a) * r, y, Math.cos(a) * r, { sz: 0.3, ry: a, seg: 8, segY: 6 });
        }
      }
    } else if (pat === 'rayas') {
      for (const y of [0.25, 0.33, 0.41]) torso.torus(y > 0.4 ? 0.243 : 0.252, 0.014, dotCol, 0, y, 0, { rx: Math.PI / 2, segT: 22, segR: 4 });
    }
    // puntitos también en la falda del vestido
    if (look.pattern === 'puntos' && top.skirt) {
      const [r0, y0, r1, y1] = top.skirt;
      for (let row = 0; row < 3; row++) {
        const t = 0.2 + row * 0.3, y = y0 + (y1 - y0) * t, r = r0 + (r1 - r0) * t + 0.006;
        const n = Math.round(10 + r * 18);
        for (let i = 0; i < n; i++) {
          const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
          torso.sphere(0.03, dotCol, Math.sin(a) * r, y, Math.cos(a) * r, { sz: 0.3, ry: a, seg: 8, segY: 6 });
        }
      }
    }
    this.body.add(part(torso));
    if (top.logo) {
      // playera de la fundación de Nayo: el logo de Manitos de Amor
      const logo = new THREE.Mesh(new THREE.CircleGeometry(0.105, 24), new THREE.MeshBasicMaterial({ map: manitosTexture(), transparent: true, toneMapped: false }));
      logo.position.set(0, 0.3, 0.253);
      this.body.add(logo);
    }

    // piernas (con pivote en la cadera)
    this.legs = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.12, 0.08, 0);
      const lm = new MB();
      buildLeg(lm, L, look, sx);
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
      const armDots = pat === 'puntos' ? (b) => { for (const [dy, a] of [[-0.08, 0.4], [-0.17, 2.6], [-0.12, -1.6]]) b.sphere(0.024, dotCol, sx * 0.03 + Math.sin(a) * 0.072, dy, Math.cos(a) * 0.072, { sz: 0.3, ry: a, seg: 8, segY: 6 }); } : null;
      buildArm(am, L, top, sx, armDots);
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
      } else if (style === 'lacio') {
        // lacio y largo: cae derechito por la espalda y enmarca la cara
        pm.box(0.74, 0.92, 0.26, L.hair, 0, -0.38, -0.2, { r: 0.1 });
        for (const sx of [-1, 1]) pm.box(0.11, 0.66, 0.16, L.hair, sx * 0.37, -0.3, -0.04, { r: 0.05 });
        pm.box(0.5, 0.1, 0.12, L.hair, 0, 0.24, 0.27, { r: 0.05 });
      } else if (style === 'despeinado') {
        // pelo alborotado: mechones parados para todos lados
        // mechones redonditos y ladeados, como recién levantado
        const tufts = [[0.02, 0.38, 0.04, 0.35, 0.2], [-0.17, 0.35, 0.1, 0.8, 0.4], [0.19, 0.35, 0.06, -0.9, 0.25], [-0.06, 0.37, -0.17, 0.4, -0.7], [0.13, 0.35, -0.2, -0.5, -0.75], [-0.3, 0.24, -0.05, 1.3, 0.1], [0.31, 0.24, -0.06, -1.3, 0.0], [0.05, 0.28, 0.27, -0.35, 1.25], [-0.13, 0.27, 0.27, 0.7, 1.2], [0.2, 0.25, 0.25, -0.9, 1.15]];
        for (const [x, y, z, rz, rx] of tufts) pm.sphere(0.1, L.hair, x, y, z, { sy: 1.55, sx: 0.8, rz, rx, seg: 8, segY: 6 });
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
    this.addEarrings(look.earrings);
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
      case 'diadema':
        m.torus(0.415, 0.036, '#ff8fb1', 0, 0.1, 0.05, { arc: Math.PI, segT: 20, segR: 6 });
        break;
      case 'diadema_perlas':
        m.torus(0.412, 0.018, '#f2c75c', 0, 0.1, 0.05, { arc: Math.PI, segT: 20, segR: 4 });
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * Math.PI;
          m.sphere(0.032, '#fffaf2', Math.cos(a) * 0.415, 0.1 + Math.sin(a) * 0.415, 0.05, { seg: 8, segY: 6 });
        }
        break;
      case 'liston':
        m.cone(0.1, 0.2, '#ff6f91', -0.11, 0.26, -0.34, { rz: Math.PI / 2, seg: 8 });
        m.cone(0.1, 0.2, '#ff6f91', 0.11, 0.26, -0.34, { rz: -Math.PI / 2, seg: 8 });
        m.sphere(0.05, '#ff4f7f', 0, 0.26, -0.36);
        m.box(0.05, 0.18, 0.02, '#ff6f91', -0.04, 0.13, -0.38, { rz: 0.25, r: 0.01 });
        m.box(0.05, 0.18, 0.02, '#ff6f91', 0.04, 0.13, -0.38, { rz: -0.25, r: 0.01 });
        break;
      case 'boina':
        m.sphere(0.4, '#26345e', 0.03, 0.3, -0.02, { sy: 0.34, sx: 1.1, sz: 1.08, rz: -0.16, seg: 18, segY: 10 });
        m.cyl(0.02, 0.025, 0.06, '#26345e', 0.0, 0.45, -0.02);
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
      case 'fiesta':
        m.cone(0.2, 0.42, '#ff9ec4', 0.06, 0.56, 0, { rz: -0.15, seg: 14 });
        for (let i = 0; i < 3; i++) m.torus(0.15 - i * 0.045, 0.018, ['#ffe27a', '#9fd0ff', '#ffffff'][i], 0.04 + i * 0.022, 0.44 + i * 0.12, 0, { rx: Math.PI / 2, rz: -0.15, segT: 14, segR: 4 });
        m.sphere(0.07, '#ffe27a', 0.12, 0.79, 0);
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
      case 'rectangulares': {
        const c = '#2a2430';
        for (const sx of [-1, 1]) {
          const x = sx * 0.135;
          m.box(0.2, 0.022, 0.02, c, x, 0.058, z);
          m.box(0.2, 0.022, 0.02, c, x, -0.058, z);
          m.box(0.022, 0.13, 0.02, c, x - 0.09, 0, z);
          m.box(0.022, 0.13, 0.02, c, x + 0.09, 0, z);
        }
        m.box(0.07, 0.02, 0.02, c, 0, 0.03, z);
        for (const sx of [-1, 1]) m.box(0.02, 0.02, 0.3, c, sx * 0.235, 0.04, z - 0.15);
        break;
      }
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

  addEarrings(e) {
    if (!e) return;
    const m = new MB();
    for (const sx of [-1, 1]) {
      const x = sx * 0.405;
      const ex = sx * 0.355, ez = 0.1;
      if (e === 'aros') {
        m.torus(0.06, 0.014, '#e7b648', ex, -0.27, ez, { ry: sx * 1.0, segT: 18, segR: 5 });
        m.sphere(0.02, '#f5d27a', ex, -0.205, ez);
      } else if (e === 'perlitas') {
        m.sphere(0.034, '#fffaf2', ex, -0.21, ez);
      } else if (e === 'corazones') {
        const g = new THREE.ShapeGeometry(heartPath(new THREE.Shape(), 0.045), 5);
        m.add(g, '#ff7fa8', ex, -0.25, ez + 0.02, { ry: sx * 0.9 });
      } else return;
    }
    const mesh = m.mesh();
    if (e === 'corazones') mesh.material = toonMat('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
    this.head.add(mesh);
  }

  addBag(b, L) {
    if (!b) return;
    const m = new MB();
    switch (b) {
      case 'bolsa': {
        // bolsa de mano colgada de la mano izquierda
        const hb = new MB();
        hb.box(0.18, 0.14, 0.08, '#f3e2c7', -0.06, -0.43, 0.03, { r: 0.035 });
        hb.torus(0.06, 0.012, '#c9a27e', -0.06, -0.36, 0.03, { arc: Math.PI, segT: 10, segR: 4 });
        hb.box(0.04, 0.025, 0.012, '#e7c46a', -0.06, -0.41, 0.075, { r: 0.006 });
        this.bag = hb.mesh();
        this.arms[0].add(this.bag);
        return;
      }
      case 'cruzada':
        m.torus(0.33, 0.012, '#5a4668', 0, 0.3, 0, { rx: Math.PI / 2, rz: 0.72, segT: 26, segR: 4 });
        m.box(0.15, 0.12, 0.06, '#e0414f', 0.24, 0.1, 0.12, { r: 0.03, ry: -0.6 });
        m.box(0.06, 0.03, 0.01, '#e7c46a', 0.26, 0.12, 0.155, { ry: -0.6 });
        break;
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
