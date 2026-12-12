// El momento del corazón de madera: la cámara se acerca, suena una melodía,
// salen corazoncitos y aparece la fecha. Si están los dos, se abrazan y se toma
// una foto recuerdo.
import * as THREE from 'three';
import { HEART_POS, HEART_DATE } from '../world/heart.js';
import { h, smoothstep } from '../core/util.js';
import { capturePhoto, showPhoto } from './photo.js';

const tmp = new THREE.Vector3();

export class HeartMoment {
  constructor(island, { first = true, together = false } = {}) {
    this.island = island;
    const g = (this.game = island.game);
    this.first = first;
    this.together = together;
    this.t = 0;
    this.cam = g.camera;
    this.p0 = this.cam.position.clone();
    this.l0 = this.cam.position.clone().add(this.cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(4));
    this.p1 = HEART_POS.clone().add(new THREE.Vector3(0.1, 0.42, 1.95));
    this.l1 = HEART_POS.clone().add(new THREE.Vector3(0, 0.42, 0));
    this.look = new THREE.Vector3();
    this.melodyAt = 1.0;
    this.dateAt = 2.4;
    this.hugAt = 6.2;
    this.photoAt = this.hugAt + 2.0;
    this.duration = together ? this.photoAt + 1.6 : first ? 10.5 : 6.5;
    this.nextHearts = 1.3;
    this.bars = h('div', { class: 'cine-bars' });
    g.uiRoot.appendChild(this.bars);
    island.hud.show(false);
    g.ui.closeAll();
    g.input.reset();
    g.input.setJoyVisible(false);
    this.prevTheme = g.audio.theme;
    g.audio.music(null);
    this.dateEl = null;
    this.photo = null;
    this.flags = {};
  }

  update(dt) {
    const g = this.game, isl = this.island;
    this.t += dt;
    const t = this.t;
    if (!this.flags.mel && t >= this.melodyAt) {
      this.flags.mel = true;
      g.audio.playHeartMelody();
    }
    if (t >= this.nextHearts && t < this.duration - 1) {
      this.nextHearts += this.first ? 0.45 : 0.7;
      isl.particles.heartsUp(HEART_POS.x, HEART_POS.y + 0.2, HEART_POS.z + 0.3, 3, Math.random() < 0.5 ? '#ff8fb1' : '#ffb0c8');
      if (Math.random() < 0.5) isl.particles.sparkle(HEART_POS.x, HEART_POS.y, HEART_POS.z + 0.3, 3, '#ffe2b0', 1.4);
    }
    if (!this.flags.date && t >= this.dateAt) {
      this.flags.date = true;
      this.dateEl = h('div', { class: 'special-date' }, HEART_DATE, h('small', {}, this.together ? 'Algo hecho con cariño, para los dos 🤎' : 'Algo hecho con cariño 🤎'));
      g.uiRoot.appendChild(this.dateEl);
    }
    // cámara
    let pos, look;
    if (this.together && t >= this.hugAt) {
      // encuadra a los dos frente al corazón
      const me = isl.ctrl.pos;
      const other = isl.partnerPos();
      const mid = tmp.copy(me);
      if (other) mid.add(other).multiplyScalar(0.5);
      if (!this.flags.hug) {
        this.flags.hug = true;
        isl.faceTowards(other || HEART_POS);
        isl.doEmote('abrazo', { silent: true, dur: 3.2 });
        g.audio.sfx('hug');
        isl.particles.heartsUp(mid.x, mid.y + 1.4, mid.z, 14);
        this.camFrom = this.cam.position.clone();
        this.lookFrom = this.look.clone();
      }
      const k = smoothstep(this.hugAt, this.hugAt + 1.3, t);
      const camTo = mid.clone().add(new THREE.Vector3(0.6, 1.45, 2.3));
      const lookTo = mid.clone().add(new THREE.Vector3(0, 1.0, 0));
      pos = this.camFrom.clone().lerp(camTo, k);
      look = this.lookFrom.clone().lerp(lookTo, k);
      if (!this.flags.photo && t >= this.photoAt) {
        this.flags.photo = true;
        this.cam.position.copy(pos);
        this.cam.lookAt(look);
        const names = isl.coupleNames();
        this.photo = capturePhoto(g.renderer, isl.scene, this.cam, { title: `💛 ${HEART_DATE} 💛`, sub: `${names} · Isla Nube`, warm: true });
        g.uiRoot.appendChild(h('div', { class: 'photo-flash' }));
        g.audio.sfx('shutter');
        setTimeout(() => document.querySelector('.photo-flash')?.remove(), 600);
      }
    } else {
      const k = smoothstep(0, 2.6, t);
      pos = tmp.copy(this.p0).lerp(this.p1, k);
      const sway = Math.sin(t * 0.5) * 0.12 * k;
      pos.x += sway;
      look = this.look.copy(this.l0).lerp(this.l1, k);
    }
    this.cam.position.copy(pos);
    this.look.copy(look);
    this.cam.lookAt(look);
    if (t >= this.duration) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    const g = this.game, isl = this.island;
    this.bars.remove();
    if (this.dateEl) {
      this.dateEl.style.transition = 'opacity 0.8s';
      this.dateEl.style.opacity = '0';
      const el = this.dateEl;
      setTimeout(() => el.remove(), 900);
    }
    isl.hud.show(true);
    g.input.setJoyVisible(true);
    g.audio.music(this.prevTheme || 'day');
    isl.cine = null;
    isl.onHeartMomentEnd(this);
    if (this.photo) showPhoto(g, this.photo, { name: 'recuerdo-15-de-julio', title: '💛 Foto recuerdo' });
  }

  dispose() {
    this.bars.remove();
    this.dateEl?.remove();
  }
}
