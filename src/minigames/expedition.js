// Islas de expedición: el portal lleva a una isla nueva cada vez (misma
// semilla en los dos teléfonos). Se explora caminando: cofres, cristales,
// bloques raros para recolectar, una ruinita escondida y un camino de nubes
// que sube hasta un cofre dorado. Siempre es de día allá.
//
// Se usa el mismo jugador, cámara y mascota de la isla: solo cambia el mundo
// de bloques (island.enterAway). La isla de verdad queda intacta.
import * as THREE from 'three';
import { BaseMode } from './base.js';
import { registerMode } from './registry.js';
import { h } from '../core/util.js';
import { MB, stationMesh, textSprite, makeToonVC } from '../world/models.js';
import { VoxelWorld } from '../world/voxel.js';
import { generateExpedition } from '../../shared/expedition.js';
import { mulberry32 } from '../../shared/rng.js';
import { BLOCKS, ID } from '../../shared/blocks.js';
import { SHOP, isUnlocked, levelFromXp } from '../game/progression.js';
import { STATIONS } from '../../shared/constants.js';

const CHEST_STARS = { normal: 6, ruina: 12, oro: 25 };
const CHEST_NAMES = { normal: 'Cofre', ruina: 'Cofre de la ruinita', oro: 'Cofre dorado' };

function chestParts(kind) {
  const body = kind === 'oro' ? '#ffd66b' : kind === 'ruina' ? '#b9d4f0' : '#e8b98a';
  const band = kind === 'oro' ? '#fff6d6' : kind === 'ruina' ? '#e6eef8' : '#ff9fbf';
  const dark = kind === 'oro' ? '#e0a93a' : kind === 'ruina' ? '#8fa9c9' : '#c99d74';
  const b = new MB();
  b.box(0.84, 0.46, 0.58, body, 0, 0.23, 0, { r: 0.06 });
  b.box(0.86, 0.08, 0.6, dark, 0, 0.05, 0, { r: 0.03 });
  for (const x of [-0.28, 0.28]) b.box(0.1, 0.47, 0.6, band, x, 0.24, 0);
  b.sphere(0.07, '#ff6f91', 0, 0.36, 0.3, { sz: 0.5 });
  const l = new MB();
  // la tapa gira desde atrás (el pivote queda en z = -0.29)
  l.cyl(0.29, 0.29, 0.84, body, 0, 0, 0.29, { rz: Math.PI / 2, seg: 14, sy: 0.55 });
  for (const x of [-0.28, 0.28]) l.cyl(0.3, 0.3, 0.1, band, x, 0, 0.29, { rz: Math.PI / 2, seg: 14, sy: 0.55 });
  const base = b.geometry();
  const lid = l.geometry();
  // medio cilindro: se queda solo con la parte de arriba
  const pos = lid.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) pos.setY(i, 0);
  lid.computeVertexNormals();
  return { base, lid };
}

function portalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float t; varying vec2 vUv; void main(){ vec2 p = vUv-0.5; float r = length(p)*2.0; if (r>1.0) discard; float a = atan(p.y,p.x);
      float s = sin(a*3.0 + r*10.0 - t*3.0)*0.5+0.5; vec3 c = mix(vec3(0.75,0.95,0.86), vec3(1.0,0.8,0.9), s); c = mix(c, vec3(1.0), (1.0-r)*0.5);
      gl_FragColor = vec4(c, 0.9 - r*0.3);
      #include <colorspace_fragment>
    }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

class ExpeditionMode extends BaseMode {
  static usesIsland = true;
  static info = {
    key: 'expedicion',
    name: 'Isla de expedición',
    icon: '🧭',
    desc: 'El portal lleva a una isla nueva cada vez: cofres, cristales, bloques raros y un camino de nubes hasta un cofre dorado.',
    options: [
      { key: 'solo', label: '🧭 Explorar yo solit@', sub: 'Una isla nueva para ti' },
      { key: 'pareja', label: '💞 Explorar juntos', sub: 'La misma isla para los dos', together: true, onlyTogether: true },
    ],
    recordText: (d) => (d.stats.expeditions ? `🧭 Islas exploradas: ${d.stats.expeditions}` : ''),
  };

  constructor(game, opts) {
    super(game, opts);
    const isl = this.island;
    this.noBuild = true;
    this.interactLabel = 'expedicion';
    this.gen = generateExpedition(this.seed);
    const G = this.gen;
    this.biome = G.biome;
    this.level = levelFromXp(isl.data.islandXp || 0);
    this.stoneSet = new Set(G.stoneCells.map(([x, y, z]) => `${x},${y},${z}`));
    this.opened = new Set();
    this.found = { crystals: 0, blocks: 0, items: {} };
    this.chestStars = 0;
    this.summit = false;
    this.partnerSummit = false;
    this.actT = 0;
    this.sparkT = 0;
    this.cpT = 0;
    this.homeAsked = false;

    // mundo de bloques de la expedición
    this.voxel = new VoxelWorld({ X: G.X, Y: G.Y, Z: G.Z, blocks: G.blocks, meta: G.meta, atlas: game.atlas, waterTex: game.waterTex, scene: isl.scene });
    this.voxel.rebuildAll();
    const sp = { x: G.spawn.x + (this.host ? 0 : 1.2), y: G.spawn.y, z: G.spawn.z, yaw: 0 };
    isl.enterAway(this.voxel, { key: `exp:${this.seed}`, spawn: sp, respawn: () => this.respawn() });
    this.checkpoint = new THREE.Vector3(sp.x, sp.y, sp.z);
    // mirando hacia el centro de la isla
    isl.rig.yaw = Math.atan2(-(28 - sp.x), -(28 - sp.z));

    this.buildWorldObjects();
    this.buildUI();
    game.audio.music('expedition');
    this.sfx('portal');
    this.island.particles.sparkle(sp.x, sp.y + 1, sp.z, 20, '#ffffff', 1.2);
    this.stat('expeditions');
    game.album('mg:expedicion');
    this.msg(`🧭 ${this.biome.name}`, 2600);
    this.later(2700, () => this.msg('Busquen cofres y suban por las nubes hasta la cumbre ⛰️', 4500, true));
    if (this.together) this.later(7500, () => this.msg(`${this.partnerName} está explorando contigo 💞`, 3000, true));
  }

  // ---------- objetos del mundo ----------
  buildWorldObjects() {
    const G = this.gen;
    this.geos = {};
    for (const k of ['normal', 'ruina', 'oro']) this.geos[k] = chestParts(k);
    this.chests = G.chests.map((c, i) => {
      const root = new THREE.Group();
      root.position.set(c.x, c.y, c.z);
      root.rotation.y = c.yaw;
      const parts = this.geos[c.kind];
      const base = new THREE.Mesh(parts.base, this.chestMat());
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.46, -0.29);
      const lid = new THREE.Mesh(parts.lid, this.chestMat());
      lidPivot.add(lid);
      root.add(base, lidPivot);
      if (c.kind === 'oro') {
        const label = textSprite('⭐ Cofre de la cumbre', { size: 28, scale: 0.0075 });
        label.position.y = 1.35;
        root.add(label);
      }
      this.root.add(root);
      return { ...c, i, root, lidPivot, open: 0, opened: false };
    });
    // portal de regreso
    const p = G.portal;
    this.portal = new THREE.Group();
    this.portal.position.set(p.x, p.y, p.z);
    this.portal.rotation.y = Math.PI / 2;
    this.portal.add(stationMesh('portal'));
    this.portalMat = portalMaterial();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), this.portalMat);
    disc.position.y = 1.9;
    this.portal.add(disc);
    const label = textSprite('🏠 Volver a la isla', { size: 30, scale: 0.0075 });
    label.position.y = 4.1;
    this.portal.add(label);
    this.root.add(this.portal);
  }

  chestMat() {
    if (!this.cmat) this.cmat = makeToonVC();
    return this.cmat;
  }

  // ---------- interfaz ----------
  buildUI() {
    const L = this.layer;
    const nChests = this.gen.chests.length;
    this.topEl = h('div', { class: 'mg-score exp-top' },
      h('div', { class: 'box' }, h('b', {}, '🧭'), this.biome.name),
      h('div', { class: 'box' }, h('b', {}, (this.chestEl = h('span', {}, `0/${nChests}`))), 'cofres'),
      h('div', { class: 'box' }, h('b', {}, (this.crysEl = h('span', {}, '0'))), 'cristales'),
      h('div', { class: 'box' }, h('b', {}, (this.summitEl = h('span', {}, '⛰️'))), 'cumbre')
    );
    this.msgEl = h('div', { class: 'mg-msg', style: { opacity: 0 } });
    this.subEl = h('div', { class: 'pad-hint def-sub', style: { opacity: 0 } });
    this.interactBtn = h('button', { class: 'interact-btn', style: { display: 'none' } }, '');
    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.ended && !this.game.ui.modalOpen) this.interact();
    });
    L.append(this.topEl, this.msgEl, this.subEl, this.interactBtn);
    const pad = h('div', { class: 'mg-pad' });
    const jump = h('div', { class: 'abtn jump' }, '⤴', h('small', {}, 'Saltar'));
    const act = h('div', { class: 'abtn act' }, '⛏️', h('small', {}, 'Recolectar'));
    pad.append(jump, act);
    this.game.input.bindButton(jump, 'jump');
    this.game.input.bindButton(act, 'act');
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

  updateHUD() {
    this.chestEl.textContent = `${this.opened.size}/${this.chests.length}`;
    this.crysEl.textContent = String(this.found.crystals);
    this.summitEl.textContent = this.summit ? '✅' : '⛰️';
  }

  // ---------- acciones ----------
  onAct(k) {
    if (k === 'interact') this.interact();
  }

  nearby() {
    const p = this.island.ctrl.pos;
    for (const c of this.chests) {
      if (c.opened) continue;
      if (Math.hypot(c.x - p.x, c.z - p.z) < 2 && Math.abs(c.y - p.y) < 1.6) return { kind: 'chest', c };
    }
    const q = this.gen.portal;
    if (Math.hypot(q.x - p.x, q.z - p.z) < 2.6 && Math.abs(q.y - p.y) < 2) return { kind: 'portal' };
    return null;
  }

  interact() {
    const n = this.nearby();
    if (!n) return;
    if (n.kind === 'chest') {
      this.openChest(n.c.i, true);
      this.send({ t: 'chest', i: n.c.i });
    } else this.askQuit();
  }

  askQuit() {
    if (this.ended || this.homeAsked) return;
    const g = this.game;
    g.ui.confirm(this.together ? '¿Volver a la isla? Los dos regresan juntos.' : '¿Volver a la isla?', { yes: '🏠 Volver', no: 'Seguir explorando', title: 'Portal' }).then((ok) => {
      if (!ok || this.ended || this.homeAsked) return;
      this.send({ t: 'home' });
      this.goHome();
    });
  }

  breakAt(hit, mine) {
    const v = this.voxel;
    const { x, y, z } = hit;
    const id = v.get(x, y, z);
    const b = BLOCKS[id];
    if (!b || !b.breakable || b.pass === 'water') return false;
    if (this.stoneSet.has(`${x},${y},${z}`)) {
      if (mine) this.msg('☁️ Estas nubes son el camino a la cumbre', 1800, true);
      return false;
    }
    v.set(x, y, z, 0);
    this.island.particles.blockBreak(x, y, z, b.color);
    const above = v.get(x, y + 1, z);
    const plant = above && BLOCKS[above].pass === 'cross' ? above : 0;
    if (plant) v.set(x, y + 1, z, 0);
    if (mine) {
      this.sfx(b.pass === 'cross' ? 'pop' : 'break');
      this.island.avatar.act();
      for (const got of [id, plant]) {
        if (!got) continue;
        const before = this.game.profile.inv[BLOCKS[got].drop] || 0;
        this.island.collectDrop(got);
        const gained = (this.game.profile.inv[BLOCKS[got].drop] || 0) - before;
        if (gained > 0) {
          this.found.blocks += gained;
          this.found.items[BLOCKS[got].drop] = (this.found.items[BLOCKS[got].drop] || 0) + gained;
        }
        if (got === ID.cristal_estelar) {
          this.found.crystals++;
          this.island.particles.sparkle(x + 0.5, y + 0.6, z + 0.5, 12, '#d9ccff', 0.8);
          this.sfx('sparkle');
        }
      }
      this.updateHUD();
    } else {
      const p = this.island.ctrl.pos;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < 150) this.sfx('break', { vol: 0.4 });
      if (this.island.ctrl.collides(p.x, p.y, p.z)) this.island.unstuck();
    }
    return true;
  }

  lootFor(i) {
    const c = this.chests[i];
    const r = mulberry32((this.seed ^ (i * 2654435761)) >>> 0);
    const items = {};
    const add = (id, n) => (items[id] = (items[id] || 0) + n);
    const kinds = c.kind === 'normal' ? 2 : 3;
    for (let k = 0; k < kinds; k++) add(this.biome.loot[Math.floor(r() * this.biome.loot.length)], 2 + Math.floor(r() * 3));
    if (c.kind !== 'normal' || r() < 0.4) add(ID.cristal_estelar, c.kind === 'oro' ? 3 : 1);
    if (c.kind === 'ruina') add(ID.lampara, 2);
    if (c.kind === 'oro') add(ID.lampara_estrella, 2);
    return { items, stars: CHEST_STARS[c.kind] };
  }

  openChest(i, mine) {
    const c = this.chests[i];
    if (!c || c.opened) return;
    c.opened = true;
    this.opened.add(i);
    this.sfx('chest');
    this.island.particles.sparkle(c.x, c.y + 0.8, c.z, 24, c.kind === 'oro' ? '#ffe680' : '#fff1b0', 1);
    this.island.particles.confetti(c.x, c.y + 0.9, c.z, c.kind === 'oro' ? 40 : 14);
    // cada quien recibe su propio botín (el mismo para los dos)
    const loot = this.lootFor(i);
    const parts = [];
    for (const [id, n] of Object.entries(loot.items)) {
      this.island.gain(Number(id), n);
      this.found.items[id] = (this.found.items[id] || 0) + n;
      this.found.blocks += n;
      parts.push(`+${n} ${BLOCKS[id].name}`);
    }
    this.chestStars += loot.stars;
    const who = mine ? '' : `${this.partnerName} abrió un cofre · `;
    this.game.ui.toast(`🎁 ${who}${parts.join(', ')} · +${loot.stars} ⭐`, c.kind === 'oro' ? 'yellow' : 'pink', 3800);
    this.stat('chests');
    if (c.kind === 'oro') {
      this.goldUnlock = this.pickUnlock(i);
      if (this.goldUnlock) {
        if (!this.together || this.host) this.session.sendOp({ t: 'unlock', item: this.goldUnlock.key });
        this.later(1200, () => this.game.ui.banner(`🎁 ${this.goldUnlock.name}`, 2600, '¡Regalo raro del cofre dorado!'));
      }
    }
    this.updateHUD();
  }

  pickUnlock(i) {
    const d = this.island.data;
    const pool = SHOP.filter((s) => s.type !== 'recipe' && s.level <= this.level + 2 && !isUnlocked(d, s.key));
    if (!pool.length) return null;
    const r = mulberry32((this.seed ^ 0xc0ffee ^ i) >>> 0);
    return r() < 0.75 ? pool[Math.floor(r() * pool.length)] : null;
  }

  respawn() {
    const c = this.checkpoint;
    this.island.ctrl.teleport(c.x, c.y + 0.1, c.z);
    this.island.unstuck();
    this.msg('☁️ ¡Una nube te atrapó!', 1600, true);
  }

  // ---------- ciclo ----------
  tick(dt) {
    const isl = this.island, inp = this.game.input, c = isl.ctrl;
    if (this.ended) return;
    const modal = this.game.ui.modalOpen;

    // apuntar y recolectar (mantener presionado)
    const t = !modal && !this.homeAsked ? isl.centerTarget() : null;
    if (t && !this.stoneSet.has(`${t.x},${t.y},${t.z}`) && BLOCKS[t.id]?.breakable) {
      isl.hl.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      isl.hl.visible = true;
    } else isl.hl.visible = false;
    if (!modal && inp.wasPressed('act')) {
      if (t && this.breakAt(t, true)) this.send({ t: 'brk', x: t.x, y: t.y, z: t.z });
      this.actT = 0.34;
    } else if (!modal && inp.isDown('act')) {
      this.actT -= dt;
      if (this.actT <= 0) {
        this.actT = 0.24;
        if (t && this.breakAt(t, true)) this.send({ t: 'brk', x: t.x, y: t.y, z: t.z });
      }
    }

    // botón de interacción
    const n = this.nearby();
    const label = !n || modal ? null : n.kind === 'chest' ? `🎁 Abrir ${CHEST_NAMES[n.c.kind].toLowerCase()}` : '🏠 Volver a la isla';
    if (label) {
      if (this.interactBtn.textContent !== label) this.interactBtn.textContent = label;
      this.interactBtn.style.display = '';
    } else this.interactBtn.style.display = 'none';

    // punto de regreso si se cae: el último suelo firme (no las nubes del camino)
    this.cpT -= dt;
    if (this.cpT <= 0 && c.onGround) {
      this.cpT = 0.3;
      const bx = Math.floor(c.pos.x), by = Math.floor(c.pos.y - 0.4), bz = Math.floor(c.pos.z);
      const id = this.voxel.get(bx, by, bz);
      if (id && !this.stoneSet.has(`${bx},${by},${bz}`)) this.checkpoint.copy(c.pos);
    }

    // cumbre
    if (!this.summit) {
      const top = this.gen.islets[this.gen.islets.length - 1];
      if (c.onGround && Math.hypot(c.pos.x - top.x, c.pos.z - top.z) < top.r + 0.6 && c.pos.y >= top.top + 0.9) {
        this.summit = true;
        this.updateHUD();
        this.sfx('fanfare');
        this.island.particles.confetti(c.pos.x, c.pos.y + 1.5, c.pos.z, 50);
        this.game.ui.banner('⛰️ ¡Llegaste a la cumbre!', 2600, 'Abre el cofre dorado');
        this.game.album('mg:parkour');
        this.send({ t: 'summit' });
      }
    }

    // animaciones
    for (const ch of this.chests) {
      if (ch.opened && ch.open < 1) {
        ch.open = Math.min(1, ch.open + dt * 2.2);
        ch.lidPivot.rotation.x = -1.9 * (1 - (1 - ch.open) ** 3);
      }
    }
    this.sparkT -= dt;
    if (this.sparkT <= 0) {
      this.sparkT = 0.9;
      const p = c.pos;
      for (const ch of this.chests) {
        if (ch.opened || Math.hypot(ch.x - p.x, ch.z - p.z) > 26) continue;
        this.island.particles.sparkle(ch.x, ch.y + 0.7, ch.z, ch.kind === 'oro' ? 4 : 2, ch.kind === 'oro' ? '#ffe680' : '#fff6c8', 0.5);
      }
    }
    if (this.portalMat) this.portalMat.uniforms.t.value = this.t;
  }

  // ---------- fin ----------
  goHome() {
    if (this.homeAsked) return;
    this.homeAsked = true;
    this.interactBtn.style.display = 'none';
    this.sfx('portal');
    const blocks = Object.entries(this.found.items)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([id, n]) => `${n} ${BLOCKS[id].name}`)
      .join(', ');
    const stars = 12 + this.chestStars + (this.summit ? 15 : 0) + this.found.crystals;
    const lines = [
      ['🎁 Cofres abiertos', `${this.opened.size}/${this.chests.length}`],
      ['💎 Cristales recolectados', this.found.crystals],
      ['🧱 Cosas recolectadas', this.found.blocks],
      ['⛰️ Cumbre', this.summit ? '¡Sí! ✅' : '—'],
    ];
    if (blocks) lines.push(['🎒 Botín', blocks]);
    if (this.goldUnlock) lines.push(['🎁 Regalo raro', this.goldUnlock.name]);
    this.later(500, () =>
      this.results({
        title: `🧭 ${this.biome.name}`,
        sub: this.opened.size === this.chests.length ? '¡Encontraron todos los cofres! 🎉' : '¡Qué buena expedición!',
        lines,
        stars,
        why: 'expedicion',
        againLabel: '🧭 Otra isla',
      })
    );
  }

  onMsg(d) {
    if (d.t === 'brk') {
      if ([d.x, d.y, d.z].every(Number.isInteger)) this.breakAt({ x: d.x, y: d.y, z: d.z }, false);
    } else if (d.t === 'chest') {
      if (Number.isInteger(d.i)) this.openChest(d.i, false);
    } else if (d.t === 'home') {
      this.game.ui.closeAll();
      this.game.ui.toast(`🏠 ${this.partnerName} abrió el portal de regreso`, 'lav', 2600);
      this.goHome();
    } else if (d.t === 'summit') {
      if (!this.partnerSummit) {
        this.partnerSummit = true;
        this.game.ui.toast(`⛰️ ¡${this.partnerName} llegó a la cumbre!`, 'yellow', 3000);
      }
    }
  }

  cleanup() {
    clearTimeout(this.msgTimer);
    clearTimeout(this.subTimer);
    this.island.hl.visible = false;
    // de regreso, frente al portal de la isla
    this.island.leaveAway({ x: STATIONS.portal.x + 3.1, y: 12, z: STATIONS.portal.z + 0.5 });
    this.island.rig.yaw = -Math.PI / 2;
    this.voxel.dispose();
    for (const k of Object.keys(this.geos)) {
      this.geos[k].base.dispose();
      this.geos[k].lid.dispose();
    }
    this.cmat?.dispose();
    this.portalMat?.dispose();
  }
}

registerMode(ExpeditionMode);
