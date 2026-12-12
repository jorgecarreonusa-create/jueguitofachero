// Tutorial corto e interactivo: cada paso se cumple haciéndolo.
import { h, isTouch } from '../core/util.js';

export class Tutorial {
  constructor(island) {
    this.island = island;
    this.game = island.game;
    const touch = isTouch();
    this.steps = [
      { id: 'move', text: touch ? '👈 Arrastra el dedo en la parte izquierda para caminar' : '⌨️ Camina con W A S D o las flechas', sub: 'Paso 1 de 6' },
      { id: 'look', text: touch ? '👉 Desliza el dedo en la derecha para mirar alrededor' : '🖱️ Arrastra con el ratón para mirar', sub: 'Paso 2 de 6' },
      { id: 'jump', text: touch ? '⤴ Toca el botón Saltar' : '⤴ Salta con Espacio', sub: 'Paso 3 de 6' },
      { id: 'break', text: '✋ Elige la mano en tu barra y toca un bloque cercano para romperlo', sub: 'Paso 4 de 6 · también sirve el botón ⛏️' },
      { id: 'place', text: '🧱 Elige un bloque de tu barra y toca el suelo para colocarlo', sub: 'Paso 5 de 6 · el botón 🧱 coloca donde apunta la mira' },
      { id: 'emote', text: '😊 Toca el botón de emotes (arriba) y saluda', sub: 'Paso 6 de 6' },
    ];
    this.i = 0;
    this.acc = 0;
    this.yaw0 = island.rig.yaw;
    this.p0 = island.ctrl.pos.clone();
    this.paused = false;
    this.el = h('div', { class: 'tutorial-tip pe' });
    this.txt = h('div', {});
    this.sub = h('small', {});
    const skip = h('button', { class: 'btn tiny', style: { marginTop: '6px' }, onclick: () => this.finish(true) }, 'Saltar tutorial');
    this.el.append(this.txt, this.sub, skip);
    this.game.uiRoot.appendChild(this.el);
    this.show();
  }

  show() {
    const s = this.steps[this.i];
    if (!s) return;
    this.txt.textContent = s.text;
    this.sub.textContent = s.sub;
    this.el.style.animation = 'none';
    void this.el.offsetWidth;
    this.el.style.animation = '';
    if (s.id === 'break') this.island.selectSlot(0);
    if (s.id === 'place') {
      const p = this.game.profile;
      const slot = p.hotbar.findIndex((id, k) => k > 0 && id && p.inv[id] > 0);
      if (slot > 0) this.island.selectSlot(slot);
    }
  }

  next() {
    this.game.audio.sfx('ding');
    this.island.particles.sparkle(this.island.ctrl.pos.x, this.island.ctrl.pos.y + 1.8, this.island.ctrl.pos.z, 8);
    this.i++;
    if (this.i >= this.steps.length) this.finish(false);
    else this.show();
  }

  on(ev) {
    const s = this.steps[this.i];
    if (!s || this.paused) return;
    if ((s.id === 'break' && ev === 'break') || (s.id === 'place' && ev === 'place') || (s.id === 'emote' && ev === 'emote')) this.next();
  }

  pause(v) {
    this.paused = v;
    this.el.style.display = v ? 'none' : '';
  }

  update() {
    if (this.done || this.paused) return;
    const s = this.steps[this.i];
    if (!s) return;
    const isl = this.island, inp = this.game.input;
    if (s.id === 'move' && isl.ctrl.pos.distanceTo(this.p0) > 3) this.next();
    else if (s.id === 'look') {
      if (Math.abs(isl.rig.yaw - this.yaw0) > 1.2) this.next();
    } else if (s.id === 'jump' && inp.wasPressed('jump')) this.next();
    if (s.id === 'move') this.yaw0 = isl.rig.yaw;
  }

  finish(skipped) {
    if (this.done) return;
    this.done = true;
    const g = this.game;
    g.profile.tutorial.done = true;
    g.saveProfile();
    this.el.remove();
    if (!skipped) {
      g.addStars(15, 'tutorial');
      g.ui.banner('¡Listo! 🎉', 2600, 'Explora la isla: hay minijuegos, un buzón 💌 y mucho por descubrir');
      g.audio.sfx('win');
    }
    this.island.tutorial = null;
  }

  dispose() {
    this.el.remove();
  }
}
