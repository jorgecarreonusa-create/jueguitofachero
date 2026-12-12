// La pareja vista desde este teléfono: avatar + mascota con interpolación suave
// (se dibuja ~130 ms "en el pasado" para que no se vea a saltos con datos móviles).
import * as THREE from 'three';
import { Avatar, blobShadow } from './avatar.js';
import { Pet } from './pet.js';
import { dampAngle, damp } from '../core/util.js';

const DELAY = 130;

export class RemotePlayer {
  constructor(scene, member) {
    this.scene = scene;
    this.id = member.id;
    this.id = member.id;
    this.name = member.name || 'Pareja';
    this.avatar = new Avatar(member.look || {}, this.name);
    scene.add(this.avatar.root);
    this.shadow = blobShadow(0.9);
    scene.add(this.shadow);
    this.pet = new Pet(member.pet || { kind: 'perrito', color: '#fff6ea', accent: '#ffb3c7', on: true }, scene);
    this.petOn = member.pet ? member.pet.on !== false : true;
    this.buf = [];
    this.pos = new THREE.Vector3(0, -50, 0);
    this.yaw = 0;
    this.speed = 0;
    this.onGround = true;
    this.sitting = false;
    this.lastEi = -1;
    this.emote = null;
    this.emoteAt = 0;
    this.st = null;
    this.hasState = false;
    this.online = member.online !== false;
    this.visible = true;
    this.lastRecv = 0;
  }

  setMember(m) {
    this.online = m.online !== false;
    if (m.look) this.avatar.setLook(m.look);
    if (m.name && m.name !== this.name) {
      this.name = m.name;
      this.avatar.setName(m.name);
    }
    if (m.pet) {
      this.pet.setConfig(m.pet);
      this.petOn = m.pet.on !== false;
    }
  }

  push(st) {
    if (!Array.isArray(st.p) || st.p.length !== 3) return;
    const t = Number(st.ts) || Date.now();
    const e = { t, x: +st.p[0], y: +st.p[1], z: +st.p[2], yaw: +st.yw || 0, sp: +st.sp || 0, g: st.g !== false };
    if (![e.x, e.y, e.z].every(Number.isFinite)) return;
    const last = this.buf[this.buf.length - 1];
    if (last && t <= last.t) return;
    this.buf.push(e);
    if (this.buf.length > 30) this.buf.shift();
    this.st = st;
    this.lastRecv = performance.now();
    if (!this.hasState) {
      this.hasState = true;
      this.pos.set(e.x, e.y, e.z);
      this.yaw = e.yaw;
    }
    this.sitting = !!st.sit;
    this.avatar.dizzy = !!st.dz;
    if (typeof st.ei === 'number' && st.ei !== this.lastEi) {
      const first = this.lastEi === -1;
      this.lastEi = st.ei;
      if (!first && st.em) {
        this.avatar.playEmote(st.em, st.em === 'sentarse' ? 6 : st.em === 'beso' ? 3.4 : 2.4);
        this.emote = st.em;
        this.emoteAt = performance.now();
      }
    }
    this.avatar.racket.visible = st.tl === 'racket';
    this.avatar.blaster.visible = st.tl === 'blaster';
  }

  // now: reloj de sesión (sincronizado con el servidor)
  // awayKey: en qué mundo aparte estoy yo ('' = la isla); solo se ve a la pareja si está en el mismo
  update(dt, now, world, awayKey = '') {
    const show = this.online && this.hasState && this.visible && !this.cineHide && !(this.st && this.st.mg) && ((this.st && this.st.aw) || '') === awayKey && !this.modeHide;
    this.avatar.root.visible = show;
    this.shadow.visible = show;
    if (!show) {
      this.pet.root.visible = false;
      this.pet.shadow.visible = false;
      return;
    }
    const rt = now - DELAY;
    const b = this.buf;
    let tx = this.pos.x, ty = this.pos.y, tz = this.pos.z, tyaw = this.yaw, sp = 0, g = true;
    if (b.length) {
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > rt) i--;
      const B = b[i], A = i > 0 ? b[i - 1] : null;
      if (A && rt >= A.t && rt <= B.t) {
        const k = (rt - A.t) / Math.max(1, B.t - A.t);
        tx = A.x + (B.x - A.x) * k;
        ty = A.y + (B.y - A.y) * k;
        tz = A.z + (B.z - A.z) * k;
        tyaw = B.yaw;
        sp = B.sp;
        g = B.g;
      } else {
        const L = b[b.length - 1];
        tx = L.x;
        ty = L.y;
        tz = L.z;
        tyaw = L.yaw;
        sp = performance.now() - this.lastRecv > 500 ? 0 : L.sp;
        g = L.g;
      }
    }
    if (this.pos.distanceToSquared({ x: tx, y: ty, z: tz }) > 64) this.pos.set(tx, ty, tz);
    else {
      this.pos.x = damp(this.pos.x, tx, 20, dt);
      this.pos.y = damp(this.pos.y, ty, 20, dt);
      this.pos.z = damp(this.pos.z, tz, 20, dt);
    }
    this.yaw = dampAngle(this.yaw, tyaw, 14, dt);
    this.speed = sp;
    this.onGround = g;
    const r = this.avatar.root;
    r.position.copy(this.pos);
    if (this.sitting) r.position.y += 0.08;
    r.rotation.y = this.yaw;
    this.avatar.update(dt, { speed: this.sitting ? 0 : sp, onGround: g, sitting: this.sitting });
    const gy = world ? world.groundBelow(this.pos.x, this.pos.y + 0.5, this.pos.z) : this.pos.y;
    this.shadow.position.set(this.pos.x, (gy > -5 ? gy : this.pos.y) + 0.03, this.pos.z);
    this.pet.root.visible = this.petOn && !this.petHide;
    this.pet.update(dt, { pos: this.pos, yaw: this.yaw }, world);
  }

  recentEmote(name, ms = 4500) {
    return this.emote === name && performance.now() - this.emoteAt < ms;
  }

  dispose() {
    this.scene.remove(this.avatar.root);
    this.scene.remove(this.shadow);
    this.avatar.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.pet.dispose();
  }
}
