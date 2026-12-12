// Pádel con paredes de vidrio. La pelota rebota en el piso, el vidrio y la
// malla; marcador real (15‑30‑40 con punto de oro, juegos y set).
// Modos: 1 vs 1 (contra bot o entre ustedes) y 2 vs 2 (con bot de compañero
// o los dos juntos contra dos bots). El anfitrión decide los puntos; cada
// teléfono mueve a su jugador y la pelota se simula en ambos para verse fluida.
import * as THREE from 'three';
import { BaseMode, gradientBackground, softLights } from './base.js';
import { registerMode } from './registry.js';
import { MB, makeToonVC } from '../world/models.js';
import { Avatar } from '../player/avatar.js';
import { buildPet } from '../player/pet.js';
import { h, clamp, lerp, damp, dampAngle } from '../core/util.js';

const W = 5, L = 10, NET_H = 0.9, SERVICE = 6.95, BR = 0.1, G = 9.8;
const BACK_H = 4, BACK_GLASS = 3, SIDE_H = 3.4, SIDE_GLASS_Z = 6;
const LABELS = ['0', '15', '30', '40'];
const SIDE = (team) => (team === 0 ? 1 : -1); // lado en z de cada equipo
const RIGHT = (team) => (team === 0 ? 1 : -1); // su derecha en x

const DIFF = {
  facil: { name: 'Fácil', speed: 3.7, react: 0.38, err: 0.2, noise: 1.3, pw: [0.35, 0.65], smash: 0, lob: 0.12, reach: 1.15, bonus: 0 },
  normal: { name: 'Normal', speed: 4.6, react: 0.24, err: 0.09, noise: 0.85, pw: [0.5, 0.85], smash: 0.35, lob: 0.2, reach: 1.3, bonus: 10 },
  dificil: { name: 'Difícil', speed: 5.5, react: 0.13, err: 0.035, noise: 0.45, pw: [0.62, 1], smash: 0.7, lob: 0.25, reach: 1.42, bonus: 25 },
};
const BOT_LOOKS = [
  { name: 'Malvi', look: { skin: '#ffe2cc', hair: '#b9a2f0', hairStyle: 'rizos', shirt: '#cdb8f5', pants: '#8b9ad6', hat: 'gorro', glasses: '', bag: '', shoes: '#ffffff' } },
  { name: 'Gomi', look: { skin: '#ffd9bf', hair: '#ffb3c7', hairStyle: 'coletas', shirt: '#a8ecd0', pants: '#5a4668', hat: '', glasses: 'sol', bag: '', shoes: '#ffe27a' } },
  { name: 'Nubo', look: { skin: '#f2c4a0', hair: '#9fd0ff', hairStyle: 'corto', shirt: '#ffe27a', pants: '#8b9ad6', hat: 'gorra', glasses: '', bag: '', shoes: '#ffffff' } },
];
const WHY = {
  doble: 'Doble bote',
  vidrio: '¡Pegó en el vidrio sin botar!',
  red: '¡A la red!',
  fuera: 'Fuera',
  afuera: '¡Se salió de la cancha!',
  vuelta: '¡Regresó solita!',
};

// ---------- física de la pelota ----------
function stepBall(b, dt, ev) {
  if (b.rest) return;
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  const n = Math.max(1, Math.ceil((sp * dt) / 0.1));
  const st = dt / n;
  for (let i = 0; i < n; i++) {
    const pz = b.z, py = b.y;
    if (!b.roll) b.vy -= G * st;
    b.x += b.vx * st;
    b.y += b.vy * st;
    b.z += b.vz * st;
    if (b.out) continue;
    // red
    if ((pz > 0) !== (b.z > 0) && Math.abs(b.x) < W) {
      const f = pz / (pz - b.z || 1e-6);
      const yAt = py + (b.y - py) * f;
      if (yAt < NET_H + BR * 0.3) {
        b.z = pz > 0 ? 0.12 : -0.12;
        b.vz = -b.vz * 0.12;
        b.vx *= 0.4;
        b.vy = Math.min(b.vy, 0) * 0.3;
        ev?.('net', pz > 0 ? 0 : 1);
      } else ev?.('cross', b.z > 0 ? 0 : 1);
    }
    // piso
    if (b.roll) {
      b.y = BR;
      b.vx *= 1 - 1.6 * st;
      b.vz *= 1 - 1.6 * st;
      if (Math.hypot(b.vx, b.vz) < 0.3) {
        b.rest = true;
        ev?.('rest', b.z > 0 ? 0 : 1);
        return;
      }
    } else if (b.y < BR && b.vy < 0) {
      b.y = BR;
      const imp = -b.vy;
      b.vx *= 0.86;
      b.vz *= 0.86;
      if (imp > 1.0) b.vy = imp * 0.66;
      else {
        b.vy = 0;
        b.roll = true;
      }
      ev?.('ground', b.z > 0 ? 0 : 1, imp);
    }
    // paredes de fondo
    if (Math.abs(b.z) > L - BR) {
      if (b.y < BACK_H) {
        const s = Math.sign(b.z);
        b.z = s * (L - BR);
        const glass = b.y < BACK_GLASS;
        b.vz = -b.vz * (glass ? 0.74 : 0.35);
        b.vx *= 0.9;
        b.vy *= 0.92;
        ev?.('wall', s > 0 ? 0 : 1, glass);
      } else {
        b.out = true;
        ev?.('out', b.z > 0 ? 0 : 1);
      }
    }
    // paredes laterales
    if (Math.abs(b.x) > W - BR) {
      if (b.y < SIDE_H) {
        const s = Math.sign(b.x);
        b.x = s * (W - BR);
        const glass = Math.abs(b.z) > SIDE_GLASS_Z;
        b.vx = -b.vx * (glass ? 0.74 : 0.35);
        b.vz *= 0.9;
        b.vy *= 0.92;
        ev?.('wall', b.z > 0 ? 0 : 1, glass);
      } else {
        b.out = true;
        ev?.('out', b.z > 0 ? 0 : 1);
      }
    }
  }
}

// Velocidad para que la pelota caiga en (tx, tz) en T segundos, librando la red.
function shotVelocity(from, tx, tz, T, ty = BR) {
  for (let k = 0; k < 14; k++) {
    const vx = (tx - from.x) / T, vz = (tz - from.z) / T;
    const vy = (ty - from.y) / T + 0.5 * G * T;
    const tc = vz !== 0 ? -from.z / vz : -1;
    if (tc > 0 && tc < T) {
      const yNet = from.y + vy * tc - 0.5 * G * tc * tc;
      if (yNet < NET_H + 0.28) {
        T += 0.08;
        continue;
      }
    }
    return { vx, vy, vz, T };
  }
  const vx = (tx - from.x) / T, vz = (tz - from.z) / T;
  return { vx, vy: (ty - from.y) / T + 0.5 * G * T, vz, T };
}

class PadelMode extends BaseMode {
  static info = {
    key: 'padel',
    name: 'Pádel',
    icon: '🎾',
    desc: 'Cancha con paredes de vidrio: ¡la pelota rebota y sigue en juego! Joystick para moverte y desliza para pegarle.',
    options: [
      { key: 'solo1', label: '🎾 1 vs 1 contra un bot', sub: 'Elige la dificultad' },
      { key: 'solo2', label: '🤖 2 vs 2 con bot compañero', sub: 'Tú y un bot contra dos bots' },
      { key: 'duelo', label: '⚔️ Duelo: 1 vs 1 entre ustedes', sub: '¿Quién gana hoy?', together: true, onlyTogether: true },
      { key: 'pareja', label: '💞 Juntos 2 vs 2 contra bots', sub: 'Elijan la dificultad', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.records.padelRally ? `🏆 Peloteo más largo: ${d.records.padelRally} golpes` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    game.input.setJoyVisible(true);
    this.mode = this.opt || 'solo1';
    this.diff = DIFF.normal;
    this.len = 'corto';
    this.phase = 'setup';
    this.ball = { x: 0, y: 1, z: 2, vx: 0, vy: 0, vz: 0, out: false, rest: true, roll: false };
    this.r = { live: false, lastTeam: 0, crossed: false, bounces: 0, serve: false, glass: false, hits: 0, netHit: false };
    this.sc = { p: [0, 0], g: [0, 0], tb: false, srvTeam: 0, srvIdx: [0, 0], tbCount: 0, done: false };
    this.stats = { humanPts: 0, wallPts: 0, bestRally: 0 };
    this.pending = null;
    this.sendT = 0;
    this.meT = 0;
    this.predT = 0;
    this.pred = [];
    this.serveWait = 0;

    this.setupPlayers();
    this.buildCourt();
    this.buildUI();
    game.audio.music('padel');
    this.later(300, () => this.setupPanel());
  }

  // ---------- jugadores ----------
  setupPlayers() {
    const g = this.game;
    const partner = this.session.partner();
    const me = { name: g.profile.name, look: g.profile.look };
    const mate = { name: partner?.name || 'Pareja', look: partner?.look || {} };
    const bot = (i) => ({ name: BOT_LOOKS[i].name, look: BOT_LOOKS[i].look, bot: true });
    // [equipo, zona (1 = su derecha)]
    let defs;
    if (this.mode === 'solo1') defs = [[0, 0, me, 'host'], [1, 0, bot(0)]];
    else if (this.mode === 'solo2') defs = [[0, 1, me, 'host'], [0, -1, bot(2)], [1, 1, bot(0)], [1, -1, bot(1)]];
    else if (this.mode === 'duelo') defs = [[0, 0, me, 'host'], [1, 0, mate, 'guest']];
    else defs = [[0, 1, me, 'host'], [0, -1, mate, 'guest'], [1, 1, bot(0)], [1, -1, bot(1)]];
    if (!this.host) {
      // en el teléfono invitado, "me" es el invitado
      for (const d of defs) {
        if (d[3] === 'host') d[2] = mate;
        else if (d[3] === 'guest') d[2] = me;
      }
    }
    this.P = defs.map(([team, zone, who, role], i) => {
      const av = new Avatar(who.look, who.name);
      av.racket.visible = true;
      this.scene.add(av.root);
      const p = { i, team, zone, name: who.name, bot: !!who.bot, role: role || 'bot', av, x: 0, z: SIDE(team) * 7, yaw: team === 0 ? Math.PI : 0, tx: 0, tz: SIDE(team) * 7, speed: 0, swingT: 0 };
      p.mine = (this.host && role === 'host') || (!this.host && role === 'guest');
      return p;
    });
    this.me = this.P.find((p) => p.mine);
    this.myTeam = this.me.team;
    this.teamSize = this.P.filter((p) => p.team === 0).length;
    this.resetPositions(true);
  }

  teamName(t) {
    const ps = this.P.filter((p) => p.team === t);
    if (ps.some((p) => p.mine)) return ps.length > 1 ? (ps.every((p) => !p.bot) ? 'Ustedes' : 'Tu equipo') : 'Tú';
    if (ps.length > 1) return ps.every((p) => p.bot) ? 'Bots' : ps.map((p) => p.name).join(' y ');
    return ps[0].name;
  }

  // ---------- escena ----------
  buildCourt() {
    const s = this.scene;
    s.background = gradientBackground('#9fd0ff', '#ffeef5');
    softLights(s, { sun: [6, 14, 4], intensity: 1.35 });
    this.camera.fov = 48;
    this.camera.near = 0.1;
    this.camera.far = 140;

    // piso de la cancha (textura con líneas)
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#86bdf0';
    g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,80,160,0.05)';
      g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
    }
    g.fillStyle = '#ffffff';
    const zpx = (z) => ((z + L) / (2 * L)) * 512;
    g.fillRect(0, zpx(-SERVICE) - 2, 256, 4);
    g.fillRect(0, zpx(SERVICE) - 2, 256, 4);
    g.fillRect(126, zpx(-SERVICE), 4, zpx(SERVICE) - zpx(-SERVICE));
    g.fillRect(0, 0, 256, 4);
    g.fillRect(0, 508, 256, 4);
    this.floorTex = new THREE.CanvasTexture(c);
    this.floorTex.colorSpace = THREE.SRGBColorSpace;
    this.floorTex.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 2 * L), new THREE.MeshLambertMaterial({ map: this.floorTex }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const out = new MB();
    out.box(26, 0.1, 40, '#c9ecc0', 0, -0.06, 0);
    for (let i = 0; i < 60; i++) {
      const a = i * 2.39, r = 9 + (i % 7) * 1.3;
      out.sphere(0.12, ['#ffb3c7', '#fff1a8', '#cdb8f5', '#ffffff', '#9fd0ff'][i % 5], Math.cos(a) * r * 0.85, 0.05, Math.sin(a) * r * 1.2, { seg: 6, segY: 5 });
    }
    // banca con mascota afuera de la cancha
    out.box(0.5, 0.08, 2.4, '#e8c39a', 6.4, 0.5, 2, { r: 0.03 });
    for (const z of [1.0, 3.0]) out.box(0.4, 0.5, 0.08, '#c99d74', 6.4, 0.25, z);
    s.add(out.mesh());
    const P = this.game.profile.pet;
    if (P?.on !== false) {
      this.petMesh = buildPet(P.kind, P.color, P.accent);
      this.petMesh.position.set(6.4, 0.54, 2.2);
      this.petMesh.rotation.y = -Math.PI / 2;
      s.add(this.petMesh);
    }

    // vidrio y malla
    this.glassMat = new THREE.MeshBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide });
    const mc = document.createElement('canvas');
    mc.width = mc.height = 64;
    const mg = mc.getContext('2d');
    mg.strokeStyle = 'rgba(110,105,140,0.55)';
    mg.lineWidth = 2;
    mg.beginPath();
    mg.moveTo(0, 0);
    mg.lineTo(64, 64);
    mg.moveTo(64, 0);
    mg.lineTo(0, 64);
    mg.stroke();
    this.meshTex = new THREE.CanvasTexture(mc);
    this.meshTex.wrapS = this.meshTex.wrapT = THREE.RepeatWrapping;
    this.fenceMat = new THREE.MeshBasicMaterial({ map: this.meshTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const panel = (w, hgt, x, y, z, ry, mat, rep = false) => {
      const geo = new THREE.PlaneGeometry(w, hgt);
      if (rep) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2.2, uv.getY(i) * hgt * 2.2);
      }
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.renderOrder = 5;
      s.add(m);
    };
    for (const sz of [-1, 1]) {
      panel(2 * W, BACK_GLASS, 0, BACK_GLASS / 2, sz * L, 0, this.glassMat);
      panel(2 * W, BACK_H - BACK_GLASS, 0, (BACK_H + BACK_GLASS) / 2, sz * L, 0, this.fenceMat, true);
      for (const sx of [-1, 1]) {
        panel(L - SIDE_GLASS_Z, BACK_GLASS, sx * W, BACK_GLASS / 2, sz * (L + SIDE_GLASS_Z) / 2, Math.PI / 2, this.glassMat);
        panel(L - SIDE_GLASS_Z, SIDE_H - BACK_GLASS, sx * W, (SIDE_H + BACK_GLASS) / 2, sz * (L + SIDE_GLASS_Z) / 2, Math.PI / 2, this.fenceMat, true);
      }
    }
    for (const sx of [-1, 1]) panel(2 * SIDE_GLASS_Z, SIDE_H, sx * W, SIDE_H / 2, 0, Math.PI / 2, this.fenceMat, true);
    // postes y marcos
    const fr = new MB();
    const post = '#6e6a8f';
    for (const sx of [-1, 1]) for (const z of [-L, -SIDE_GLASS_Z, -3, 0, 3, SIDE_GLASS_Z, L]) fr.box(0.08, Math.abs(z) > SIDE_GLASS_Z - 0.1 ? BACK_H : SIDE_H, 0.08, post, sx * W, (Math.abs(z) > SIDE_GLASS_Z - 0.1 ? BACK_H : SIDE_H) / 2, z);
    for (const sz of [-1, 1]) {
      for (const x of [-2.5, 0, 2.5]) fr.box(0.08, BACK_H, 0.08, post, x, BACK_H / 2, sz * L);
      fr.box(2 * W, 0.06, 0.06, post, 0, BACK_H, sz * L);
      fr.box(2 * W, 0.05, 0.05, post, 0, BACK_GLASS, sz * L);
    }
    for (const sx of [-1, 1]) fr.box(0.06, 0.06, 2 * L, post, sx * W, SIDE_H, 0);
    // red
    fr.box(0.12, NET_H + 0.1, 0.12, post, -W - 0.06, (NET_H + 0.1) / 2, 0);
    fr.box(0.12, NET_H + 0.1, 0.12, post, W + 0.06, (NET_H + 0.1) / 2, 0);
    fr.box(2 * W, 0.07, 0.05, '#ffffff', 0, NET_H, 0);
    s.add(fr.mesh());
    const nc = document.createElement('canvas');
    nc.width = nc.height = 32;
    const ng = nc.getContext('2d');
    ng.strokeStyle = 'rgba(60,55,80,0.75)';
    ng.lineWidth = 2;
    ng.strokeRect(0, 0, 32, 32);
    this.netTex = new THREE.CanvasTexture(nc);
    this.netTex.wrapS = this.netTex.wrapT = THREE.RepeatWrapping;
    this.netTex.repeat.set(40, 4);
    this.netMat = new THREE.MeshBasicMaterial({ map: this.netTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const net = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, NET_H - 0.05), this.netMat);
    net.position.set(0, (NET_H - 0.05) / 2, 0);
    s.add(net);

    // pelota, sombra, estela y marca de bote
    const bm = new MB();
    bm.sphere(BR * 1.35, '#e9ff6b', 0, 0, 0, { seg: 14, segY: 10 });
    this.ballMesh = bm.mesh();
    s.add(this.ballMesh);
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x3a3450, transparent: true, opacity: 0.32, depthWrite: false });
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), this.shadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.012;
    s.add(this.ballShadow);
    this.trailMat = new THREE.MeshBasicMaterial({ color: 0xf6ffb0, transparent: true, opacity: 0.4, depthWrite: false });
    this.trailGeo = new THREE.SphereGeometry(BR, 8, 6);
    this.trail = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.trailGeo, this.trailMat);
      m.scale.setScalar(1 - i * 0.13);
      s.add(m);
      this.trail.push(m);
    }
    this.trailPos = [];
    this.markMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 24), this.markMat);
    this.mark.rotation.x = -Math.PI / 2;
    this.mark.position.y = 0.015;
    s.add(this.mark);
    this.plShadowMat = new THREE.MeshBasicMaterial({ color: 0x3a3450, transparent: true, opacity: 0.22, depthWrite: false });
    this.plShadowGeo = new THREE.CircleGeometry(0.42, 18);
    for (const p of this.P) {
      p.shadow = new THREE.Mesh(this.plShadowGeo, this.plShadowMat);
      p.shadow.rotation.x = -Math.PI / 2;
      p.shadow.position.y = 0.011;
      s.add(p.shadow);
    }
  }

  buildUI() {
    const L0 = this.layer;
    this.scoreEl = h('div', { class: 'mg-score' },
      h('div', { class: 'box' }, h('b', {}, (this.ptsA = h('span', {}, '0'))), (this.nameA = h('span', {}, this.teamName(this.myTeam)))),
      h('div', { class: 'box' }, h('b', {}, (this.gamesV = h('span', {}, '0 - 0'))), 'juegos'),
      h('div', { class: 'box' }, h('b', {}, (this.ptsB = h('span', {}, '0'))), (this.nameB = h('span', {}, this.teamName(1 - this.myTeam))))
    );
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.hintEl = h('div', { class: 'pad-hint' }, '🕹️ Muévete con el joystick · 👆 Desliza hacia arriba para pegarle');
    const pad = h('div', { class: 'mg-pad' });
    this.lobBtn = this.button('jump', '🎈', 'Globo', () => this.prepare('globo'), pad);
    this.smashBtn = this.button('act', '💥', 'Remate', () => this.prepare('remate'), pad);
    L0.append(this.scoreEl, this.msgEl, this.hintEl, pad);
  }

  msg(text, ms = 1500) {
    this.msgEl.textContent = text;
    this.msgEl.style.opacity = 1;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => this.msgEl && (this.msgEl.style.opacity = 0), ms);
  }

  // ---------- preparación (dificultad y largo del set) ----------
  setupPanel() {
    const g = this.game;
    const bots = this.P.some((p) => p.bot);
    if (!this.host) {
      this.msg(`Esperando a que ${this.partnerName} elija… 🎾`, 60000);
      return;
    }
    let diff = g.profile.seen?.padelDiff || 'normal';
    let len = 'corto';
    const m = g.ui.modal({
      title: '🎾 Antes de empezar',
      narrow: true,
      closable: false,
      render: (body) => {
        if (bots) {
          body.appendChild(h('h3', { class: 'section-title' }, 'Dificultad de los bots'));
          const row = h('div', { class: 'menu-row' });
          for (const [k, d] of Object.entries(DIFF)) row.appendChild(h('button', { class: `btn small ${k === diff ? 'pink' : ''}`, onclick: () => { diff = k; m.refresh(); } }, d.name));
          body.appendChild(row);
        }
        body.appendChild(h('h3', { class: 'section-title' }, 'Set'));
        const r2 = h('div', { class: 'menu-row' });
        for (const [k, n] of [['corto', 'Corto (a 3 juegos)'], ['largo', 'Completo (a 6 juegos)']]) r2.appendChild(h('button', { class: `btn small ${k === len ? 'sky' : ''}`, onclick: () => { len = k; m.refresh(); } }, n));
        body.appendChild(r2);
        body.appendChild(h('p', { class: 'muted center', style: { fontSize: '13px', margin: '8px 0' } }, '40‑40 se define con punto de oro ✨'));
        body.appendChild(h('div', { class: 'menu-row' }, h('button', { class: 'btn mint', onclick: () => {
          m.close();
          g.profile.seen = g.profile.seen || {};
          g.profile.seen.padelDiff = diff;
          this.configure({ diff, len });
          this.send({ t: 'cfg', diff, len });
        } }, '¡A jugar! 🎾')));
      },
    });
  }

  configure({ diff, len }) {
    this.diff = DIFF[diff] || DIFF.normal;
    this.diffKey = diff;
    this.len = len === 'largo' ? 'largo' : 'corto';
    this.msgEl.style.opacity = 0;
    this.phase = 'count';
    this.countdown(() => {
      if (this.host) this.startServe();
      else if (this.phase === 'count') this.phase = 'wait';
    });
  }

  // ---------- saque ----------
  server() {
    const team = this.sc.srvTeam;
    const ps = this.P.filter((p) => p.team === team);
    return ps[this.sc.srvIdx[team] % ps.length];
  }

  resetPositions(instant = false) {
    const srv = this.server();
    const even = (this.sc.p[0] + this.sc.p[1] + (this.sc.tb ? 0 : 0)) % 2 === 0;
    const sx = RIGHT(srv.team) * 2.4 * (even ? 1 : -1);
    for (const p of this.P) {
      let x, z;
      if (p === srv) {
        x = sx;
        z = SIDE(p.team) * 8.7;
      } else if (p.team === srv.team) {
        x = -sx;
        z = SIDE(p.team) * 4.2;
      } else {
        const receiverX = -sx;
        const isRecv = this.teamSize === 1 || Math.sign(receiverX) === Math.sign(p.zone * RIGHT(p.team));
        x = isRecv ? receiverX : sx;
        z = SIDE(p.team) * (isRecv ? 8.4 : 5.0);
      }
      p.tx = x;
      p.tz = z;
      if (instant) {
        p.x = x;
        p.z = z;
      }
    }
  }

  startServe() {
    if (this.sc.done) return;
    this.resetPositions();
    const srv = this.server();
    this.r = { live: false, lastTeam: srv.team, crossed: false, bounces: 0, serve: true, glass: false, hits: 0, netHit: false };
    this.phase = 'serve';
    this.serveWait = srv.bot ? 1.3 : 8;
    this.send({ t: 'serve', srv: srv.i, sc: this.sc });
    this.onServe(srv.i);
  }

  onServe(i) {
    const srv = this.P[i];
    this.phase = 'serve';
    this.resetPositions();
    this.ball.rest = true;
    this.ball.out = false;
    this.ball.roll = false;
    this.pending = null;
    this.serverIdx = i;
    this.updateScoreUI();
    if (srv.mine) this.msg('¡Tu saque! Desliza hacia arriba 👆', 2600);
  }

  doServe(i, aim = 0) {
    const srv = this.P[i];
    const rt = 1 - srv.team;
    const tx = clamp(-srv.x * 0.85 + aim * 1.2, -4.2, 4.2);
    const tz = SIDE(rt) * 4.6;
    const from = { x: srv.x + RIGHT(srv.team) * 0.25, y: 0.95, z: srv.z - SIDE(srv.team) * 0.35 };
    const v = shotVelocity(from, tx, tz, 1.05);
    this.applyHit(i, from, v, 'saque');
  }

  // ---------- golpes ----------
  canHit(team, b = this.ball) {
    const r = this.r;
    if (!r.live || b.out) return false;
    if ((b.z > 0 ? 0 : 1) !== team) return false;
    if (r.lastTeam === team) return false;
    if (r.bounces > 1) return false;
    if (r.serve && r.bounces === 0) return false;
    return true;
  }

  inReach(p, reach, b = this.ball) {
    const dx = b.x - p.x, dz = b.z - p.z;
    return dx * dx + dz * dz < reach * reach && b.y > 0.12 && b.y < (p.bot ? 2.6 : 3.0);
  }

  // Calcula el tiro según tipo, puntería (-1..1) y fuerza (0..1).
  shot(p, kind, aim, power, noise = 0) {
    const b = this.ball;
    const ot = 1 - p.team;
    const sz = SIDE(ot);
    const from = { x: b.x, y: Math.max(0.25, b.y), z: b.z };
    let tx = clamp(aim * 4.1, -4.3, 4.3), depth, speed, T;
    if (kind === 'remate' && b.y < 1.75) kind = 'fuerte';
    if (kind === 'globo') {
      depth = 8.6 + power * 0.6;
      T = 1.95 + Math.max(0, Math.abs(from.z) - 4) * 0.04;
    } else if (kind === 'remate') {
      depth = 6.2 + power * 2.2;
      T = 0.5;
    } else if (kind === 'dejada') {
      depth = 1.7 + power * 1.0;
      speed = 7;
    } else {
      const pw = kind === 'fuerte' ? 1 : power;
      depth = lerp(4.4, 8.9, pw);
      speed = lerp(9, 17.5, pw);
    }
    if (noise) {
      tx = clamp(tx + (Math.random() - 0.5) * 2 * noise, -4.6, 4.6);
      depth = clamp(depth + (Math.random() - 0.5) * 2 * noise, 1.2, 9.8);
    }
    const tz = sz * depth;
    if (!T) T = clamp(Math.hypot(tx - from.x, tz - from.z) / speed, 0.55, 1.7);
    return { from, v: shotVelocity(from, tx, tz, T), kind };
  }

  // Tiro fallado a propósito de los bots (a la red o directo al vidrio).
  badShot(p) {
    const b = this.ball;
    const from = { x: b.x, y: Math.max(0.25, b.y), z: b.z };
    const sz = SIDE(1 - p.team);
    if (Math.random() < 0.5) {
      const T = 0.6;
      return { from, v: { vx: (Math.random() - 0.5) * 3, vy: (0.45 - from.y) / T + 0.5 * G * T * 0.35, vz: (-from.z) / T * 1.1 }, kind: 'fallo' };
    }
    return { from, v: shotVelocity(from, (Math.random() - 0.5) * 6, sz * 10.6, 1.0, 3.3), kind: 'fallo' };
  }

  applyHit(i, from, v, kind) {
    const b = this.ball;
    const p = this.P[i];
    b.x = from.x;
    b.y = from.y;
    b.z = from.z;
    b.vx = v.vx;
    b.vy = v.vy;
    b.vz = v.vz;
    b.out = false;
    b.rest = false;
    b.roll = false;
    this.trailPos = [];
    const r = this.r;
    r.live = true;
    r.lastTeam = p.team;
    r.crossed = false;
    r.bounces = 0;
    r.netHit = false;
    r.serve = kind === 'saque';
    r.hits++;
    this.phase = 'play';
    p.av.swing(kind === 'globo' ? 'lob' : kind === 'remate' ? 'smash' : 'normal');
    this.sfx('hit', { pitch: kind === 'remate' ? 0.8 : 1 });
    if (kind === 'remate') this.particles.burst(b.x, b.y, b.z, '#fff6b8', 10, { speed: 3, life: 0.4, grav: 2 });
    this.predT = 0;
    if (this.host) this.send({ t: 'hit', i, p: [b.x, b.y, b.z], v: [b.vx, b.vy, b.vz], kd: kind, n: r.hits });
  }

  // El jugador local se prepara para pegar (dura un instante).
  prepare(kind, aim = null, power = 0.7) {
    if (this.phase === 'serve' && this.server() === this.me && this.serverIdx === this.me.i) {
      const a = aim ?? 0;
      if (this.host) this.doServe(this.me.i, a);
      else this.send({ t: 'serveReq', aim: a });
      this.me.av.swing('normal');
      this.hintEl.style.opacity = 0;
      return;
    }
    if (this.phase !== 'play') return;
    if (aim === null) {
      // sin deslizar: apunta lejos del rival más cercano
      const opp = this.P.filter((p) => p.team !== this.me.team);
      const ox = opp.reduce((s, p) => s + p.x, 0) / opp.length;
      aim = clamp(-ox / 3.5, -1, 1) * 0.8;
    }
    this.pending = { kind, aim, power, until: this.t + (kind === 'remate' || kind === 'globo' ? 0.6 : 0.42) };
    this.me.av.swing(kind === 'globo' ? 'lob' : kind === 'remate' ? 'smash' : 'normal');
    this.tryMyHit();
  }

  onSwipe(e) {
    if (e.x0 < innerWidth * 0.42 && e.y0 > innerHeight * 0.32) return; // zona del joystick
    const H = innerHeight;
    const up = -e.dy;
    let kind = 'golpe';
    if (up < -20 && Math.abs(e.dy) > Math.abs(e.dx) * 0.8) kind = 'dejada';
    const dist = Math.hypot(e.dx, e.dy);
    const power = clamp((dist / (H * 0.55)) * 0.6 + clamp(e.speed / 2.6, 0, 1) * 0.45, 0.15, 1);
    let aim = clamp(e.dx / (innerWidth * 0.22), -1, 1) * RIGHT(this.myTeam);
    this.prepare(kind, aim, power);
    this.hintEl.style.opacity = 0;
  }

  tryMyHit() {
    const pd = this.pending;
    if (!pd || this.t > pd.until) {
      this.pending = null;
      return;
    }
    const me = this.me;
    if (!this.canHit(me.team) || !this.inReach(me, 1.55)) return;
    this.pending = null;
    // calidad: qué tan cerca del punto dulce
    const d = Math.hypot(this.ball.x - me.x, this.ball.z - me.z);
    const noise = 0.15 + (d / 1.55) * 0.55;
    const s = this.shot(me, pd.kind, pd.aim, pd.power, noise);
    if (this.host) this.applyHit(me.i, s.from, s.v, s.kind);
    else {
      // el invitado lo ve de inmediato y avisa al anfitrión
      this.applyHit(me.i, s.from, s.v, s.kind);
      this.guestHitAt = this.t;
      this.send({ t: 'hitReq', i: me.i, p: [s.from.x, s.from.y, s.from.z], v: [s.v.vx, s.v.vy, s.v.vz], kd: s.kind });
    }
  }

  // ---------- reglas (solo el anfitrión) ----------
  ballEvent(type, side, extra) {
    const b = this.ball;
    // efectos para los dos
    if (type === 'ground') {
      this.sfx('bounce', { vol: clamp(extra / 6, 0.3, 1) });
      this.particles.burst(b.x, 0.05, b.z, '#ffffff', 4, { speed: 0.8, life: 0.35, grav: 4, up: 0.8 });
    } else if (type === 'wall') {
      this.sfx(extra ? 'glass' : 'net');
      if (extra) this.particles.sparkle(b.x, b.y, b.z, 6, '#e6f6ff', 0.3);
    } else if (type === 'net') this.sfx('net');
    const r = this.r;
    if (!r.live) return;
    const other = 1 - r.lastTeam;
    let verdict = null;
    switch (type) {
      case 'cross':
        if (r.crossed && side === r.lastTeam) verdict = [r.lastTeam, 'vuelta'];
        else r.crossed = true;
        break;
      case 'net':
        r.netHit = true;
        break;
      case 'ground':
        if (side === r.lastTeam) verdict = !r.crossed ? [other, r.netHit ? 'red' : 'fuera'] : [r.lastTeam, 'vuelta'];
        else {
          r.bounces++;
          // el saque debe caer en el cuadro de saque de enfrente
          if (r.serve && r.bounces === 1 && Math.abs(b.z) > SERVICE + 0.15) verdict = [other, 'fuera'];
          else if (r.bounces >= 2) verdict = [r.lastTeam, 'doble'];
        }
        break;
      case 'wall':
        if (side !== r.lastTeam) {
          if (r.crossed && r.bounces === 0) verdict = [side, 'vidrio'];
          else if (extra) r.glass = true;
        }
        break;
      case 'out':
        verdict = side !== r.lastTeam && r.crossed && r.bounces >= 1 ? [r.lastTeam, 'afuera'] : [other, 'fuera'];
        break;
      case 'rest':
        verdict = side === r.lastTeam ? [other, 'fuera'] : [r.lastTeam, 'doble'];
        break;
      default:
        break;
    }
    if (verdict && this.host) this.point(verdict[0], verdict[1]);
  }

  point(team, why) {
    const r = this.r;
    if (!r.live) return;
    r.live = false;
    const sc = this.sc;
    const o = 1 - team;
    let game = false;
    if (sc.tb) {
      sc.p[team]++;
      sc.tbCount++;
      if (sc.p[team] >= 7 && sc.p[team] - sc.p[o] >= 2) game = true;
      else if (sc.tbCount % 2 === 1) {
        sc.srvTeam = 1 - sc.srvTeam;
        sc.srvIdx[sc.srvTeam]++;
      }
    } else if (sc.p[team] >= 3) game = true;
    else sc.p[team]++;
    const golden = !sc.tb && sc.p[0] === 3 && sc.p[1] === 3 && !game;
    let setOver = false;
    if (game) {
      sc.g[team]++;
      sc.p = [0, 0];
      if (sc.tb) setOver = true;
      else if (this.len === 'corto') setOver = sc.g[team] >= 3;
      else {
        setOver = sc.g[team] >= 6 && sc.g[team] - sc.g[o] >= 2;
        if (sc.g[0] === 6 && sc.g[1] === 6) {
          sc.tb = true;
          sc.tbCount = 0;
        }
      }
      if (!sc.tb || sc.tbCount === 0) {
        sc.srvTeam = 1 - sc.srvTeam;
        sc.srvIdx[sc.srvTeam]++;
      }
    }
    if (setOver) {
      sc.done = true;
      sc.winner = team;
    }
    // estadísticas
    const humansWon = this.P.some((p) => p.team === team && !p.bot);
    if (humansWon) {
      this.stats.humanPts++;
      if (r.glass) this.stats.wallPts++;
    }
    this.stats.bestRally = Math.max(this.stats.bestRally, r.hits);
    const ev = { t: 'pt', w: team, why, sc, game, golden, rally: r.hits };
    this.send(ev);
    this.onPoint(ev);
    this.later(game ? 2300 : 1700, () => {
      if (sc.done) this.endMatch();
      else this.startServe();
    });
  }

  onPoint(ev) {
    this.sc = ev.sc;
    this.phase = 'point';
    this.r.live = false;
    const mine = ev.w === this.myTeam;
    this.sfx('whistle');
    this.later(250, () => this.sfx(mine ? 'coin' : 'pop'));
    const who = this.teamName(ev.w);
    const verb = who === 'Tú' ? 'Punto para ti' : `Punto para ${who}`;
    if (ev.sc.done) this.msg(mine ? '🏆 ¡Set y partido!' : `Set para ${who}`, 2200);
    else if (ev.game) this.msg(`${mine ? '🎉' : '😮'} ¡Juego para ${who === 'Tú' ? 'ti' : who}!`, 2000);
    else this.msg(`${WHY[ev.why] || ''} · ${verb}`, 1500);
    if (ev.golden) this.later(1600, () => this.msg('✨ ¡Punto de oro! ✨', 1400));
    if (mine) for (const p of this.P) if (p.team === ev.w) p.av.playEmote('celebrar', 1.2);
    if (ev.rally >= 6 && !ev.game) this.later(900, () => this.msg(`¡Peloteo de ${ev.rally} golpes! 🔥`, 1200));
    this.updateScoreUI();
  }

  updateScoreUI() {
    const sc = this.sc, a = this.myTeam, b = 1 - a;
    const lab = (t) => (sc.tb ? String(sc.p[t]) : LABELS[sc.p[t]]);
    const srv = this.P[this.serverIdx ?? 0];
    const dot = (t) => (srv && srv.team === t ? ' 🎾' : '');
    this.ptsA.textContent = lab(a) + dot(a);
    this.ptsB.textContent = lab(b) + dot(b);
    this.gamesV.textContent = `${sc.g[a]} - ${sc.g[b]}${sc.tb ? ' (TB)' : ''}`;
  }

  endMatch() {
    const sc = this.sc;
    const d = { t: 'end', w: sc.winner, sc, st: this.stats };
    this.send(d);
    this.showEnd(d);
  }

  showEnd(d) {
    if (this.phase === 'end') return;
    this.phase = 'end';
    const g = this.game;
    const won = d.w === this.myTeam;
    const duel = this.mode === 'duelo';
    const humansWon = this.P.some((p) => p.team === d.w && !p.bot);
    const myG = d.sc.g[this.myTeam], opG = d.sc.g[1 - this.myTeam];
    this.stat('padelGames', 1);
    if (humansWon) this.stat('padelWins', 1);
    if (d.st.humanPts) this.stat('padelPoints', d.st.humanPts);
    if (d.st.wallPts) this.stat('padelWallPoints', d.st.wallPts);
    g.record('padelRally', d.st.bestRally);
    let stars;
    if (duel) stars = 35;
    else stars = (humansWon ? 30 + (DIFF[this.diffKey]?.bonus || 0) : 10) + myG * 3;
    const winnerName = this.teamName(d.w);
    for (const p of this.P) if (p.team === d.w) p.av.playEmote('celebrar', 3);
    this.later(900, () =>
      this.results({
        title: duel ? `🏆 ¡Ganó ${winnerName === 'Tú' ? g.profile.name : winnerName}!` : won ? (this.teamSize === 1 ? '🏆 ¡Ganaste el set!' : '🏆 ¡Ganaron el set!') : '🎾 Fin del set',
        sub: duel ? (won ? '¡Bien jugado! 😎' : 'La revancha está a un toque 😉') : won ? '¡Qué partidazo!' : '¡Casi! A la próxima es suya',
        lines: [['Juegos', `${myG} - ${opG}`], ['Peloteo más largo', `${d.st.bestRally} golpes`], ['Puntos con vidrio', d.st.wallPts]],
        stars,
        why: 'padel',
      })
    );
  }

  // ---------- mensajes ----------
  onMsg(d) {
    if (d.t === 'cfg' && !this.host) this.configure(d);
    else if (d.t === 'serve' && !this.host) {
      this.sc = d.sc;
      this.onServe(d.srv);
    } else if (d.t === 'hit' && !this.host) {
      // si fue mi propio golpe, ya lo había dibujado
      const p = this.P[d.i];
      if (p?.mine && this.t - (this.guestHitAt || -9) < 1.2) {
        this.correctBall(d.p, d.v, true);
        return;
      }
      if (p) this.applyHit(d.i, { x: d.p[0], y: d.p[1], z: d.p[2] }, { vx: d.v[0], vy: d.v[1], vz: d.v[2] }, d.kd);
      this.r.hits = d.n;
    } else if (d.t === 'st' && !this.host) {
      // justo después de mi golpe, el anfitrión aún no lo ha visto: no corregir
      if (this.t - (this.guestHitAt ?? -9) > 0.45 && (this.phase === 'play' || this.phase === 'point')) this.correctBall(d.b.slice(0, 3), d.b.slice(3, 6), false, d.b[6]);
      for (const [i, x, z, yaw] of d.pl) {
        const p = this.P[i];
        if (p && !p.mine) {
          p.tx = x;
          p.tz = z;
          p.netYaw = yaw;
        }
      }
    } else if (d.t === 'me') {
      const p = this.P.find((q) => !q.mine && !q.bot);
      if (p) {
        p.tx = d.x;
        p.tz = d.z;
        if (d.sw) p.av.swing(d.sw);
      }
    } else if (d.t === 'hitReq' && this.host) {
      const p = this.P[d.i];
      if (!p || p.mine || p.bot) return;
      // reglas con el estado del anfitrión (con margen por la señal)
      const b = { x: d.p[0], y: d.p[1], z: d.p[2] };
      if (!this.canHit(p.team, b)) return;
      this.applyHit(d.i, b, { vx: d.v[0], vy: d.v[1], vz: d.v[2] }, d.kd);
    } else if (d.t === 'serveReq' && this.host) {
      const srv = this.server();
      if (this.phase === 'serve' && srv && !srv.mine && !srv.bot) this.doServe(srv.i, clamp(Number(d.aim) || 0, -1, 1));
    } else if (d.t === 'pt' && !this.host) this.onPoint(d);
    else if (d.t === 'end' && !this.host) this.showEnd(d);
  }

  correctBall(p, v, hard, rest) {
    const b = this.ball;
    const err = Math.hypot(p[0] - b.x, p[1] - b.y, p[2] - b.z);
    if (hard || err > 0.7 || rest) {
      b.x = p[0];
      b.y = p[1];
      b.z = p[2];
    } else {
      b.x = lerp(b.x, p[0], 0.25);
      b.y = lerp(b.y, p[1], 0.25);
      b.z = lerp(b.z, p[2], 0.25);
    }
    b.vx = v[0];
    b.vy = v[1];
    b.vz = v[2];
    b.rest = !!rest;
    if (b.y > BR + 0.02) b.roll = false;
  }

  // ---------- predicción (para los bots y la ayuda al moverse) ----------
  predict() {
    const b = { ...this.ball };
    const out = [];
    let crossed = this.r.crossed, bounces = this.r.bounces;
    const lt = this.r.lastTeam;
    let stop = false;
    const ev = (type, side) => {
      if (type === 'cross') crossed = true;
      else if (type === 'ground' && side !== lt && crossed) {
        bounces++;
        if (bounces >= 2) stop = true;
      } else if (type === 'out' || type === 'rest' || (type === 'ground' && side === lt)) stop = true;
    };
    const step = 1 / 30;
    for (let t = step; t < 3.2 && !stop; t += step) {
      stepBall(b, step, ev);
      out.push({ t, x: b.x, y: b.y, z: b.z, side: b.z > 0 ? 0 : 1, b: bounces, crossed });
    }
    return out;
  }

  // Dónde debería pararse p para pegarle.
  intercept(p, speed, react) {
    const r = this.r;
    if (!r.live || r.lastTeam === p.team) return null;
    let best = null, fallback = null, fb = 1e9;
    for (const s of this.pred) {
      if (s.side !== p.team || !s.crossed || s.b > 1) continue;
      if (s.y < 0.3 || s.y > 2.3) continue;
      if (r.serve && s.b === 0) continue;
      const gx = s.x, gz = s.z + SIDE(p.team) * 0.35;
      const need = Math.hypot(gx - p.x, gz - p.z) / speed + react;
      if (need <= s.t) {
        if (!best || (best.b === 0 && s.b === 1 && Math.abs(p.z) > 4)) best = { ...s, gx, gz };
        if (best.b === 1 || Math.abs(p.z) <= 4) break;
      } else if (need - s.t < fb) {
        fb = need - s.t;
        fallback = { ...s, gx, gz };
      }
    }
    return best || fallback;
  }

  // ¿quién del equipo va por la pelota?
  responsible(team, target) {
    const ps = this.P.filter((p) => p.team === team);
    if (ps.length === 1 || !target) return ps[0];
    const right = target.x * RIGHT(team) > 0;
    const byZone = ps.find((p) => (p.zone > 0) === right);
    if (Math.abs(target.x) < 0.9) return ps.reduce((a, b) => (Math.hypot(a.x - target.x, a.z - target.z) < Math.hypot(b.x - target.x, b.z - target.z) ? a : b));
    return byZone || ps[0];
  }

  base(p) {
    const zx = this.teamSize === 1 ? 0 : p.zone * RIGHT(p.team) * 2.4;
    const ballFar = this.r.lastTeam !== p.team;
    return { x: zx, z: SIDE(p.team) * (ballFar ? 7.6 : 6.4) };
  }

  // ---------- bots ----------
  updateBot(p, dt) {
    const D = this.diff;
    const tgt = this.plan.get(p);
    let gx, gz;
    if (tgt) {
      gx = tgt.gx;
      gz = tgt.gz;
    } else {
      const bs = this.base(p);
      gx = bs.x;
      gz = bs.z;
    }
    this.moveToward(p, gx, gz, D.speed, dt);
    if (this.canHit(p.team) && this.inReach(p, D.reach)) {
      const opp = this.P.filter((q) => q.team !== p.team);
      if (Math.random() < D.err) {
        const s = this.badShot(p);
        this.applyHit(p.i, s.from, s.v, s.kind);
        return;
      }
      let kind = 'golpe';
      const oppNet = opp.some((q) => Math.abs(q.z) < 4.2);
      if (this.ball.y > 1.9 && Math.random() < D.smash) kind = 'remate';
      else if (oppNet && Math.random() < D.lob * 2) kind = 'globo';
      else if (Math.random() < D.lob * 0.35) kind = 'globo';
      else if (Math.random() < 0.07 && D !== DIFF.facil && opp.every((q) => Math.abs(q.z) > 7)) kind = 'dejada';
      // apunta al hueco: lejos del rival, a veces a las esquinas
      const ox = opp.reduce((s, q) => s + q.x, 0) / opp.length;
      let aim = (ox > 0 ? -1 : 1) * lerp(0.55, 1.05, Math.random());
      if (D === DIFF.facil) aim = (Math.random() - 0.5) * 1.4;
      else if (Math.random() < 0.25) aim = (Math.random() - 0.5) * 2;
      // cuanto más larga la jugada, más se arriesga
      const push = Math.min(0.25, this.r.hits * 0.015);
      const power = clamp(lerp(D.pw[0], D.pw[1], Math.random()) + push, 0, 1);
      const s = this.shot(p, kind, aim, power, D.noise);
      this.applyHit(p.i, s.from, s.v, s.kind);
    }
  }

  moveToward(p, gx, gz, speed, dt) {
    const dx = gx - p.x, dz = gz - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.08) {
      const st = Math.min(d, speed * dt);
      p.x += (dx / d) * st;
      p.z += (dz / d) * st;
      p.speed = st / dt;
    } else p.speed = 0;
    this.clampPlayer(p);
  }

  clampPlayer(p) {
    p.x = clamp(p.x, -W + 0.35, W - 0.35);
    const s = SIDE(p.team);
    p.z = s > 0 ? clamp(p.z, 0.55, L - 0.3) : clamp(p.z, -L + 0.3, -0.55);
  }

  // ---------- mi jugador ----------
  updateMe(dt) {
    const me = this.me;
    const inp = this.game.input;
    const mx = inp.move.x, my = inp.move.y;
    const mag = Math.hypot(mx, my);
    if (this.phase === 'serve' || this.phase === 'count' || this.phase === 'setup') {
      this.moveToward(me, me.tx, me.tz, 6, dt);
    } else if (mag > 0.12) {
      const s = SIDE(me.team);
      const vx = mx * RIGHT(me.team), vz = -my * s;
      const sp = 5.3 * Math.min(1, mag);
      me.x += vx * sp * dt;
      me.z += vz * sp * dt;
      me.speed = sp;
      this.clampPlayer(me);
      me.assistOff = 0.6;
    } else {
      me.assistOff = Math.max(0, (me.assistOff || 0) - dt);
      // ayuda: si no toca el joystick, se acomoda solito
      const tgt = this.plan?.get(me);
      if (me.assistOff <= 0) {
        if (tgt) this.moveToward(me, tgt.gx, tgt.gz, 3.5, dt);
        else {
          const bs = this.base(me);
          this.moveToward(me, bs.x, bs.z, 2.6, dt);
        }
      } else me.speed = 0;
    }
    this.tryMyHit();
  }

  // ---------- cada cuadro ----------
  tick(dt) {
    const b = this.ball;
    // saque
    if (this.phase === 'serve' && this.host) {
      const srv = this.server();
      this.serveWait -= dt;
      if (this.serveWait <= 0) this.doServe(srv.i, srv.bot ? (Math.random() - 0.5) * 0.8 : 0);
    }
    // pelota
    if (this.phase === 'serve') {
      const srv = this.P[this.serverIdx ?? 0];
      if (srv) {
        b.x = srv.x + RIGHT(srv.team) * 0.25;
        b.z = srv.z - SIDE(srv.team) * 0.35;
        b.y = 0.55 + Math.abs(Math.sin(this.t * 3.2)) * 0.45;
      }
    } else if (this.phase === 'play' || this.phase === 'point') stepBall(b, dt, (t, s, e) => this.ballEvent(t, s, e));

    // plan de movimiento
    this.predT -= dt;
    if (this.predT <= 0) {
      this.predT = 0.2;
      this.pred = this.phase === 'play' ? this.predict() : [];
      this.plan = new Map();
      for (const team of [0, 1]) {
        const someone = this.P.find((p) => p.team === team);
        const probe = this.intercept(someone, 4.6, 0.2);
        if (!probe) continue;
        const who = this.responsible(team, probe);
        const D = who.bot ? this.diff : { speed: 3.5, react: 0.15 };
        const it = this.intercept(who, D.speed, D.react);
        if (it) this.plan.set(who, it);
      }
      // marca de bote en mi lado
      const land = this.pred.find((s) => s.side === this.myTeam && s.y < 0.16 && s.crossed && this.r.lastTeam !== this.myTeam);
      if (land && this.phase === 'play') {
        this.mark.position.x = land.x;
        this.mark.position.z = land.z;
        this.markTarget = 0.55;
      } else this.markTarget = 0;
    }
    this.markMat.opacity = damp(this.markMat.opacity, this.markTarget || 0, 8, dt);

    // jugadores
    this.updateMe(dt);
    for (const p of this.P) {
      if (p.mine) continue;
      if (p.bot && this.host) {
        if (this.phase === 'play') this.updateBot(p, dt);
        else this.moveToward(p, p.tx, p.tz, 6, dt);
      } else {
        // remotos (pareja o bots vistos desde el invitado): suavizado
        const px = p.x, pz = p.z;
        p.x = damp(p.x, p.tx, 12, dt);
        p.z = damp(p.z, p.tz, 12, dt);
        p.speed = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-3);
      }
    }
    for (const p of this.P) {
      const faceNet = p.team === 0 ? Math.PI : 0;
      const tb = Math.atan2(b.x - p.x, b.z - p.z);
      const lookBall = this.r.live && (b.z > 0 ? 0 : 1) === p.team;
      p.yaw = dampAngle(p.yaw, lookBall ? tb : faceNet, 8, dt);
      p.av.root.position.set(p.x, 0, p.z);
      p.av.root.rotation.y = p.yaw;
      p.av.update(dt, { speed: p.speed, onGround: true });
      p.shadow.position.x = p.x;
      p.shadow.position.z = p.z;
    }

    // envíos
    this.meT -= dt;
    if (this.together && this.meT <= 0) {
      this.meT = 1 / 15;
      this.send({ t: 'me', x: Math.round(this.me.x * 100) / 100, z: Math.round(this.me.z * 100) / 100 });
    }
    if (this.host && this.together) {
      this.sendT -= dt;
      if (this.sendT <= 0) {
        this.sendT = 1 / 12;
        const pl = this.P.filter((p) => p.bot || p.mine).map((p) => [p.i, Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100, Math.round(p.yaw * 100) / 100]);
        this.send({ t: 'st', b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.rest ? 1 : 0].map((v) => Math.round(v * 1000) / 1000), pl });
      }
    }

    // dibujo de la pelota
    this.ballMesh.position.set(b.x, b.y, b.z);
    this.ballMesh.visible = this.phase !== 'setup';
    this.ballShadow.position.x = b.x;
    this.ballShadow.position.z = b.z;
    const hs = clamp(1 - b.y / 6, 0.35, 1);
    this.ballShadow.scale.setScalar(hs);
    this.shadowMat.opacity = 0.34 * hs;
    this.trailPos.unshift([b.x, b.y, b.z]);
    if (this.trailPos.length > 14) this.trailPos.length = 14;
    const fast = Math.hypot(b.vx, b.vy, b.vz) > 6 && !b.rest;
    this.trail.forEach((m, i) => {
      const tp = this.trailPos[(i + 1) * 2];
      m.visible = fast && !!tp;
      if (tp) m.position.set(tp[0], tp[1], tp[2]);
    });
    if (this.petMesh) this.petMesh.rotation.y = -Math.PI / 2 + Math.sin(this.t * 0.8) * 0.4 + (b.z - 2) * 0.03;

    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const s = SIDE(this.myTeam);
    const cx = clamp(this.me.x * 0.35 + this.ball.x * 0.15, -2, 2);
    this.camX = damp(this.camX ?? cx, cx, 4, dt);
    this.camera.position.set(this.camX, 6.6, s * 16.4);
    this.camera.lookAt(this.camX * 0.5, 0.3, s * 0.2);
  }

  cleanup() {
    clearTimeout(this.msgTimer);
    for (const p of this.P) p.av.dispose();
    for (const t of [this.floorTex, this.meshTex, this.netTex]) t.dispose();
    for (const m of [this.glassMat, this.fenceMat, this.netMat, this.shadowMat, this.trailMat, this.markMat, this.plShadowMat]) m.dispose();
    this.trailGeo.dispose();
    this.plShadowGeo.dispose();
    this.scene.background?.dispose?.();
    this.game.input.setJoyVisible(true);
  }
}

registerMode(PadelMode);
export default PadelMode;
