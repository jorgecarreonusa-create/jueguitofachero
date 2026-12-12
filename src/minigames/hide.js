// Escondidas con gadgets: quien se esconde se disfraza de un mueble de la
// isla (idéntico a los de verdad) y quien busca usa un dron con radar,
// cámaras que avisan si algo se mueve y su instinto. Se turnan los papeles.
// En modo solo, Malvi (una nubecita traviesa) se esconde y tú la buscas.
//
// Se juega sobre la isla de verdad. El anfitrión lleva el reloj y los
// puntos; cada teléfono dibuja el disfraz del otro.
import * as THREE from 'three';
import { BaseMode } from './base.js';
import { registerMode } from './registry.js';
import { h, clamp, damp } from '../core/util.js';
import { MB, furnitureGeometry, toonVC, makeToonVC } from '../world/models.js';
import { mulberry32 } from '../../shared/rng.js';
import { BLOCKS, BLOCK_BY_KEY, isModel } from '../../shared/blocks.js';
import { HEART_ZONE, isProtected, WORLD_X, WORLD_Z } from '../../shared/constants.js';

const PROPS = [
  { key: 'maceta', name: 'Maceta', icon: '🪴' },
  { key: 'banca', name: 'Banca', icon: '🪑' },
  { key: 'farol', name: 'Farol', icon: '🏮' },
  { key: 'silla', name: 'Silla', icon: '💺' },
  { key: 'mesa', name: 'Mesita', icon: '🍵' },
  { key: 'cojin', name: 'Cojín', icon: '🛋️' },
  { key: 'peluche', name: 'Peluche nube', icon: '☁️' },
  { key: 'cerca', name: 'Cerquita', icon: '🚧' },
  { key: 'estante', name: 'Estante', icon: '📚' },
  { key: 'cama_mascota', name: 'Camita', icon: '🐾' },
  { key: 'reloj', name: 'Reloj de sol', icon: '🕰️' },
];
const PROP_IDX = Object.fromEntries(PROPS.map((p, i) => [p.key, i]));
const HIDE_T = 30;
const SEEK_T = 120;
const SOLO_SEEK_T = 150;
const DRONE_T = 9;
const DRONE_CD = 22;
const MAX_CAMS = 3;
const CAM_R = 7.5;

function inHeartZone(x, y, z) {
  const zn = HEART_ZONE;
  return x >= zn.x0 - 1 && x <= zn.x1 + 1 && z >= zn.z0 - 1 && z <= zn.z1 + 1 && y >= zn.y0 && y <= zn.y1;
}

function heat(d) {
  if (d < 6) return { t: '🔥 ¡Muy caliente!', c: '#ff6f91' };
  if (d < 12) return { t: '🌶️ Caliente', c: '#ff9e7a' };
  if (d < 20) return { t: '🌤️ Tibio', c: '#ffc85c' };
  return { t: '❄️ Frío', c: '#8fc8ff' };
}

class HideMode extends BaseMode {
  static usesIsland = true;
  static info = {
    key: 'escondidas',
    name: 'Escondidas con gadgets',
    icon: '👀',
    desc: 'Uno se disfraza de mueble y el otro busca con dron y cámaras. ¡Se turnan!',
    options: [
      { key: 'solo', label: '🔎 Buscar a Malvi', sub: 'Una nubecita traviesa se esconde' },
      { key: 'pareja', label: '💞 Jugar juntos', sub: 'Dos rondas: cada quien se esconde una vez', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.records?.escondidas ? `⏱️ Encontrada más rápida: ${d.records.escondidas} s` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    const isl = this.island;
    this.rng = mulberry32(this.seed);
    this.noBuild = true;
    this.interactLabel = 'escondidas';
    this.meIdx = this.host ? 0 : 1;
    this.rounds = this.together ? 2 : 1;
    this.round = 0;
    this.scores = [0, 0];
    this.foundCount = 0;
    this.phase = 'intro';
    this.timer = 0;
    this.hider = 1; // 0 = anfitrión, 1 = invitado (o Malvi en solo)
    this.disguised = false;
    this.propK = Math.floor(this.rng() * PROPS.length);
    this.propRot = 0;
    this.taunts = 0;
    this.droneT = 0;
    this.droneCd = 0;
    this.cams = [];
    this.heatT = 0;
    this.beepT = 0;
    this.camAlertT = 0;
    this.botTauntT = 0;
    this.syncT = 0;
    this.remoteProp = null; // {k,x,y,z,r} del otro (o de Malvi)
    this.tmpV = new THREE.Vector3();

    // el disfraz propio y el del otro (mismos modelos que los muebles de la isla)
    this.myProp = new THREE.Mesh(furnitureGeometry(PROPS[this.propK].key), toonVC());
    this.myProp.visible = false;
    this.otherProp = new THREE.Mesh(furnitureGeometry('maceta'), toonVC());
    this.otherProp.visible = false;
    this.root.add(this.myProp, this.otherProp);
    this.buildGadgets();

    // la mascota se queda descansando (¡si no, delataría a quien se esconde!)
    this.petWasVisible = isl.pet.root.visible;
    isl.pet.root.visible = false;
    for (const r of isl.remotes.values()) r.petHide = true;

    this.buildUI();
    game.audio.music('hide');
    this.stat('hidePlays');
    game.album('mg:escondidas');
    if (this.host) this.later(900, () => this.startRound());
    if (!game.profile.seen?.hideHelp) {
      game.profile.seen = game.profile.seen || {};
      game.profile.seen.hideHelp = 1;
      game.profileDirty = true;
      this.later(300, () => this.help());
    }
  }

  get iHide() {
    return this.together && this.hider === this.meIdx;
  }
  get iSeek() {
    return !this.iHide;
  }
  get blockMove() {
    return (this.iHide && this.disguised) || (this.iSeek && (this.phase === 'hide' || this.droneT > 0)) || this.phase === 'intro' || this.phase === 'end';
  }
  get blockLook() {
    return this.iSeek && this.phase === 'hide';
  }
  get hideLocalAvatar() {
    return this.iHide && this.disguised;
  }
  get speedMul() {
    return 1.05;
  }

  // ---------- gadgets ----------
  buildGadgets() {
    const m = new MB();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      m.cyl(0.03, 0.03, 0.95, '#c99d74', Math.sin(a) * 0.2, 0.45, Math.cos(a) * 0.2, { rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 });
    }
    m.box(0.36, 0.26, 0.3, '#a9d8ff', 0, 1.0, 0, { r: 0.07 });
    m.cyl(0.09, 0.1, 0.12, '#5a4668', 0, 1.0, 0.2, { rx: Math.PI / 2 });
    this.camGeo = m.geometry();
    const d = new MB();
    d.box(0.36, 0.1, 0.36, '#ffb3c7', 0, 0, 0, { r: 0.04 });
    for (const [x, z] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]]) {
      d.cyl(0.02, 0.02, 0.12, '#5a4668', x, 0.06, z);
      d.cyl(0.14, 0.14, 0.015, '#ffffff', x, 0.12, z, { seg: 12 });
    }
    d.sphere(0.06, '#5a4668', 0, -0.05, 0.18);
    this.drone = new THREE.Mesh(d.geometry(), toonVC());
    this.drone.scale.setScalar(1.6);
    this.drone.visible = false;
    this.root.add(this.drone);
    this.camMat = makeToonVC();
    this.dronePos = new THREE.Vector3();
  }

  // ---------- interfaz ----------
  buildUI() {
    const L = this.layer;
    this.topEl = h('div', { class: 'mg-score hide-top' },
      h('div', { class: 'box' }, h('b', {}, (this.roleEl = h('span', {}, '👀'))), (this.roleSub = h('span', {}, 'Escondidas'))),
      h('div', { class: 'box' }, h('b', {}, (this.timerEl = h('span', {}, '—'))), (this.phaseEl = h('span', {}, ''))),
      this.together ? h('div', { class: 'box' }, h('b', {}, (this.scoreEl = h('span', {}, '0 · 0'))), 'puntos') : null
    );
    this.heatEl = h('div', { class: 'hide-heat', style: { display: 'none' } }, '');
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.subEl = h('div', { class: 'pad-hint def-sub', style: { opacity: 0 } });
    this.blind = h('div', { class: 'hide-blind', style: { display: 'none' } }, h('div', { class: 'hb-emoji' }, '🙈'), (this.blindTxt = h('div', { class: 'hb-txt' }, '')), (this.blindN = h('div', { class: 'hb-n' }, '')));
    this.propChip = h('div', { class: 'hide-chip', style: { display: 'none' } }, '');
    L.append(this.topEl, this.heatEl, this.msgEl, this.subEl, this.propChip, this.blind);

    const pad = h('div', { class: 'mg-pad def-pad' });
    this.jumpBtn = h('div', { class: 'abtn jump' }, '⤴', h('small', {}, 'Saltar'));
    pad.appendChild(this.jumpBtn);
    this.game.input.bindButton(this.jumpBtn, 'jump');
    // quien busca
    this.catchBtn = this.button('act def-fire', '🫳', 'Atrapar', () => this.tryCatch(), pad);
    this.droneBtn = this.button('alt', '🛸', 'Dron', () => this.launchDrone(), pad);
    this.camBtn = this.button('alt2', '📷', `Cámara ${MAX_CAMS}`, () => this.placeCam(), pad);
    // quien se esconde
    this.disBtn = this.button('act def-fire', '🎭', 'Disfrazarme', () => this.toggleDisguise(), pad);
    this.nextBtn = this.button('alt2', '🔁', 'Cambiar', () => this.nextProp(), pad);
    this.tauntBtn = this.button('alt', '📣', 'Ruidito', () => this.taunt(), pad);
    L.appendChild(pad);
    this.readyBtn = h('button', { class: 'btn mint def-ready', style: { display: 'none' }, onclick: () => this.hiderReady() }, '✅ ¡Listo, búscame!');
    L.appendChild(this.readyBtn);
    this.setRoleUI();
  }

  help() {
    const g = this.game;
    g.ui.modal({
      title: '👀 Escondidas con gadgets',
      narrow: true,
      render: (body) => {
        const li = (a, b) => h('div', { class: 'row' }, h('div', { style: { fontSize: '26px', width: '36px', textAlign: 'center' } }, a), h('div', { class: 'grow' }, b));
        body.append(
          li('🎭', 'Quien se esconde se disfraza de un mueble. Disfrazad@ no te puedes mover: quítate el disfraz para cambiar de lugar.'),
          li('📣', 'El ruidito da puntos extra… pero te delata un poquito.'),
          li('🛸', 'Quien busca tiene un dron con radar: pita más rápido cerca de quien se esconde.'),
          li('📷', 'Las cámaras avisan si algo se mueve cerca. El calor (❄️→🔥) dice qué tan cerca vas.'),
          li('🫳', 'Mira al mueble sospechoso y toca Atrapar. Si te equivocas pierdes 5 segundos.'),
          h('div', { class: 'menu-row', style: { marginTop: '8px' } }, h('button', { class: 'btn pink', onclick: () => g.ui.closeAll() }, '¡A jugar!'))
        );
      },
    });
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

  setRoleUI() {
    const hide = this.iHide;
    const seekPhase = this.phase === 'seek';
    const play = this.phase === 'hide' || seekPhase;
    this.roleEl.textContent = hide ? '🙈' : '🔎';
    this.roleSub.textContent = hide ? 'Te escondes' : this.together ? 'Buscas' : 'Buscas a Malvi';
    for (const b of [this.catchBtn, this.droneBtn, this.camBtn]) b.style.display = !hide && seekPhase ? '' : 'none';
    for (const b of [this.disBtn, this.nextBtn]) b.style.display = hide && play ? '' : 'none';
    this.tauntBtn.style.display = hide && seekPhase && this.disguised ? '' : 'none';
    this.readyBtn.style.display = hide && this.phase === 'hide' && this.disguised ? '' : 'none';
    this.propChip.style.display = hide && play ? '' : 'none';
    this.heatEl.style.display = !hide && seekPhase ? '' : 'none';
    this.blind.style.display = !hide && this.phase === 'hide' ? '' : 'none';
    this.disBtn.querySelector('small').textContent = this.disguised ? 'Quitarme' : 'Disfrazarme';
    this.disBtn.querySelector('span').textContent = this.disguised ? '🙋' : '🎭';
    const P = PROPS[this.propK];
    this.propChip.textContent = `${P.icon} Disfraz: ${P.name}${this.disguised ? ' · ¡no te muevas!' : ''}`;
    this.camBtn.querySelector('small').textContent = `Cámara ${MAX_CAMS - this.cams.length}`;
    this.camBtn.classList.toggle('locked', this.cams.length >= MAX_CAMS);
    this.droneBtn.classList.toggle('locked', this.droneCd > 0 || this.droneT > 0);
    if (this.scoreEl) this.scoreEl.textContent = `${this.scores[this.meIdx]} · ${this.scores[1 - this.meIdx]}`;
  }

  // ---------- rondas (el anfitrión manda) ----------
  startRound() {
    if (this.ended) return;
    const hider = this.together ? (this.round === 0 ? 1 : 0) : 1;
    const d = { t: 'ph', ph: 'hide', r: this.round, hid: hider, dur: this.together ? HIDE_T : 4 };
    this.send(d);
    this.applyPhase(d);
  }

  applyPhase(d) {
    const prevPhase = this.phase;
    this.phase = d.ph;
    this.round = d.r;
    this.hider = d.hid;
    this.timer = d.dur;
    if (d.ph === 'hide') {
      this.resetRound();
      if (this.iHide) {
        this.msg(`🙈 ¡Escóndete! Ronda ${this.round + 1}/${this.rounds}`, 2600);
        this.msg('Ve a un buen lugar y toca 🎭 para disfrazarte', 4500, true);
      } else if (this.together) {
        this.blindTxt.textContent = `${this.partnerName} se está escondiendo…`;
        this.msg(`🔎 Te toca buscar · Ronda ${this.round + 1}/${this.rounds}`, 2600);
      } else {
        this.blindTxt.textContent = 'Malvi se está escondiendo…';
        this.botHide();
      }
      if (this.iSeek) this.sfx('ui');
    } else if (d.ph === 'seek') {
      if (this.iHide) {
        if (!this.disguised) this.toggleDisguise(true);
        this.msg('🔎 ¡Ya te están buscando!', 2200);
      } else {
        this.msg(this.together ? `🔎 ¡A buscar a ${this.partnerName}!` : '🔎 ¡A buscar a Malvi!', 2400);
        this.msg('Usa el dron 🛸, pon cámaras 📷 y sigue el calor 🔥', 4200, true);
        this.sfx('whistle');
        this.heatT = 0;
      }
    }
    if (prevPhase !== this.phase) this.setRoleUI();
  }

  resetRound() {
    this.disguised = false;
    this.taunts = 0;
    this.myProp.visible = false;
    this.otherProp.visible = false;
    this.remoteProp = null;
    this.island.ctrl.extraSolids = null;
    for (const c of this.cams) this.root.remove(c.mesh);
    this.cams = [];
    this.droneT = 0;
    this.droneCd = 0;
    this.drone.visible = false;
    for (const r of this.island.remotes.values()) r.modeHide = false;
    // cada quien vuelve a la plaza para empezar parejo
    const c = this.island.ctrl;
    const off = this.meIdx === 0 ? -1.2 : 1.2;
    c.teleport(25.5 + off, 12, 43.5);
    this.island.unstuck();
    this.island.rig.yaw = Math.PI;
  }

  hiderReady() {
    if (!this.iHide || this.phase !== 'hide' || !this.disguised) return;
    this.readyBtn.style.display = 'none';
    if (this.host) this.startSeek();
    else this.send({ t: 'ready' });
  }

  startSeek() {
    if (this.phase !== 'hide') return;
    const d = { t: 'ph', ph: 'seek', r: this.round, hid: this.hider, dur: this.together ? SEEK_T : SOLO_SEEK_T };
    this.send(d);
    this.applyPhase(d);
  }

  // Fin de ronda: el anfitrión reparte los puntos.
  endRound(found, left) {
    if (!this.host || this.phase !== 'seek') return;
    const seeker = 1 - this.hider;
    const sc = [...this.scores];
    if (this.together) {
      if (found) sc[seeker] += 30 + Math.round(left);
      else sc[this.hider] += 60;
      sc[this.hider] += this.taunts * 5;
    }
    const d = { t: 'rend', found: found ? 1 : 0, left: Math.round(left), sc, r: this.round };
    this.send(d);
    this.applyRoundEnd(d);
  }

  applyRoundEnd(d) {
    this.phase = 'between';
    this.scores = d.sc;
    if (d.found) {
      this.foundCount++;
      this.stat('hideFound');
      if (this.iSeek) this.game.record('escondidas', (this.together ? SEEK_T : SOLO_SEEK_T) - d.left, true);
    }
    // se revela el escondite
    const p = this.iHide ? this.island.ctrl.pos : this.remoteProp;
    if (p) {
      this.island.particles.confetti(p.x, p.y + 1.2, p.z, 40);
      this.island.particles.heartsUp(p.x, p.y + 1, p.z, 8);
    }
    const hiderName = this.iHide ? 'tú' : this.together ? this.partnerName : 'Malvi';
    if (d.found) {
      this.sfx(this.iSeek ? 'win' : 'giggle');
      this.msg(this.iSeek ? `🎉 ¡Encontraste a ${hiderName}!` : '😳 ¡Te encontraron!', 2600);
    } else {
      this.sfx(this.iHide ? 'win' : 'lose');
      this.msg(this.iHide ? '🏆 ¡Nadie te encontró!' : `⏰ ¡${this.together ? this.partnerName : 'Malvi'} ganó esta vez!`, 2600);
      if (!this.iHide && this.remoteProp) this.msg(`Estaba disfrazad@ de ${PROPS[this.remoteProp.k].name.toLowerCase()} ${PROPS[this.remoteProp.k].icon}`, 3200, true);
    }
    // quitar disfraces y mostrar a todos
    this.disguised = false;
    this.myProp.visible = false;
    this.island.ctrl.extraSolids = null;
    for (const r of this.island.remotes.values()) r.modeHide = false;
    if (this.botMesh) this.botMesh.visible = true;
    this.setRoleUI();
    this.lastRound = d;
    if (this.host) {
      if (d.r + 1 < this.rounds) this.later(3600, () => {
        this.round = d.r + 1;
        this.startRound();
      });
      else this.later(3200, () => {
        const f = { t: 'fin', sc: this.scores, fc: this.foundCount };
        this.send(f);
        this.showEnd(f);
      });
    }
  }

  // ---------- quien se esconde ----------
  toggleDisguise(force = false) {
    if (!this.iHide || (this.phase !== 'hide' && this.phase !== 'seek')) return;
    const isl = this.island, c = isl.ctrl;
    if (this.disguised) {
      this.disguised = false;
      this.myProp.visible = false;
      this.send({ t: 'dis', on: 0 });
      this.sfx('poof');
      isl.particles.burst(c.pos.x, c.pos.y + 0.6, c.pos.z, '#ffffff', 10);
      this.setRoleUI();
      return;
    }
    const x = Math.floor(c.pos.x), y = Math.floor(c.pos.y + 0.05), z = Math.floor(c.pos.z);
    const v = isl.mainVoxel;
    const okGround = c.onGround && v.solidAt(x, y - 1, z) && v.get(x, y, z) === 0;
    if (!force && !okGround) {
      this.msg('Párate en el suelo, en un lugar libre', 1800, true);
      this.sfx('error');
      return;
    }
    if (!force && (inHeartZone(x, y, z) || isProtected(x, y, z))) {
      this.msg('Este rincón es especial: escóndete en otro lado 💛', 2200, true);
      this.sfx('error');
      return;
    }
    if (okGround) c.teleport(x + 0.5, y, z + 0.5);
    this.propRot = ((Math.round(c.yaw / (Math.PI / 2)) % 4) + 4) % 4;
    this.disguised = true;
    this.showMyProp();
    this.send({ t: 'dis', on: 1, pk: this.propK, x: c.pos.x, y: c.pos.y, z: c.pos.z, r: this.propRot });
    this.sfx('poof');
    isl.particles.burst(c.pos.x, c.pos.y + 0.6, c.pos.z, '#ffffff', 14);
    this.setRoleUI();
  }

  showMyProp() {
    const c = this.island.ctrl;
    this.myProp.geometry = furnitureGeometry(PROPS[this.propK].key);
    this.myProp.position.set(c.pos.x, c.pos.y, c.pos.z);
    this.myProp.rotation.y = (this.propRot * Math.PI) / 2;
    this.myProp.visible = true;
  }

  nextProp() {
    if (!this.iHide) return;
    this.propK = (this.propK + 1) % PROPS.length;
    this.sfx('ui');
    if (this.disguised) {
      const c = this.island.ctrl;
      this.showMyProp();
      this.send({ t: 'dis', on: 1, pk: this.propK, x: c.pos.x, y: c.pos.y, z: c.pos.z, r: this.propRot });
      this.island.particles.burst(c.pos.x, c.pos.y + 0.6, c.pos.z, '#ffffff', 8);
    }
    this.setRoleUI();
  }

  taunt() {
    if (!this.iHide || this.phase !== 'seek' || !this.disguised) return;
    const now = performance.now();
    if (now - (this.lastTaunt || 0) < 6000) {
      this.msg('Espera un ratito para otro ruidito 🤫', 1500, true);
      return;
    }
    this.lastTaunt = now;
    this.taunts++;
    this.sfx('squeak');
    const c = this.island.ctrl;
    this.island.particles.sparkle(c.pos.x, c.pos.y + 1, c.pos.z, 8, '#fff1b0', 0.6);
    this.msg(`📣 ¡Piii! +5 puntitos (${this.taunts})`, 1600, true);
    this.send({ t: 'taunt' });
  }

  // ---------- Malvi (solo) ----------
  botHide() {
    const isl = this.island, v = isl.mainVoxel, r = this.rng;
    const items = [...isl.decor.items.values()].filter((it) => BLOCKS[it.id].key !== 'columpio' && BLOCKS[it.id].key !== 'replica_corazon');
    const free = (x, y, z) => v.inBounds(x, y, z) && v.get(x, y, z) === 0 && v.get(x, y + 1, z) === 0 && v.solidAt(x, y - 1, z) && v.get(x, y - 1, z) !== BLOCK_BY_KEY.agua.id && !isProtected(x, y, z) && !inHeartZone(x, y, z);
    let spot = null;
    // junto a otro mueble se nota menos
    for (let k = 0; k < 60 && !spot && items.length; k++) {
      const it = items[Math.floor(r() * items.length)];
      const [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(r() * 4)];
      const x = it.x + dx, z = it.z + dz, y = it.y;
      if (free(x, y, z)) {
        const twin = PROP_IDX[BLOCKS[it.id].key];
        spot = { x, y, z, k: twin !== undefined && r() < 0.6 ? twin : Math.floor(r() * PROPS.length), rot: it.r };
      }
    }
    for (let k = 0; k < 400 && !spot; k++) {
      const a = r() * Math.PI * 2, rr = 5 + r() * 19;
      const x = Math.floor(31.5 + Math.cos(a) * rr), z = Math.floor(31.5 + Math.sin(a) * rr);
      const y = v.groundBelow(x + 0.5, 30, z + 0.5);
      if (y > 5 && free(x, y, z)) spot = { x, y, z, k: Math.floor(r() * PROPS.length), rot: Math.floor(r() * 4) };
    }
    if (!spot) spot = { x: 40, y: 12, z: 40, k: 0, rot: 0 };
    this.remoteProp = { k: spot.k, x: spot.x + 0.5, y: spot.y, z: spot.z + 0.5, r: spot.rot };
    this.showOtherProp();
    this.botTauntT = 25;
    // Malvi: una nubecita que aparece cuando la encuentras
    if (!this.botMesh) {
      const m = new MB();
      m.sphere(0.36, '#ffffff', 0, 0.5, 0, { seg: 14 });
      m.sphere(0.26, '#ffffff', -0.32, 0.42, 0);
      m.sphere(0.26, '#ffffff', 0.32, 0.42, 0);
      m.sphere(0.05, '#3d2a3a', -0.12, 0.55, 0.33);
      m.sphere(0.05, '#3d2a3a', 0.12, 0.55, 0.33);
      m.sphere(0.05, '#ff9ec4', -0.22, 0.45, 0.3, { sy: 0.6 });
      m.sphere(0.05, '#ff9ec4', 0.22, 0.45, 0.3, { sy: 0.6 });
      this.botMesh = new THREE.Mesh(m.geometry(), toonVC());
      this.root.add(this.botMesh);
    }
    this.botMesh.visible = false;
    this.botMesh.position.set(this.remoteProp.x, this.remoteProp.y + 1, this.remoteProp.z);
  }

  showOtherProp() {
    const p = this.remoteProp;
    if (!p) {
      this.otherProp.visible = false;
      this.island.ctrl.extraSolids = null;
      return;
    }
    this.otherProp.geometry = furnitureGeometry(PROPS[p.k].key);
    this.otherProp.position.set(p.x, p.y, p.z);
    this.otherProp.rotation.y = (p.r * Math.PI) / 2;
    this.otherProp.visible = true;
    // los muebles sólidos también estorban de mentiritas (para no delatarse)
    const solid = BLOCK_BY_KEY[PROPS[p.k].key]?.solid;
    const cx = Math.floor(p.x), cy = Math.floor(p.y + 0.05), cz = Math.floor(p.z);
    this.island.ctrl.extraSolids = solid ? (x, y, z) => x === cx && y === cy && z === cz : null;
  }

  // ---------- quien busca ----------
  hiderPos() {
    if (this.remoteProp) return this.tmpV.set(this.remoteProp.x, this.remoteProp.y, this.remoteProp.z);
    if (!this.together) return null;
    const r = this.island.remotes.get(this.partnerId);
    return r && r.hasState ? r.pos : null;
  }

  tryCatch() {
    if (!this.iSeek || this.phase !== 'seek' || this.droneT > 0) return;
    const isl = this.island, c = isl.ctrl;
    isl.avatar.act();
    const cam = this.game.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    const eye = new THREE.Vector3(c.pos.x, c.pos.y + 1.1, c.pos.z);
    const hp = this.hiderPos();
    if (hp) {
      const to = new THREE.Vector3(hp.x, hp.y + 0.5, hp.z).sub(eye);
      const d = to.length();
      const ang = fwd.angleTo(to);
      if (d < 3.4 && (ang < 0.45 || d < 1.4)) {
        this.sfx('pop');
        if (this.host) this.endRound(true, this.timer);
        else this.send({ t: 'found', left: this.timer });
        if (!this.host) this.phase = 'between';
        return;
      }
    }
    // ¿le atinó a un mueble de verdad?
    const hit = isl.mainVoxel.raycast(cam.position, fwd, isl.rig.curDist + 3.4);
    if (hit && isModel(hit.id)) {
      const dx = hit.x + 0.5 - c.pos.x, dz = hit.z + 0.5 - c.pos.z;
      if (dx * dx + dz * dz < 3.6 * 3.6) {
        this.msg(`😅 Solo era ${BLOCKS[hit.id].name.toLowerCase()} de verdad · −5 s`, 2000, true);
        this.sfx('error');
        isl.particles.burst(hit.x + 0.5, hit.y + 0.8, hit.z + 0.5, '#ffffff', 6);
        if (this.host) this.penalty();
        else this.send({ t: 'pen' });
        return;
      }
    }
    this.sfx('ui', { pitch: 0.8 });
  }

  penalty() {
    this.timer = Math.max(1, this.timer - 5);
    this.send({ t: 'tm', left: this.timer });
  }

  launchDrone() {
    if (!this.iSeek || this.phase !== 'seek' || this.droneT > 0 || this.droneCd > 0) return;
    const c = this.island.ctrl;
    this.droneT = DRONE_T;
    this.droneCd = DRONE_CD;
    this.dronePos.set(c.pos.x, c.pos.y + 1.5, c.pos.z);
    this.drone.visible = true;
    this.sfx('portal', { vol: 0.5 });
    this.msg('🛸 Mueve el dron con el joystick · escucha el radar', 2600, true);
    this.setRoleUI();
  }

  placeCam() {
    if (!this.iSeek || this.phase !== 'seek' || this.cams.length >= MAX_CAMS || this.droneT > 0) return;
    const c = this.island.ctrl;
    const mesh = new THREE.Mesh(this.camGeo, this.camMat);
    mesh.position.set(c.pos.x, c.pos.y, c.pos.z);
    mesh.rotation.y = c.yaw;
    this.root.add(mesh);
    this.cams.push({ mesh, x: c.pos.x, y: c.pos.y, z: c.pos.z, n: this.cams.length + 1, cool: 0 });
    this.sfx('camera');
    this.msg(`📷 Cámara ${this.cams.length} lista: avisa si algo se mueve cerca`, 2000, true);
    this.setRoleUI();
  }

  cameraUpdate(dt) {
    if (this.droneT <= 0) return false;
    const cam = this.game.camera;
    const dp = this.dronePos;
    const yaw = this.island.rig.yaw;
    cam.position.set(dp.x + Math.sin(yaw) * 8, dp.y + 13, dp.z + Math.cos(yaw) * 8);
    cam.lookAt(dp.x, dp.y, dp.z);
    return true;
  }

  // ---------- ciclo ----------
  tick(dt) {
    if (this.ended) return;
    const isl = this.island, c = isl.ctrl, inp = this.game.input;
    const playing = this.phase === 'hide' || this.phase === 'seek';
    // en solo, el reloj se detiene mientras hay una ventana abierta
    if (playing && !(this.game.ui.modalOpen && !this.together)) {
      this.timer -= dt;
      if (this.host && this.timer <= 0) {
        if (this.phase === 'hide') this.startSeek();
        else this.endRound(false, 0);
      }
    }
    const t = Math.max(0, Math.ceil(this.timer));
    this.timerEl.textContent = playing ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '—';
    this.phaseEl.textContent = this.phase === 'hide' ? 'escondiéndose' : this.phase === 'seek' ? 'buscando' : '';
    if (this.iSeek && this.phase === 'hide') this.blindN.textContent = String(t);

    // resincroniza el reloj de vez en cuando
    if (this.host && this.together && playing) {
      this.syncT -= dt;
      if (this.syncT <= 0) {
        this.syncT = 4;
        this.send({ t: 'tm', left: this.timer });
      }
    }

    // el disfraz propio se queda clavado en su lugar
    if (this.iHide && this.disguised) {
      this.myProp.position.set(c.pos.x, c.pos.y, c.pos.z);
    }

    // del otro lado: mientras esté disfrazad@, se ve el mueble y no el avatar
    if (this.together) {
      const r = isl.remotes.get(this.partnerId);
      if (r) {
        const hideIt = !this.iHide && ((this.phase === 'hide') || (this.phase === 'seek' && !!this.remoteProp));
        r.modeHide = hideIt;
      }
    }

    if (this.iSeek && this.phase === 'seek') this.seekerTick(dt);
    if (!this.together && this.phase === 'seek') {
      this.botTauntT -= dt;
      if (this.botTauntT <= 0 && this.remoteProp) {
        this.botTauntT = 24;
        this.squeakAt(this.remoteProp);
      }
    }
    this.droneCd = Math.max(0, this.droneCd - dt);
    if (this.droneCd <= 0 && this.droneBtn.classList.contains('locked') && this.droneT <= 0) this.setRoleUI();
    if (this.botMesh && this.botMesh.visible) this.botMesh.position.y += Math.sin(this.t * 3) * 0.004;
  }

  seekerTick(dt) {
    const isl = this.island, c = isl.ctrl, inp = this.game.input;
    const hp = this.hiderPos();
    // calor
    this.heatT -= dt;
    if (this.heatT <= 0 && hp) {
      this.heatT = 4;
      const d = Math.hypot(hp.x - c.pos.x, hp.z - c.pos.z);
      const H = heat(d);
      this.heatEl.textContent = H.t;
      this.heatEl.style.background = H.c;
    }
    // dron
    if (this.droneT > 0) {
      this.droneT -= dt;
      const mv = inp.move;
      const yaw = isl.rig.yaw;
      const sp = 8 * dt;
      // igual que caminar: adelante es hacia donde mira la cámara
      this.dronePos.x += (-Math.sin(yaw) * mv.y + Math.cos(yaw) * mv.x) * sp;
      this.dronePos.z += (-Math.cos(yaw) * mv.y - Math.sin(yaw) * mv.x) * sp;
      this.dronePos.x = clamp(this.dronePos.x, 2, WORLD_X - 2);
      this.dronePos.z = clamp(this.dronePos.z, 2, WORLD_Z - 2);
      this.dronePos.y = damp(this.dronePos.y, c.pos.y + 7, 3, dt);
      this.drone.position.copy(this.dronePos);
      this.drone.rotation.y += dt * 2;
      if (hp) {
        const d = Math.hypot(hp.x - this.dronePos.x, hp.z - this.dronePos.z);
        this.beepT -= dt;
        if (d < 16 && this.beepT <= 0) {
          this.beepT = 0.12 + (d / 16) * 1.1;
          this.sfx('beep', { pitch: 1 + (1 - d / 16) * 0.5 });
        }
        this.heatEl.textContent = d < 16 ? `🛸 Radar: ${'📶'.repeat(d < 5 ? 3 : d < 10 ? 2 : 1)}` : '🛸 Radar: …';
      }
      if (this.droneT <= 0) {
        this.drone.visible = false;
        this.heatT = 0;
        this.setRoleUI();
      }
    }
    // cámaras: avisan si quien se esconde se mueve cerca
    this.camAlertT -= dt;
    if (this.together && this.cams.length) {
      const r = isl.remotes.get(this.partnerId);
      const moving = r && r.hasState && !this.remoteProp && r.speed > 0.6;
      for (const cm of this.cams) {
        cm.cool -= dt;
        if (!moving || cm.cool > 0) continue;
        if (Math.hypot(r.pos.x - cm.x, r.pos.z - cm.z) < CAM_R) {
          cm.cool = 5;
          this.sfx('alert', { vol: 0.6 });
          const dir = Math.atan2(cm.x - c.pos.x, cm.z - c.pos.z);
          this.msg(`📷 ¡La cámara ${cm.n} vio algo moverse!`, 2400, true);
          isl.particles.sparkle(cm.x, cm.y + 1.4, cm.z, 10, '#ff8fb1', 0.4);
          this.lastAlertDir = dir;
        }
      }
    }
  }

  squeakAt(p) {
    const c = this.island.ctrl;
    const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
    this.sfx('squeak', { vol: clamp(1.2 - d / 30, 0.15, 1) });
    this.island.particles.sparkle(p.x, p.y + 1, p.z, 10, '#fff1b0', 0.6);
    this.msg(d < 12 ? '📣 ¡Piii! Se oyó muy cerquita…' : '📣 ¡Piii! Se oyó por allá…', 1800, true);
  }

  // ---------- fin ----------
  showEnd(f) {
    this.phase = 'end';
    this.setRoleUI();
    const me = f.sc[this.meIdx], other = f.sc[1 - this.meIdx];
    let title, sub, stars;
    if (this.together) {
      const win = me > other, tie = me === other;
      title = tie ? '🤝 ¡Empate!' : win ? '🏆 ¡Ganaste las escondidas!' : `🏆 ¡Ganó ${this.partnerName}!`;
      sub = 'Qué bien se esconden los dos 👀';
      stars = 20 + f.fc * 6 + (win ? 8 : 4);
    } else {
      const found = f.fc > 0;
      const left = this.lastRound?.left || 0;
      title = found ? '🎉 ¡Encontraste a Malvi!' : '☁️ Malvi se escondió muy bien';
      sub = found ? `Te sobraron ${left} segundos` : 'La próxima la encuentras';
      stars = found ? 14 + Math.round(left / 6) : 6;
    }
    const lines = this.together
      ? [
          [`🙋 ${this.myName}`, `${me} pts`],
          [`💞 ${this.partnerName}`, `${other} pts`],
          ['🔎 Encontrados', `${f.fc}/${this.rounds}`],
        ]
      : [['🔎 Encontrada', f.fc ? '¡Sí!' : '—']];
    this.later(600, () => this.results({ title, sub, lines, stars, why: 'escondidas' }));
  }

  onMsg(d) {
    if (d.t === 'ph' && !this.host) this.applyPhase(d);
    else if (d.t === 'rend' && !this.host) this.applyRoundEnd(d);
    else if (d.t === 'fin' && !this.host) this.showEnd(d);
    else if (d.t === 'tm' && !this.host) this.timer = d.left;
    else if (d.t === 'ready' && this.host) this.startSeek();
    else if (d.t === 'found' && this.host) this.endRound(true, Number(d.left) || 0);
    else if (d.t === 'pen' && this.host) this.penalty();
    else if (d.t === 'taunt') {
      if (this.host) this.taunts++;
      if (this.iSeek && this.remoteProp) this.squeakAt(this.remoteProp);
    } else if (d.t === 'dis') {
      if (this.iHide) return;
      // ojo: 'k' está reservado en los mensajes de minijuego, por eso 'pk'
      if (d.on && Number.isInteger(d.pk) && PROPS[d.pk] && [d.x, d.y, d.z].every(Number.isFinite)) {
        this.remoteProp = { k: d.pk, x: d.x, y: d.y, z: d.z, r: (d.r | 0) & 3 };
      } else this.remoteProp = null;
      this.showOtherProp();
    }
  }

  cleanup() {
    const isl = this.island;
    clearTimeout(this.msgTimer);
    clearTimeout(this.subTimer);
    isl.ctrl.extraSolids = null;
    isl.pet.root.visible = this.petWasVisible;
    for (const r of isl.remotes.values()) {
      r.modeHide = false;
      r.petHide = false;
    }
    // las geometrías de los muebles son compartidas: no se liberan aquí
    this.myProp.geometry = new THREE.BufferGeometry();
    this.otherProp.geometry = new THREE.BufferGeometry();
    this.camGeo.dispose();
    this.camMat.dispose();
  }
}

registerMode(HideMode);
