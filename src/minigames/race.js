// Carrera de nubes: una pista de obstáculos en el cielo. Solo contra el reloj
// (y tu mejor tiempo), o en pareja: los dos corren la misma pista a la vez.
// Si te caes, una nube te regresa al último punto de control.
import * as THREE from 'three';
import { BaseMode } from './base.js';
import { registerMode } from './registry.js';
import { h } from '../core/util.js';
import { VoxelWorld } from '../world/voxel.js';
import { generateRace } from '../../shared/race.js';
import { STATIONS } from '../../shared/constants.js';

function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

class RaceMode extends BaseMode {
  static usesIsland = true;
  static info = {
    key: 'carrera',
    name: 'Carrera de nubes',
    icon: '☁️',
    desc: 'Una pista de saltos sobre nubes de algodón. ¡A ver quién llega primero!',
    options: [
      { key: 'solo', label: '⏱️ Contra el reloj', sub: 'Supera tu mejor tiempo' },
      { key: 'pareja', label: '💞 Carrera juntos', sub: 'La misma pista, al mismo tiempo', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.records?.carrera ? `⏱️ Mejor tiempo: ${fmt(d.records.carrera)}` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    const isl = this.island;
    this.noBuild = true;
    this.interactLabel = 'carrera';
    this.gen = generateRace(this.seed);
    const G = this.gen;
    this.voxel = new VoxelWorld({ X: G.X, Y: G.Y, Z: G.Z, blocks: G.blocks, meta: G.meta, atlas: game.atlas, waterTex: game.waterTex, scene: isl.scene });
    this.voxel.rebuildAll();
    const off = this.together ? (this.host ? -1.2 : 1.2) : 0;
    const sp = { x: G.start.x + off, y: G.start.y, z: G.start.z };
    isl.enterAway(this.voxel, { key: `race:${this.seed}`, spawn: sp, respawn: () => this.respawn() });
    isl.rig.yaw = Math.PI; // mirando hacia la pista (+z)
    this.cp = 0;
    this.falls = 0;
    this.phase = 'count';
    this.time = 0;
    this.myTime = null;
    this.partnerTime = null;
    this.partnerProg = 0;
    this.progT = 0;
    this.best = game.world.data.records?.carrera || null;

    this.buildUI();
    game.audio.music('padel');
    this.sfx('portal');
    game.album('mg:carrera');
    this.later(600, () =>
      this.countdown(() => {
        this.phase = 'run';
        this.msg('☁️ ¡Corre hasta el arco de la meta!', 2200, true);
      })
    );
  }

  get blockMove() {
    return this.phase === 'count' || this.phase === 'done';
  }

  buildUI() {
    const L = this.layer;
    this.topEl = h('div', { class: 'mg-score' },
      h('div', { class: 'box' }, h('b', {}, (this.timeEl = h('span', {}, '0:00.0'))), 'tiempo'),
      h('div', { class: 'box' }, h('b', {}, (this.cpEl = h('span', {}, `0/${this.gen.checkpoints.length - 1}`))), 'puntos de control'),
      this.best ? h('div', { class: 'box' }, h('b', {}, fmt(this.best)), 'récord') : null
    );
    this.progEl = h('div', { class: 'race-prog' },
      h('div', { class: 'rp-track' }, (this.meDot = h('span', { class: 'rp-me' }, '🏃')), this.together ? (this.otherDot = h('span', { class: 'rp-other' }, '💞')) : null, h('span', { class: 'rp-goal' }, '🏁'))
    );
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.subEl = h('div', { class: 'pad-hint def-sub', style: { opacity: 0 } });
    L.append(this.topEl, this.progEl, this.msgEl, this.subEl);
    const pad = h('div', { class: 'mg-pad' });
    const jump = h('div', { class: 'abtn jump' }, '⤴', h('small', {}, 'Saltar'));
    pad.append(jump);
    this.game.input.bindButton(jump, 'jump');
    L.appendChild(pad);
  }

  msg(text, ms = 2200, sub = false) {
    const el = sub ? this.subEl : this.msgEl;
    el.textContent = text;
    el.style.opacity = 1;
    clearTimeout(sub ? this.subTimer : this.msgTimer);
    const id = setTimeout(() => el && (el.style.opacity = 0), ms);
    if (sub) this.subTimer = id;
    else this.msgTimer = id;
  }

  respawn() {
    const c = this.gen.checkpoints[this.cp];
    const isl = this.island;
    isl.ctrl.teleport(c.x, c.y + 0.1, c.z);
    isl.rig.yaw = Math.PI;
    this.falls++;
    this.msg('☁️ ¡Una nube te atrapó!', 1400, true);
  }

  progress(z) {
    return Math.max(0, Math.min(1, (z - this.gen.start.z) / (this.gen.finish.z - this.gen.start.z)));
  }

  tick(dt) {
    if (this.ended) return;
    const c = this.island.ctrl;
    if (this.phase === 'run') {
      this.time += dt;
      // puntos de control
      const cps = this.gen.checkpoints;
      for (let i = this.cp + 1; i < cps.length; i++) {
        if (c.onGround && c.pos.z >= cps[i].z0 && Math.abs(c.pos.y - cps[i].y) < 1.5) {
          this.cp = i;
          this.sfx('ding');
          this.island.particles.sparkle(c.pos.x, c.pos.y + 1, c.pos.z, 12, '#d9ccff', 0.8);
          this.msg(`✨ Punto de control ${i}`, 1400, true);
        }
      }
      // meta
      const F = this.gen.finish;
      if (c.onGround && c.pos.x >= F.x0 && c.pos.x <= F.x1 + 1 && c.pos.z >= F.z0 && c.pos.z <= F.z1 + 1 && Math.abs(c.pos.y - F.y) < 1.5) this.finishRun();
    }
    this.timeEl.textContent = fmt(this.myTime ?? this.time);
    this.cpEl.textContent = `${this.cp}/${this.gen.checkpoints.length - 1}`;
    const p = this.myTime != null ? 1 : this.progress(c.pos.z);
    this.meDot.style.left = `${p * 100}%`;
    if (this.otherDot) this.otherDot.style.left = `${this.partnerProg * 100}%`;
    if (this.together) {
      this.progT -= dt;
      if (this.progT <= 0) {
        this.progT = 0.5;
        const r = this.island.remotes.get(this.partnerId);
        if (r && r.hasState) this.partnerProg = this.partnerTime != null ? 1 : this.progress(r.pos.z);
      }
    }
  }

  finishRun() {
    if (this.myTime != null) return;
    this.myTime = Math.round(this.time * 10) / 10;
    this.phase = 'done';
    const c = this.island.ctrl;
    this.sfx('fanfare');
    this.island.particles.confetti(c.pos.x, c.pos.y + 2, c.pos.z, 60);
    this.game.ui.banner('🏁 ¡Llegaste!', 2000, fmt(this.myTime));
    this.send({ t: 'fin', tm: this.myTime });
    if (!this.together) this.later(1800, () => this.showEnd());
    else if (this.partnerTime != null) this.later(1800, () => this.showEnd());
    else {
      this.msg(`Esperando a ${this.partnerName}… 💞`, 60000, true);
      // si tarda mucho, se termina igual
      this.waitEnd = this.later(45000, () => this.showEnd());
    }
  }

  showEnd() {
    if (this.resultsOpen) return;
    clearTimeout(this.waitEnd);
    this.subEl.style.opacity = 0;
    const me = this.myTime;
    const prevBest = this.best;
    if (me != null) this.game.record('carrera', me, true);
    // el récord es de la isla: cuenta el mejor de los dos
    const newRecord = me != null && (!prevBest || me < prevBest) && !(this.partnerTime != null && this.partnerTime < me);
    let title, sub, stars;
    const lines = [[`⏱️ ${this.myName}`, me != null ? fmt(me) : '—']];
    if (this.together) {
      const other = this.partnerTime;
      lines.push([`💞 ${this.partnerName}`, other != null ? fmt(other) : '—']);
      const win = me != null && (other == null || me < other);
      const tie = me != null && other != null && me === other;
      title = tie ? '🤝 ¡Empate exacto!' : win ? '🏆 ¡Ganaste la carrera!' : `🏆 ¡Ganó ${this.partnerName}!`;
      sub = newRecord ? '¡Y es nuevo récord de la isla! ✨' : '¡Qué carrerita!';
      stars = win ? 26 : 18;
    } else {
      title = newRecord ? '🏆 ¡Nuevo récord!' : '🏁 ¡Llegaste a la meta!';
      sub = prevBest && !newRecord ? `Récord: ${fmt(prevBest)}` : 'Las nubes te aplauden ☁️';
      stars = 16 + (newRecord ? 10 : 0);
    }
    lines.push(['☁️ Caídas', this.falls]);
    this.results({ title, sub, lines, stars, why: 'carrera', againLabel: '☁️ Otra pista' });
  }

  onMsg(d) {
    if (d.t === 'fin' && Number.isFinite(d.tm)) {
      this.partnerTime = d.tm;
      this.partnerProg = 1;
      if (this.myTime == null) this.game.ui.toast(`🏁 ¡${this.partnerName} ya llegó! (${fmt(d.tm)})`, 'lav', 2600);
      else this.later(900, () => this.showEnd());
    }
  }

  cleanup() {
    clearTimeout(this.msgTimer);
    clearTimeout(this.subTimer);
    this.island.leaveAway({ x: STATIONS.carrera.x + 0.5, y: 12, z: STATIONS.carrera.z + 2.5 });
    this.voxel.dispose();
  }
}

registerMode(RaceMode);
