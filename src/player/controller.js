// Movimiento del jugador con colisiones contra los bloques, salto, auto-escalón
// (sube un bloque solo, muy cómodo en celular) y nado.
import * as THREE from 'three';
import { damp } from '../core/util.js';

const W = 0.56; // ancho
const H = 1.45; // alto
const GRAV = 26;
const JUMP = 8.7;

export class PlayerController {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.onGround = false;
    this.inWater = false;
    this.renderY = 0;
    this.speed = 0;
    this.frozen = false;
    this.walkSpeed = 5.2;
    this.stepTimer = 0;
    this.extraSolids = null; // función opcional (x,y,z) => bool
  }

  setWorld(w) {
    this.world = w;
  }

  teleport(x, y, z) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.renderY = y;
  }

  solid(x, y, z) {
    if (this.world.solidAt(x, y, z)) return true;
    return this.extraSolids ? this.extraSolids(x, y, z) : false;
  }

  collides(px, py, pz) {
    const x0 = Math.floor(px - W / 2), x1 = Math.floor(px + W / 2 - 1e-4);
    const y0 = Math.floor(py), y1 = Math.floor(py + H - 1e-4);
    const z0 = Math.floor(pz - W / 2), z1 = Math.floor(pz + W / 2 - 1e-4);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (this.solid(x, y, z)) return true;
    return false;
  }

  waterAt(px, py, pz) {
    return this.world.get(Math.floor(px), Math.floor(py + 0.4), Math.floor(pz)) === 27;
  }

  // move: {x,y} del joystick, camYaw: orientación de la cámara
  update(dt, move, camYaw, { jump = false, speedMul = 1, faceYaw = null } = {}) {
    dt = Math.min(dt, 0.05);
    const f = { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
    const r = { x: Math.cos(camYaw), z: -Math.sin(camYaw) };
    let mx = 0, mz = 0;
    if (!this.frozen) {
      mx = f.x * move.y + r.x * move.x;
      mz = f.z * move.y + r.z * move.x;
    }
    const mlen = Math.hypot(mx, mz);
    this.inWater = this.waterAt(this.pos.x, this.pos.y, this.pos.z);
    const sp = this.walkSpeed * speedMul * (this.inWater ? 0.6 : 1);
    const tvx = mx * sp, tvz = mz * sp;
    const accel = this.onGround ? 40 : 14;
    this.vel.x = damp(this.vel.x, tvx, accel * 0.35, dt);
    this.vel.z = damp(this.vel.z, tvz, accel * 0.35, dt);
    if (mlen > 0.05) this.yaw = Math.atan2(mx, mz);
    if (faceYaw !== null) this.yaw = faceYaw;

    if (this.inWater) {
      this.vel.y -= 9 * dt;
      if (jump && !this.frozen) this.vel.y = Math.max(this.vel.y, 3.6);
      this.vel.y = Math.max(this.vel.y, -3.2);
    } else {
      this.vel.y -= GRAV * dt;
      if (jump && this.onGround && !this.frozen) {
        this.vel.y = JUMP;
        this.onGround = false;
        this.justJumped = true;
      }
      this.vel.y = Math.max(this.vel.y, -32);
    }

    // eje Y
    const wasGround = this.onGround;
    let ny = this.pos.y + this.vel.y * dt;
    this.onGround = false;
    if (this.collides(this.pos.x, ny, this.pos.z)) {
      if (this.vel.y < 0) {
        ny = Math.floor(ny) + 1;
        if (this.collides(this.pos.x, ny, this.pos.z)) ny = this.pos.y;
        this.onGround = true;
        if (!wasGround && this.vel.y < -6) this.justLanded = true;
      } else {
        ny = this.pos.y;
      }
      this.vel.y = 0;
    }
    this.pos.y = ny;

    // ejes X y Z con auto-escalón
    const stepUp = (nx, nz) => {
      if (!(this.onGround || wasGround || this.inWater)) return false;
      const up = Math.floor(this.pos.y) + 1.001;
      if (up - this.pos.y > 1.1) return false;
      if (!this.collides(nx, up, nz) && !this.collides(this.pos.x, up, this.pos.z)) {
        this.pos.y = up;
        return true;
      }
      return false;
    };
    const nx = this.pos.x + this.vel.x * dt;
    if (!this.collides(nx, this.pos.y, this.pos.z)) this.pos.x = nx;
    else if (Math.abs(this.vel.x) > 0.5 && mlen > 0.1 && stepUp(nx, this.pos.z)) this.pos.x = nx;
    else this.vel.x = 0;
    const nz = this.pos.z + this.vel.z * dt;
    if (!this.collides(this.pos.x, this.pos.y, nz)) this.pos.z = nz;
    else if (Math.abs(this.vel.z) > 0.5 && mlen > 0.1 && stepUp(this.pos.x, nz)) this.pos.z = nz;
    else this.vel.z = 0;

    // ¿sigue en el suelo?
    if (!this.onGround && this.vel.y <= 0 && this.collides(this.pos.x, this.pos.y - 0.05, this.pos.z)) this.onGround = true;

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // suavizado visual del auto-escalón
    if (Math.abs(this.renderY - this.pos.y) > 2) this.renderY = this.pos.y;
    this.renderY = damp(this.renderY, this.pos.y, this.pos.y > this.renderY ? 18 : 40, dt);
    if (this.pos.y < this.renderY) this.renderY = this.pos.y;
  }
}
