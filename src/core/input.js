// Controles: joystick virtual (izquierda), arrastrar para mirar (derecha),
// toques y "swipes", y teclado/ratón para probar en computadora.
import { Emitter, h, clamp } from './util.js';

export class Input extends Emitter {
  constructor(root) {
    super();
    this.root = root;
    this.move = { x: 0, y: 0 };
    this.lookDX = 0;
    this.lookDY = 0;
    this.held = new Set();
    this.pressed = new Set();
    this.keys = new Set();
    this.joy = null; // {id, x0, y0}
    this.lookers = new Map(); // id -> {x, y, x0, y0, t0, moved}
    this.enabled = true;
    this.lookEnabled = true;
    this.joyRadius = 58;
    this.sens = 1;
    this.invertY = false;

    this.layer = h('div', { class: 'look-zone', style: { zIndex: 1 } });
    this.joyBase = h('div', { class: 'joy-base' }, (this.joyKnob = h('div', { class: 'joy-knob' })));
    this.joyBase.style.display = 'none';
    root.appendChild(this.layer);
    root.appendChild(this.joyBase);
    this.showJoyHint(true);

    const L = this.layer;
    L.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    L.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.reset());
    L.addEventListener('wheel', (e) => this.emit('wheel', Math.sign(e.deltaY)), { passive: true });
  }

  showJoyHint(on) {
    // base del joystick visible en reposo para que se entienda dónde está
    if (on && !this.joy) {
      const H = window.innerHeight;
      this.joyBase.style.display = 'block';
      this.joyBase.style.left = `${Math.max(100, window.innerWidth * 0.12)}px`;
      this.joyBase.style.top = `${H - 110}px`;
      this.joyBase.style.opacity = '0.45';
      this.joyKnob.style.transform = 'translate(0px,0px)';
    }
  }

  setJoyVisible(v) {
    this.joyVisible = v;
    if (!v) this.joyBase.style.display = 'none';
    else this.showJoyHint(true);
  }

  isJoyArea(x, y) {
    return this.joyVisible !== false && x < window.innerWidth * 0.42 && y > window.innerHeight * 0.32;
  }

  onDown(e) {
    if (!this.enabled) return;
    e.preventDefault();
    try {
      this.layer.setPointerCapture?.(e.pointerId);
    } catch {}
    const x = e.clientX, y = e.clientY;
    if (!this.joy && this.isJoyArea(x, y) && e.pointerType !== 'mouse') {
      this.joy = { id: e.pointerId, x0: x, y0: y };
      this.joyBase.style.display = 'block';
      this.joyBase.style.opacity = '1';
      this.joyBase.style.left = `${x}px`;
      this.joyBase.style.top = `${y}px`;
      this.joyKnob.style.transform = 'translate(0px,0px)';
      return;
    }
    this.lookers.set(e.pointerId, { x, y, x0: x, y0: y, t0: performance.now(), moved: 0, button: e.button });
    this.emit('pointerdown', { x, y, id: e.pointerId });
  }

  onMove(e) {
    if (this.joy && e.pointerId === this.joy.id) {
      e.preventDefault();
      let dx = e.clientX - this.joy.x0, dy = e.clientY - this.joy.y0;
      const len = Math.hypot(dx, dy);
      const R = this.joyRadius;
      if (len > R) {
        // la base sigue al dedo si se pasa del borde (más cómodo)
        const over = len - R;
        this.joy.x0 += (dx / len) * over;
        this.joy.y0 += (dy / len) * over;
        dx = e.clientX - this.joy.x0;
        dy = e.clientY - this.joy.y0;
        this.joyBase.style.left = `${this.joy.x0}px`;
        this.joyBase.style.top = `${this.joy.y0}px`;
      }
      this.move.x = clamp(dx / R, -1, 1);
      this.move.y = clamp(-dy / R, -1, 1);
      const m = Math.hypot(this.move.x, this.move.y);
      if (m < 0.12) {
        this.move.x = 0;
        this.move.y = 0;
      }
      this.joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
      return;
    }
    const l = this.lookers.get(e.pointerId);
    if (!l) return;
    e.preventDefault();
    const dx = e.clientX - l.x, dy = e.clientY - l.y;
    l.x = e.clientX;
    l.y = e.clientY;
    l.moved += Math.abs(dx) + Math.abs(dy);
    if (this.lookEnabled && !(e.pointerType === 'mouse' && e.buttons === 0)) {
      this.lookDX += dx * this.sens;
      this.lookDY += dy * this.sens * (this.invertY ? -1 : 1);
    }
    this.emit('drag', { x: l.x, y: l.y, dx, dy, id: e.pointerId });
  }

  onUp(e, cancel = false) {
    if (this.joy && e.pointerId === this.joy.id) {
      this.joy = null;
      this.move.x = 0;
      this.move.y = 0;
      this.showJoyHint(this.joyVisible !== false);
      return;
    }
    const l = this.lookers.get(e.pointerId);
    if (!l) return;
    this.lookers.delete(e.pointerId);
    if (cancel) return;
    const dt = performance.now() - l.t0;
    const tx = e.clientX - l.x0, ty = e.clientY - l.y0;
    const dist = Math.hypot(tx, ty);
    if (dt < 320 && l.moved < 14) {
      this.emit('tap', { x: e.clientX, y: e.clientY, button: l.button });
    } else if (dist > 28 && dt < 900) {
      this.emit('swipe', { x0: l.x0, y0: l.y0, x: e.clientX, y: e.clientY, dx: tx, dy: ty, dt, speed: dist / Math.max(dt, 16) });
    }
    this.emit('pointerup', { x: e.clientX, y: e.clientY });
  }

  onKey(e, down) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.code;
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    const map = { Space: 'jump', KeyE: 'act', KeyF: 'interact', KeyQ: 'alt', KeyR: 'alt2', KeyC: 'camera', Escape: 'menu', KeyT: 'emote' };
    if (map[k]) {
      if (down && !this.held.has(map[k])) this.press(map[k]);
      else if (!down) this.release(map[k]);
    }
    if (down && /^Digit[1-7]$/.test(k)) this.emit('slot', Number(k.slice(5)) - 1);
    if (!this.joy) {
      let x = 0, y = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      const len = Math.hypot(x, y) || 1;
      this.move.x = x / len;
      this.move.y = y / len;
    }
  }

  press(name) {
    if (!this.enabled) return;
    if (!this.held.has(name)) this.pressed.add(name);
    this.held.add(name);
    this.emit('press', name);
  }
  release(name) {
    this.held.delete(name);
    this.emit('release', name);
  }
  isDown(name) {
    return this.held.has(name);
  }
  wasPressed(name) {
    return this.pressed.has(name);
  }

  takeLook() {
    const d = { dx: this.lookDX, dy: this.lookDY };
    this.lookDX = 0;
    this.lookDY = 0;
    return d;
  }

  endFrame() {
    this.pressed.clear();
  }

  reset() {
    this.keys.clear();
    this.held.clear();
    this.pressed.clear();
    this.move.x = 0;
    this.move.y = 0;
    this.joy = null;
    this.lookers.clear();
    this.lookDX = this.lookDY = 0;
    this.showJoyHint(this.joyVisible !== false);
  }

  // Botón táctil que manda "press/release" de una acción.
  bindButton(el, name) {
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('on');
      this.press(name);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    };
    const up = (e) => {
      e.preventDefault();
      el.classList.remove('on');
      this.release(name);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', () => {
      if (this.held.has(name)) {
        el.classList.remove('on');
        this.release(name);
      }
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
