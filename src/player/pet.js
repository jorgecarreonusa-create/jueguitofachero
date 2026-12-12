// Mascotas originales que siguen a su dueño: perrito, gatito, conejito y pollito.
import * as THREE from 'three';
import { MB, disposeObject } from '../world/models.js';
import { blobShadow } from './avatar.js';
import { damp, dampAngle } from '../core/util.js';

export const PET_KINDS = { perrito: 'Perrito', gatito: 'Gatito', conejito: 'Conejito', pollito: 'Pollito' };

function buildPet(kind, color, accent) {
  const m = new MB();
  const eye = '#3d2f47';
  switch (kind) {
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
  if (kind !== 'pollito') {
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

  // owner: {pos, yaw}; world: para el suelo; lookAt: punto a mirar (pista)
  update(dt, owner, world, lookAt = null) {
    this.t += dt;
    if (!this.root.visible) {
      this.shadow.visible = false;
      return;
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
    this.scene.remove(this.root);
    this.scene.remove(this.shadow);
    disposeObject(this.root);
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }
}
