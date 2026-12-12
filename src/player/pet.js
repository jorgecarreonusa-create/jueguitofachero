// Mascotas originales que siguen a su dueño: perrito, gatito, conejito y pollito.
import * as THREE from 'three';
import { MB, disposeObject } from '../world/models.js';
import { blobShadow } from './avatar.js';
import { damp, dampAngle } from '../core/util.js';

export const PET_KINDS = { poodle: 'Poodle', poodle_ondulado: 'Poodle ondulado', yorki: 'Yorki', perrito: 'Perrito', gatito: 'Gatito', conejito: 'Conejito', pollito: 'Pollito' };

// Bolitas repartidas sobre un elipsoide (pelo rizado).
function curls(m, cx, cy, cz, rx, ry, rz, n, r, cols, skip = null) {
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const a = i * ga;
    const px = Math.cos(a) * rad, pz = Math.sin(a) * rad;
    if (skip && skip(px, y, pz)) continue;
    m.sphere(r * (0.85 + ((i * 7) % 5) * 0.06), cols[i % cols.length], cx + px * rx, cy + y * ry, cz + pz * rz, { seg: 8, segY: 6 });
  }
}

export function buildPet(kind, color, accent) {
  const m = new MB();
  const eye = '#3d2f47';
  switch (kind) {
    case 'poodle': {
      // poodle blanquito, colochito por todos lados
      const cols = [color, accent, color];
      m.sphere(0.17, color, 0, 0.25, -0.04, { sz: 1.3 });
      curls(m, 0, 0.25, -0.04, 0.17, 0.15, 0.22, 22, 0.085, cols);
      m.sphere(0.15, color, 0, 0.47, 0.15);
      curls(m, 0, 0.5, 0.13, 0.15, 0.13, 0.13, 16, 0.07, cols, (x, y, z) => z > 0.45 && y < 0.55);
      m.sphere(0.1, color, 0, 0.66, 0.11);
      curls(m, 0, 0.66, 0.11, 0.08, 0.06, 0.08, 7, 0.05, cols);
      m.sphere(0.075, color, 0, 0.42, 0.29, { sz: 1.15, sy: 0.85 });
      m.sphere(0.03, '#2b2230', 0, 0.44, 0.37);
      m.sphere(0.032, eye, -0.065, 0.5, 0.28, { sy: 1.3 });
      m.sphere(0.032, eye, 0.065, 0.5, 0.28, { sy: 1.3 });
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) m.sphere(0.065 - k * 0.004, k % 2 ? accent : color, sx * (0.17 + k * 0.01), 0.47 - k * 0.07, 0.12 - k * 0.01, { seg: 8, segY: 6 });
      m.sphere(0.085, color, 0, 0.4, -0.33);
      curls(m, 0, 0.4, -0.33, 0.07, 0.07, 0.07, 6, 0.045, cols);
      for (const [x, z] of [[-0.1, 0.08], [0.1, 0.08], [-0.1, -0.18], [0.1, -0.18]]) m.sphere(0.075, color, x, 0.11, z, { seg: 8, segY: 6 });
      m.torus(0.12, 0.018, '#ff7fa8', 0, 0.35, 0.13, { rx: Math.PI / 2 - 0.3, segT: 14 });
      break;
    }
    case 'poodle_ondulado': {
      // como su mamá, pero con el pelito más lisito y ondulado
      const cols = [color, accent];
      m.sphere(0.17, color, 0, 0.25, -0.04, { sz: 1.3 });
      curls(m, 0, 0.25, -0.04, 0.16, 0.14, 0.2, 12, 0.1, cols);
      m.sphere(0.15, color, 0, 0.47, 0.15);
      m.sphere(0.13, accent, 0.03, 0.6, 0.12, { sx: 1.25, sy: 0.55, rz: -0.3 });
      m.sphere(0.08, color, -0.07, 0.62, 0.09, { sx: 1.1, sy: 0.6, rz: 0.4 });
      m.sphere(0.075, color, 0, 0.42, 0.29, { sz: 1.15, sy: 0.85 });
      m.sphere(0.03, '#2b2230', 0, 0.44, 0.37);
      m.sphere(0.032, eye, -0.065, 0.5, 0.28, { sy: 1.3 });
      m.sphere(0.032, eye, 0.065, 0.5, 0.28, { sy: 1.3 });
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) m.sphere(0.058, k % 2 ? accent : color, sx * (0.165 + Math.sin(k * 1.7) * 0.018), 0.47 - k * 0.075, 0.11 - k * 0.012, { sy: 1.3, seg: 8, segY: 6 });
      m.sphere(0.08, color, 0, 0.41, -0.33, { sy: 1.35, rx: 0.5 });
      for (const [x, z] of [[-0.1, 0.08], [0.1, 0.08], [-0.1, -0.18], [0.1, -0.18]]) m.sphere(0.072, color, x, 0.11, z, { seg: 8, segY: 6 });
      m.torus(0.12, 0.018, '#7fb8ff', 0, 0.35, 0.13, { rx: Math.PI / 2 - 0.3, segT: 14 });
      m.sphere(0.03, '#ffe27a', 0, 0.3, 0.24, { seg: 8, segY: 6 });
      break;
    }
    case 'yorki': {
      // yorki: cafecito clarito, lomo gris, pechito casi blanco y pelo largo que cae a los lados
      const light = '#f3eee6';
      const mid = new THREE.Color(color).lerp(new THREE.Color(accent), 0.5).getStyle();
      m.sphere(0.16, color, 0, 0.2, -0.04, { sz: 1.35, sy: 0.8 });
      m.sphere(0.15, accent, 0, 0.245, -0.06, { sz: 1.3, sy: 0.66 });
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const z = 0.1 - k * 0.1;
          m.sphere(0.07, k % 2 ? mid : accent, sx * 0.135, 0.17, z, { sy: 1.7, sx: 0.8, rz: sx * 0.15, seg: 8, segY: 6 });
          m.sphere(0.055, color, sx * 0.14, 0.07, z + 0.02, { sy: 1.2, seg: 8, segY: 6 });
        }
      }
      m.sphere(0.1, light, 0, 0.23, 0.14, { sy: 1.2, sz: 0.8 });
      m.sphere(0.145, color, 0, 0.44, 0.17);
      m.sphere(0.07, accent, 0, 0.56, 0.12, { sy: 0.8 });
      m.sphere(0.085, light, 0, 0.385, 0.28, { sy: 1.0, sz: 0.85 });
      for (const sx of [-1, 1]) m.sphere(0.05, color, sx * 0.05, 0.33, 0.27, { sy: 1.6, seg: 8, segY: 6 });
      m.sphere(0.05, color, 0, 0.41, 0.3);
      m.sphere(0.026, '#2b2230', 0, 0.42, 0.35);
      m.sphere(0.03, eye, -0.06, 0.47, 0.29, { sy: 1.3 });
      m.sphere(0.03, eye, 0.06, 0.47, 0.29, { sy: 1.3 });
      m.cone(0.05, 0.14, color, -0.085, 0.59, 0.15, { rz: 0.28, seg: 5 });
      m.cone(0.05, 0.14, color, 0.085, 0.59, 0.15, { rz: -0.28, seg: 5 });
      m.cone(0.025, 0.08, '#e9b8a8', -0.082, 0.58, 0.175, { rz: 0.28, seg: 5 });
      m.cone(0.025, 0.08, '#e9b8a8', 0.082, 0.58, 0.175, { rz: -0.28, seg: 5 });
      m.cyl(0.025, 0.035, 0.14, accent, 0, 0.36, -0.27, { rx: -0.6 });
      m.sphere(0.04, accent, 0, 0.42, -0.31);
      break;
    }
    case 'gatito':
      m.sphere(0.2, color, 0, 0.2, -0.05, { sz: 1.25 });
      m.sphere(0.2, color, 0, 0.42, 0.14);
      m.cone(0.07, 0.14, color, -0.11, 0.6, 0.14, { rz: 0.25, seg: 4 });
      m.cone(0.07, 0.14, color, 0.11, 0.6, 0.14, { rz: -0.25, seg: 4 });
      m.cone(0.035, 0.08, accent, -0.105, 0.59, 0.17, { rz: 0.25, seg: 4 });
      m.cone(0.035, 0.08, accent, 0.105, 0.59, 0.17, { rz: -0.25, seg: 4 });
      m.cyl(0.03, 0.035, 0.3, accent, 0, 0.36, -0.3, { rx: -0.6 });
      m.sphere(0.035, eye, -0.07, 0.44, 0.31, { sy: 1.3 });
      m.sphere(0.035, eye, 0.07, 0.44, 0.31, { sy: 1.3 });
      m.sphere(0.025, '#ff9ec4', 0, 0.39, 0.33);
      break;
    case 'conejito':
      m.sphere(0.21, color, 0, 0.2, -0.04, { sz: 1.15 });
      m.sphere(0.19, color, 0, 0.42, 0.12);
      m.sphere(0.06, color, -0.07, 0.68, 0.1, { sx: 0.8, sy: 3, sz: 0.8 });
      m.sphere(0.06, color, 0.07, 0.68, 0.1, { sx: 0.8, sy: 3, sz: 0.8 });
      m.sphere(0.035, accent, -0.07, 0.68, 0.14, { sx: 0.6, sy: 2.4, sz: 0.4 });
      m.sphere(0.035, accent, 0.07, 0.68, 0.14, { sx: 0.6, sy: 2.4, sz: 0.4 });
      m.sphere(0.08, '#ffffff', 0, 0.22, -0.28);
      m.sphere(0.033, eye, -0.07, 0.45, 0.28, { sy: 1.3 });
      m.sphere(0.033, eye, 0.07, 0.45, 0.28, { sy: 1.3 });
      m.sphere(0.025, accent, 0, 0.4, 0.31);
      break;
    case 'pollito':
      m.sphere(0.24, color, 0, 0.26, 0, { sy: 1.05 });
      m.cone(0.05, 0.1, '#ffad5c', 0, 0.3, 0.26, { rx: Math.PI / 2, seg: 6 });
      m.sphere(0.09, color, -0.22, 0.24, -0.02, { sx: 0.5, sz: 1.2, rz: 0.4 });
      m.sphere(0.09, color, 0.22, 0.24, -0.02, { sx: 0.5, sz: 1.2, rz: -0.4 });
      m.sphere(0.035, eye, -0.08, 0.36, 0.2, { sy: 1.3 });
      m.sphere(0.035, eye, 0.08, 0.36, 0.2, { sy: 1.3 });
      m.sphere(0.04, accent, -0.14, 0.29, 0.18, { sz: 0.4 });
      m.sphere(0.04, accent, 0.14, 0.29, 0.18, { sz: 0.4 });
      m.sphere(0.05, color, 0, 0.53, 0, { sx: 0.6, sy: 1.4 });
      m.cyl(0.015, 0.015, 0.06, '#ffad5c', -0.07, 0.03, 0);
      m.cyl(0.015, 0.015, 0.06, '#ffad5c', 0.07, 0.03, 0);
      break;
    default: // perrito
      m.sphere(0.21, color, 0, 0.21, -0.06, { sz: 1.3 });
      m.sphere(0.21, color, 0, 0.44, 0.15);
      m.sphere(0.09, accent, -0.2, 0.42, 0.13, { sx: 0.6, sy: 1.5, sz: 0.9, rz: 0.3 });
      m.sphere(0.09, accent, 0.2, 0.42, 0.13, { sx: 0.6, sy: 1.5, sz: 0.9, rz: -0.3 });
      m.sphere(0.1, color, 0, 0.38, 0.33, { sz: 0.8, sy: 0.75 });
      m.sphere(0.035, '#3d2f47', 0, 0.42, 0.41);
      m.sphere(0.034, eye, -0.08, 0.49, 0.31, { sy: 1.3 });
      m.sphere(0.034, eye, 0.08, 0.49, 0.31, { sy: 1.3 });
      m.sphere(0.05, accent, 0.08, 0.53, 0.28, { sz: 0.3 });
      m.cyl(0.03, 0.02, 0.16, color, 0, 0.32, -0.33, { rx: -0.9 });
      m.torus(0.13, 0.02, '#ff7fa8', 0, 0.32, 0.12, { rx: Math.PI / 2 - 0.3, segT: 14 });
      break;
  }
  if (kind !== 'pollito' && kind !== 'poodle' && kind !== 'yorki') {
    for (const [x, z] of [[-0.1, 0.08], [0.1, 0.08], [-0.1, -0.18], [0.1, -0.18]]) m.sphere(0.06, color, x, 0.05, z);
  }
  return m.mesh();
}

export class Pet {
  constructor(cfg, scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.shadow = blobShadow(0.6);
    scene.add(this.root);
    scene.add(this.shadow);
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.t = Math.random() * 5;
    this.hop = 0;
    this.lookTarget = null;
    this.placed = false;
    this.setConfig(cfg);
  }

  setConfig(cfg) {
    this.setBuddy(cfg.buddy);
    const key = `${cfg.kind}|${cfg.color}|${cfg.accent}`;
    if (key === this.key) {
      this.root.visible = cfg.on !== false;
      return;
    }
    this.key = key;
    if (this.mesh) {
      this.root.remove(this.mesh);
      disposeObject(this.mesh);
    }
    this.mesh = buildPet(cfg.kind, cfg.color || '#ffffff', cfg.accent || '#ffb3c7');
    this.root.add(this.mesh);
    this.root.visible = cfg.on !== false;
    this.shadow.visible = this.root.visible;
  }

  // compañerito: una segunda mascota que sigue a esta (Teo sigue a su mamá Odi)
  setBuddy(b) {
    const want = !!(b && b.kind && PET_KINDS[b.kind]);
    this.buddyOn = want && b.on !== false;
    if (!want) {
      if (this.buddy) {
        this.buddy.dispose();
        this.buddy = null;
      }
      return;
    }
    const cfg = { kind: b.kind, color: b.color, accent: b.accent, on: this.buddyOn };
    if (!this.buddy) {
      this.buddy = new Pet(cfg, this.scene);
      this.buddy.root.scale.setScalar(0.88);
      this.buddy.shadow.scale.setScalar(0.88);
    } else this.buddy.setConfig(cfg);
  }

  hide() {
    this.root.visible = false;
    this.shadow.visible = false;
    this.buddy?.hide();
  }

  // owner: {pos, yaw}; world: para el suelo; lookAt: punto a mirar (pista)
  update(dt, owner, world, lookAt = null) {
    this.t += dt;
    if (!this.root.visible) {
      this.shadow.visible = false;
      this.buddy?.hide();
      return;
    }
    if (this.buddy) {
      this.buddy.root.visible = this.buddyOn;
      this.buddy.update(dt, { pos: this.pos, yaw: this.yaw }, world);
    }
    this.shadow.visible = true;
    const back = 1.1;
    const tx = owner.pos.x - Math.sin(owner.yaw) * back + Math.cos(owner.yaw) * 0.7;
    const tz = owner.pos.z - Math.cos(owner.yaw) * back - Math.sin(owner.yaw) * 0.7;
    if (!this.placed || this.pos.distanceTo(owner.pos) > 12) {
      this.pos.set(tx, owner.pos.y, tz);
      this.placed = true;
    }
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    let moving = false;
    if (dist > 0.5) {
      const sp = Math.min(dist * 3, 7.5);
      this.pos.x += (dx / dist) * sp * dt;
      this.pos.z += (dz / dist) * sp * dt;
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
      moving = true;
    } else if (lookAt) {
      this.yaw = dampAngle(this.yaw, Math.atan2(lookAt.x - this.pos.x, lookAt.z - this.pos.z), 4, dt);
    } else {
      this.yaw = dampAngle(this.yaw, Math.atan2(owner.pos.x - this.pos.x, owner.pos.z - this.pos.z), 3, dt);
    }
    // suelo
    const gy = world ? world.groundBelow(this.pos.x, owner.pos.y + 2, this.pos.z) : owner.pos.y;
    const groundY = gy > -5 ? gy : owner.pos.y;
    this.pos.y = damp(this.pos.y, groundY, 14, dt);
    if (moving) this.hop += dt * 12;
    const h = moving ? Math.abs(Math.sin(this.hop)) * 0.18 : Math.abs(Math.sin(this.t * 2)) * 0.015;
    this.root.position.set(this.pos.x, this.pos.y + h, this.pos.z);
    this.root.rotation.y = this.yaw;
    this.mesh.rotation.z = moving ? Math.sin(this.hop) * 0.08 : 0;
    // ladea la cabecita cuando "presiente" algo
    this.mesh.rotation.x = lookAt && !moving ? Math.sin(this.t * 3) * 0.08 - 0.08 : 0;
    this.shadow.position.set(this.pos.x, groundY + 0.02, this.pos.z);
  }

  dispose() {
    this.buddy?.dispose();
    this.buddy = null;
    this.scene.remove(this.root);
    this.scene.remove(this.shadow);
    disposeObject(this.root);
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }
}
