// Base de los minijuegos con escena propia: cámara, capa de interfaz,
// mensajes entre los dos teléfonos, pantalla de resultados, revancha y
// limpieza completa al salir (para no dejar memoria colgando).
import * as THREE from 'three';
import { h } from '../core/util.js';
import { Particles } from '../world/particles.js';
import { disposeObject } from '../world/models.js';

export class BaseMode {
  static usesIsland = false;

  constructor(game, opts = {}) {
    this.game = game;
    game.pendingMode = this; // por si el constructor falla, para poder limpiar
    this.opts = opts;
    this.opt = opts.opt;
    this.host = opts.host !== false;
    this.together = !!opts.together;
    this.partnerId = opts.partnerId || null;
    this.seed = opts.seed || Math.floor(Math.random() * 1e9);
    this.key = this.constructor.info.key;
    this.usesIsland = this.constructor.usesIsland;
    this.ended = false;
    this.unsubs = [];
    this.timers = [];
    this.t = 0;

    if (this.usesIsland) {
      // se juega sobre la isla de verdad: sin escena ni cámara propias
      this.island = game.island;
      this.scene = null;
      this.camera = null;
      this.root = new THREE.Group();
      this.island.scene.add(this.root);
      this.particles = this.island.particles;
    } else {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);
      this.particles = new Particles(this.scene, game.quality.particles);
    }

    this.layer = h('div', { class: 'mg-layer' });
    game.uiRoot.appendChild(this.layer);
    this.exitBtn = h('button', { class: 'round-btn mg-exit', 'aria-label': 'Salir', onclick: () => this.askQuit() }, '✕');
    this.layer.appendChild(this.exitBtn);

    game.input.setJoyVisible(this.usesIsland);
    game.input.lookEnabled = this.usesIsland;
    this.listen(game.input, 'tap', (e) => !this.ended && !game.ui.modalOpen && this.onTap?.(e));
    this.listen(game.input, 'swipe', (e) => !this.ended && !game.ui.modalOpen && this.onSwipe?.(e));
  }

  // ---------- utilidades ----------
  get session() {
    return this.game.session;
  }
  get myName() {
    return this.game.profile.name;
  }
  get partnerName() {
    return this.session.partner()?.name || 'tu pareja';
  }
  listen(em, ev, fn) {
    this.unsubs.push(em.on(ev, fn));
  }
  later(ms, fn) {
    const id = setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== id);
      if (!this.ended) fn();
    }, ms);
    this.timers.push(id);
    return id;
  }
  send(d) {
    if (this.together) this.session.relay({ ...d, k: 'mg', mg: this.key, sd: this.seed }); // 'k' es reservado: va al final para que nada lo pise
  }
  sfx(n, o) {
    this.game.audio.sfx(n, o);
  }

  // Botón grande táctil que llama a fn al tocarlo (o a press/release de input).
  button(cls, icon, label, onDown, parent = this.layer) {
    const b = h('div', { class: `abtn ${cls}` }, h('span', {}, icon), label ? h('small', {}, label) : null);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.classList.add('on');
      if (!this.ended && !this.game.ui.modalOpen) onDown?.(e);
    });
    const up = () => b.classList.remove('on');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    parent.appendChild(b);
    return b;
  }

  // Cuenta regresiva bonita antes de empezar.
  countdown(onGo, from = 3) {
    const el = h('div', { class: 'mg-count' });
    this.layer.appendChild(el);
    let n = from;
    const tick = () => {
      if (this.ended) return;
      el.textContent = n > 0 ? String(n) : '¡Ya!';
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
      this.sfx(n > 0 ? 'ui' : 'whistle');
      if (n === 0) {
        this.later(650, () => el.remove());
        onGo();
        return;
      }
      n--;
      this.later(800, tick);
    };
    tick();
  }

  // Recompensa: las estrellitas son compartidas, así que en pareja solo las
  // suma el anfitrión; la experiencia individual la suma cada quien.
  reward(stars, why) {
    stars = Math.max(0, Math.round(stars));
    if (!stars) return;
    if (!this.together || this.host) this.game.addStars(stars, why);
    else this.game.addXp(stars);
  }
  stat(k, n = 1) {
    if (!this.together || this.host) this.game.stat(k, n);
  }

  // ---------- fin, resultados y revancha ----------
  results({ title, sub = '', lines = [], stars = 0, why = this.key, again = true, againLabel = null, grid = false }) {
    if (this.resultsOpen) return;
    this.resultsOpen = true;
    this.reward(stars, why);
    this.sfx(stars > 0 ? 'win' : 'lose');
    const g = this.game;
    let readyMe = false;
    this.readyPartner = false;
    const m = g.ui.modal({
      title,
      narrow: true,
      closable: false,
      render: (body) => {
        if (sub) body.appendChild(h('p', { class: 'center', style: { margin: '0 0 8px', fontSize: '18px' } }, sub));
        const box = grid ? body.appendChild(h('div', { class: 'res-grid' })) : body;
        for (const l of lines) box.appendChild(h('div', { class: 'row' }, h('div', { class: 'grow' }, l[0]), h('b', {}, String(l[1]))));
        if (stars) body.appendChild(h('p', { class: 'center', style: { fontSize: '24px', margin: '10px 0 4px' } }, `+${stars} ⭐`));
        const row = h('div', { class: 'menu-row', style: { marginTop: '10px' } });
        row.appendChild(h('button', { class: 'btn', onclick: () => {
          this.send({ t: 'bye' });
          m.close();
          this.finish();
        } }, 'Volver a la isla'));
        if (again) {
          const againBtn = h('button', { class: 'btn pink', onclick: () => {
            if (!this.together) {
              m.close();
              this.restart();
              return;
            }
            readyMe = true;
            againBtn.disabled = true;
            againBtn.textContent = `Esperando a ${this.partnerName}…`;
            this.send({ t: 'again' });
            this.tryAgain();
          } }, againLabel || (this.together ? '¡Revancha!' : 'Otra vez'));
          row.appendChild(againBtn);
        }
        body.appendChild(row);
      },
    });
    this.resultsModal = m;
    this.tryAgain = () => {
      if (readyMe && this.readyPartner && this.host) {
        const seed = Math.floor(Math.random() * 1e9);
        this.send({ t: 'restart', seed });
        m.close();
        this.restart(seed);
      }
    };
  }

  restart(seed = Math.floor(Math.random() * 1e9)) {
    const g = this.game;
    const Cls = this.constructor;
    const opts = { ...this.opts, seed };
    this.ended = true;
    g.startMode(Cls, opts);
  }

  askQuit() {
    const g = this.game;
    if (this.ended) return;
    g.ui.confirm(this.together ? '¿Salir del minijuego? Tu pareja también volverá a la isla.' : '¿Salir del minijuego?', { yes: 'Salir', no: 'Seguir jugando', title: 'Salir' }).then((ok) => {
      if (!ok || this.ended) return;
      this.send({ t: 'quit' });
      this.finish();
    });
  }

  finish(result = null) {
    if (this.ended) return;
    this.ended = true;
    this.game.endMode(result);
  }

  // Mensajes del otro teléfono.
  onRelay(from, d) {
    if (d.mg && d.mg !== this.key) return;
    if (this.partnerId && from !== this.partnerId) return;
    const meta = d.t === 'restart' || d.t === 'again' || d.t === 'quit' || d.t === 'bye';
    if (!meta && d.sd !== undefined && d.sd !== this.seed) return; // de una ronda anterior
    if (d.t === 'quit' || d.t === 'bye') {
      if (this.ended) return;
      if (d.t === 'quit') this.game.ui.toast(`${this.partnerName} salió del minijuego`, '', 2600);
      if (d.t === 'bye' && this.resultsOpen) {
        this.game.ui.toast(`${this.partnerName} volvió a la isla`, '', 2600);
        this.resultsModal?.close();
      }
      this.game.ui.closeAll();
      this.finish();
      return;
    }
    if (d.t === 'again') {
      this.readyPartner = true;
      this.tryAgain?.();
      return;
    }
    if (d.t === 'restart') {
      if (!this.host) {
        this.game.ui.closeAll();
        this.restart(d.seed);
      }
      return;
    }
    this.onMsg?.(d, from);
  }

  // Si la pareja se desconecta, se espera un ratito antes de cerrar.
  onLeft(id) {
    if (!this.together || id !== this.partnerId || this.ended) return;
    this.waitPartner = this.later(25000, () => {
      this.game.ui.closeAll();
      this.game.ui.toast(`Se perdió la conexión con ${this.partnerName}`, '', 3200);
      this.finish();
    });
    this.game.ui.toast(`${this.partnerName} perdió la señal… esperándola un momento 📶`, '', 4000);
  }
  onMembers(members) {
    if (!this.together || !this.waitPartner) return;
    const p = members.find((m) => m.id === this.partnerId);
    if (p && p.online !== false) {
      clearTimeout(this.waitPartner);
      this.waitPartner = null;
      this.game.ui.toast(`¡${this.partnerName} volvió! 💞`, 'mint', 2000);
    }
  }

  // ---------- ciclo ----------
  update(dt) {
    this.t += dt;
    if (!this.usesIsland) this.particles.update(dt); // la isla ya mueve sus partículas
    this.tick?.(dt);
  }

  dispose() {
    this.ended = true;
    for (const u of this.unsubs) u();
    this.unsubs = [];
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
    try {
      this.cleanup?.();
    } catch (e) {
      console.error(e);
    }
    this.layer.remove();
    if (this.usesIsland) {
      this.root.removeFromParent();
      disposeObject(this.root);
      this.root.clear();
    } else {
      this.particles.dispose();
      disposeObject(this.scene);
      this.scene.clear();
    }
    this.game.input.lookEnabled = true;
  }
}

// Cielo de fondo en degradado (barato: una textura de 2×256).
export function gradientBackground(top = '#9fd0ff', bottom = '#ffe3ee') {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Luces suaves por defecto.
export function softLights(scene, { sun = [6, 12, 8], intensity = 1.5 } = {}) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9c8e6, 1.45));
  const d = new THREE.DirectionalLight(0xfff4e6, intensity);
  d.position.set(...sun);
  scene.add(d);
  return d;
}
