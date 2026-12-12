// Cámara en tercera persona (con choque contra bloques) o primera persona.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;
    this.pitch = 0.35;
    this.dist = 5.4;
    this.curDist = 5.4;
    this.mode = 'third';
    this.target = new THREE.Vector3();
    this.shake = 0;
    this.tmp = new THREE.Vector3();
    this.dir = new THREE.Vector3();
  }

  applyLook({ dx, dy }, sens = 1) {
    this.yaw -= dx * 0.0058 * sens;
    this.pitch += dy * 0.0046 * sens;
    if (this.mode === 'first') this.pitch = clamp(this.pitch, -1.45, 1.45);
    else this.pitch = clamp(this.pitch, -0.45, 1.3);
  }

  // targetPos: pies del jugador
  update(dt, targetPos, world, eye = 1.35) {
    const cam = this.camera;
    if (this.mode === 'first') {
      cam.position.set(targetPos.x, targetPos.y + eye, targetPos.z);
      const cp = Math.cos(this.pitch);
      this.dir.set(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
      cam.lookAt(this.tmp.copy(cam.position).add(this.dir));
    } else {
      this.target.set(targetPos.x, targetPos.y + 1.35, targetPos.z);
      const cp = Math.cos(this.pitch);
      this.dir.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
      let want = this.dist;
      if (world) {
        const hit = world.raycast(this.target, this.dir, this.dist + 0.3, { solidOnly: true });
        if (hit) want = Math.max(0.7, hit.dist - 0.35);
      }
      this.curDist = want < this.curDist ? want : damp(this.curDist, want, 4, dt);
      cam.position.copy(this.target).addScaledVector(this.dir, this.curDist);
      cam.lookAt(this.target);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2);
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.3;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.3;
    }
  }

  // Dirección del centro de la pantalla
  forward(out = new THREE.Vector3()) {
    return this.camera.getWorldDirection(out);
  }
}
