// Sonido 100% sintetizado con Web Audio: efectos tiernos y música generativa.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI -> Hz

const THEMES = {
  day: { bpm: 84, root: 65, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]], scale: [0, 2, 4, 7, 9], lead: 'pluck', density: 0.55, pad: 0.07, bass: 0.09, oct: 12 },
  night: { bpm: 66, root: 62, chords: [[0, 4, 7, 11], [-5, -1, 2, 7], [-3, 0, 4, 9], [-7, -3, 0, 4]], scale: [0, 2, 4, 7, 9], lead: 'box', density: 0.35, pad: 0.06, bass: 0.06, oct: 24 },
  padel: { bpm: 116, root: 67, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], scale: [0, 2, 4, 7, 9, 12], lead: 'pluck', density: 0.75, pad: 0.04, bass: 0.11, oct: 12, drums: true },
  asado: { bpm: 126, root: 64, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]], scale: [0, 2, 4, 5, 7, 9], lead: 'marimba', density: 0.8, pad: 0.03, bass: 0.12, oct: 12, drums: true },
  defense: { bpm: 104, root: 62, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], scale: [0, 3, 5, 7, 10], lead: 'pluck', density: 0.6, pad: 0.05, bass: 0.12, oct: 12, drums: true },
  hide: { bpm: 96, root: 60, chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], scale: [0, 3, 5, 7, 10], lead: 'pizz', density: 0.5, pad: 0.03, bass: 0.1, oct: 12 },
  expedition: { bpm: 92, root: 69, chords: [[0, 4, 7, 11], [2, 5, 9, 12], [-3, 0, 4, 7], [-5, -1, 2, 7]], scale: [0, 2, 4, 7, 9, 11], lead: 'box', density: 0.5, pad: 0.06, bass: 0.08, oct: 12 },
  karts: { bpm: 138, root: 67, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], scale: [0, 2, 4, 7, 9, 12], lead: 'pluck', density: 0.8, pad: 0.04, bass: 0.12, oct: 12, drums: true },
  menu: { bpm: 76, root: 65, chords: [[0, 4, 7, 11], [-7, -3, 0, 4], [-3, 0, 4, 7], [-5, -1, 2, 7]], scale: [0, 2, 4, 7, 9], lead: 'box', density: 0.4, pad: 0.07, bass: 0.05, oct: 12 },
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.5;
    this.sfxVol = 0.8;
    this.theme = null;
    this.nextTime = 0;
    this.step = 0;
    this.loops = new Map();
    this.unlocked = false;
    const unlock = () => {
      this.unlock();
      if (this.unlocked) {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('touchend', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchend', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') this.ctx.suspend().catch(() => {});
      else this.ctx.resume().catch(() => {});
    });
  }

  unlock() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {}
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 4;
      this.master.connect(this.comp).connect(c.destination);
      this.musicGain = c.createGain();
      this.musicGain.gain.value = this.musicVol * 0.6;
      this.sfxGain = c.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      // eco suave para dar calidez
      this.delay = c.createDelay(1);
      this.delay.delayTime.value = 0.32;
      this.fb = c.createGain();
      this.fb.gain.value = 0.28;
      this.wet = c.createGain();
      this.wet.gain.value = 0.22;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      this.delay.connect(lp).connect(this.fb).connect(this.delay);
      this.delay.connect(this.wet).connect(this.master);
      this.musicGain.connect(this.master);
      this.musicGain.connect(this.delay);
      this.sfxGain.connect(this.master);
      this.noiseBuf = this.makeNoise();
      this.scheduler = setInterval(() => this.tick(), 90);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.unlocked = this.ctx.state === 'running' || this.unlocked;
    // iOS: un sonido vacío para terminar de desbloquear
    try {
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.connect(this.ctx.destination);
      s.start(0);
    } catch {}
  }

  makeNoise() {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(music * 0.6, this.ctx.currentTime, 0.1);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
  }

  // ---------- instrumentos básicos ----------
  tone(freq, t, dur, { type = 'sine', vol = 0.2, attack = 0.005, release = null, dest = null, detune = 0, slideTo = null, filter = null } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (detune) o.detune.value = detune;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const rel = release ?? dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + rel);
    let node = o.connect(g);
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.frequency.value = filter.freq || 1200;
      f.Q.value = filter.q || 0.7;
      node = g.connect(f);
      f.connect(dest || this.sfxGain);
    } else g.connect(dest || this.sfxGain);
    o.start(t);
    o.stop(t + attack + rel + 0.05);
    return node;
  }

  noise(t, dur, { vol = 0.2, freq = 1500, q = 1, type = 'bandpass', attack = 0.003, dest = null, slideTo = null } = {}) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest || this.sfxGain);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  // ---------- efectos ----------
  sfx(name, opt = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.sfxVol <= 0) return;
    const t = this.ctx.currentTime + 0.005;
    const v = opt.vol ?? 1;
    const p = opt.pitch ?? 1;
    switch (name) {
      case 'pop':
        this.tone(520 * p, t, 0.09, { type: 'sine', vol: 0.25 * v, slideTo: 900 * p });
        this.tone(1300 * p, t + 0.02, 0.05, { type: 'triangle', vol: 0.06 * v });
        break;
      case 'break':
        this.noise(t, 0.12, { vol: 0.35 * v, freq: 900 * p, q: 0.8 });
        this.tone(180 * p, t, 0.1, { type: 'triangle', vol: 0.2 * v, slideTo: 90 });
        break;
      case 'step':
        this.noise(t, 0.05, { vol: 0.05 * v, freq: 600 * p, q: 1.5 });
        break;
      case 'jump':
        this.tone(330 * p, t, 0.14, { type: 'sine', vol: 0.18 * v, slideTo: 620 * p });
        break;
      case 'land':
        this.tone(160, t, 0.08, { type: 'sine', vol: 0.14 * v, slideTo: 90 });
        break;
      case 'coin':
      case 'star':
        this.tone(988 * p, t, 0.1, { type: 'triangle', vol: 0.16 * v });
        this.tone(1319 * p, t + 0.08, 0.25, { type: 'triangle', vol: 0.16 * v });
        this.tone(2637 * p, t + 0.08, 0.15, { type: 'sine', vol: 0.04 * v });
        break;
      case 'ui':
        this.tone(700, t, 0.05, { type: 'sine', vol: 0.12 * v, slideTo: 900 });
        break;
      case 'open':
        this.tone(500, t, 0.08, { type: 'sine', vol: 0.12 * v, slideTo: 800 });
        this.tone(800, t + 0.06, 0.1, { type: 'sine', vol: 0.1 * v, slideTo: 1100 });
        break;
      case 'close':
        this.tone(800, t, 0.08, { type: 'sine', vol: 0.1 * v, slideTo: 500 });
        break;
      case 'error':
        this.tone(330, t, 0.12, { type: 'triangle', vol: 0.14 * v });
        this.tone(262, t + 0.1, 0.18, { type: 'triangle', vol: 0.14 * v });
        break;
      case 'hit':
        this.noise(t, 0.06, { vol: 0.4 * v, freq: 2500 * p, q: 0.7 });
        this.tone(420 * p, t, 0.07, { type: 'square', vol: 0.06 * v, slideTo: 260, filter: { freq: 1800 } });
        break;
      case 'bounce':
        this.tone(240 * p, t, 0.06, { type: 'sine', vol: 0.2 * v, slideTo: 150 });
        break;
      case 'glass':
        this.tone(1200 * p, t, 0.18, { type: 'triangle', vol: 0.08 * v });
        this.noise(t, 0.08, { vol: 0.15 * v, freq: 3200, q: 2 });
        break;
      case 'net':
        this.noise(t, 0.15, { vol: 0.15 * v, freq: 500, q: 0.5 });
        break;
      case 'whistle':
        this.tone(1800, t, 0.12, { type: 'sine', vol: 0.12 * v });
        this.tone(1800, t + 0.16, 0.25, { type: 'sine', vol: 0.12 * v, slideTo: 2000 });
        break;
      case 'flip':
        this.noise(t, 0.12, { vol: 0.18 * v, freq: 3000, q: 0.6, slideTo: 1500 });
        this.tone(600, t, 0.08, { type: 'sine', vol: 0.08 * v, slideTo: 900 });
        break;
      case 'sizzle':
        this.noise(t, 0.4, { vol: 0.12 * v, freq: 5000, q: 0.4, type: 'highpass' });
        break;
      case 'burn':
        this.noise(t, 0.5, { vol: 0.2 * v, freq: 400, q: 0.6, slideTo: 200 });
        this.tone(200, t, 0.3, { type: 'sawtooth', vol: 0.04 * v, slideTo: 120, filter: { freq: 600 } });
        break;
      case 'ding':
        this.tone(1568, t, 0.5, { type: 'sine', vol: 0.15 * v });
        this.tone(2093, t + 0.05, 0.5, { type: 'sine', vol: 0.08 * v });
        break;
      case 'bubble':
        this.tone(300 * p, t, 0.12, { type: 'sine', vol: 0.18 * v, slideTo: 1200 * p });
        break;
      case 'shoot':
        this.tone(700 * p, t, 0.1, { type: 'triangle', vol: 0.12 * v, slideTo: 400 * p });
        this.noise(t, 0.06, { vol: 0.08 * v, freq: 2000, q: 1 });
        break;
      case 'poof':
        this.noise(t, 0.3, { vol: 0.22 * v, freq: 1200, q: 0.5, slideTo: 3500 });
        this.tone(900, t + 0.05, 0.2, { type: 'sine', vol: 0.08 * v, slideTo: 1800 });
        break;
      case 'sparkle':
        for (let i = 0; i < 4; i++) this.tone(1500 + i * 400 + Math.random() * 200, t + i * 0.05, 0.15, { type: 'sine', vol: 0.06 * v });
        break;
      case 'dizzy':
        this.tone(600, t, 0.5, { type: 'sine', vol: 0.12 * v, slideTo: 300 });
        this.tone(640, t, 0.5, { type: 'sine', vol: 0.08 * v, slideTo: 320 });
        break;
      case 'revive':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.07, 0.2, { type: 'triangle', vol: 0.12 * v }));
        break;
      case 'grunt':
        this.tone(180 * p, t, 0.18, { type: 'sawtooth', vol: 0.05 * v, slideTo: 120 * p, filter: { freq: 700 } });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.09, 0.3, { type: 'triangle', vol: 0.13 * v }));
        break;
      case 'lose':
        [523, 466, 415, 392].forEach((f, i) => this.tone(f, t + i * 0.14, 0.3, { type: 'triangle', vol: 0.12 * v }));
        break;
      case 'levelup':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.08, 0.25, { type: 'triangle', vol: 0.12 * v }));
        break;
      case 'shutter':
        this.noise(t, 0.04, { vol: 0.3 * v, freq: 4000, q: 0.8 });
        this.noise(t + 0.08, 0.05, { vol: 0.25 * v, freq: 3000, q: 0.8 });
        break;
      case 'fanfare':
        [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => this.tone(NOTE(72 + n), t + i * 0.11, i === 6 ? 0.7 : 0.18, { type: 'triangle', vol: 0.11 * v }));
        [60, 64, 67].forEach((n) => this.tone(NOTE(n), t + 0.66, 0.8, { type: 'sine', vol: 0.06 * v, attack: 0.04 }));
        break;
      case 'kiss':
        this.tone(520, t, 0.12, { type: 'sine', vol: 0.1 * v, slideTo: 1150 });
        [523, 659, 784].forEach((f, i) => this.tone(f, t + 0.16 + i * 0.1, 0.7, { type: 'sine', vol: 0.09 * v, attack: 0.06 }));
        this.tone(1568, t + 0.45, 0.5, { type: 'sine', vol: 0.04 * v });
        break;
      case 'hug':
        this.tone(392, t, 0.4, { type: 'sine', vol: 0.12 * v, attack: 0.05 });
        this.tone(494, t + 0.12, 0.4, { type: 'sine', vol: 0.12 * v, attack: 0.05 });
        this.tone(587, t + 0.24, 0.6, { type: 'sine', vol: 0.12 * v, attack: 0.05 });
        break;
      case 'highfive':
        this.noise(t, 0.05, { vol: 0.4 * v, freq: 1800, q: 0.6 });
        this.tone(880, t + 0.04, 0.2, { type: 'triangle', vol: 0.12 * v });
        this.tone(1320, t + 0.1, 0.25, { type: 'triangle', vol: 0.12 * v });
        break;
      case 'giggle':
        for (let i = 0; i < 4; i++) this.tone(700 + (i % 2) * 150, t + i * 0.09, 0.07, { type: 'sine', vol: 0.08 * v, slideTo: 900 });
        break;
      case 'squeak':
        // "¡pii-pii!" de juguete
        this.tone(1250 * p, t, 0.08, { type: 'sine', vol: 0.2 * v, slideTo: 1700 * p });
        this.tone(1300 * p, t + 0.13, 0.1, { type: 'sine', vol: 0.2 * v, slideTo: 1900 * p });
        break;
      case 'beep':
        this.tone(1560 * p, t, 0.06, { type: 'square', vol: 0.05 * v });
        break;
      case 'bell':
        this.tone(880, t, 1.2, { type: 'sine', vol: 0.15 * v });
        this.tone(1760 * 1.002, t, 0.8, { type: 'sine', vol: 0.05 * v });
        this.tone(2637, t, 0.4, { type: 'sine', vol: 0.03 * v });
        break;
      case 'portal':
        this.tone(200, t, 0.8, { type: 'sine', vol: 0.15 * v, slideTo: 900 });
        this.tone(300, t + 0.1, 0.8, { type: 'triangle', vol: 0.06 * v, slideTo: 1400 });
        break;
      case 'chest':
        this.tone(392, t, 0.1, { type: 'triangle', vol: 0.12 * v });
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, t + 0.12 + i * 0.06, 0.3, { type: 'sine', vol: 0.1 * v }));
        break;
      case 'camera':
        this.tone(1200, t, 0.05, { type: 'square', vol: 0.04 * v, filter: { freq: 2000 } });
        break;
      case 'alert':
        this.tone(988, t, 0.12, { type: 'triangle', vol: 0.12 * v });
        this.tone(988, t + 0.18, 0.12, { type: 'triangle', vol: 0.12 * v });
        break;
      case 'splash':
        this.noise(t, 0.3, { vol: 0.2 * v, freq: 900, q: 0.5, slideTo: 300 });
        break;
      default:
        break;
    }
  }

  // Sonidos continuos (dron, parrilla, cascada)
  loop(name, on, vol = 1) {
    if (!this.ctx) return;
    const cur = this.loops.get(name);
    if (on && !cur) {
      const c = this.ctx;
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const f = c.createBiquadFilter();
      const g = c.createGain();
      g.gain.value = 0.0001;
      if (name === 'grill') {
        f.type = 'highpass';
        f.frequency.value = 4000;
      } else if (name === 'water') {
        f.type = 'lowpass';
        f.frequency.value = 900;
      } else {
        f.type = 'bandpass';
        f.frequency.value = 300;
        f.Q.value = 2;
      }
      s.connect(f).connect(g).connect(this.sfxGain);
      s.start();
      this.loops.set(name, { s, g, base: name === 'grill' ? 0.06 : name === 'water' ? 0.12 : 0.08 });
      g.gain.setTargetAtTime(this.loops.get(name).base * vol, c.currentTime, 0.2);
    } else if (on && cur) {
      cur.g.gain.setTargetAtTime(cur.base * vol, this.ctx.currentTime, 0.2);
    } else if (!on && cur) {
      cur.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      const s = cur.s;
      setTimeout(() => {
        try {
          s.stop();
        } catch {}
      }, 600);
      this.loops.delete(name);
    }
  }

  // ---------- música ----------
  music(theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.3;
  }

  tick() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.theme) return;
    const th = THEMES[this.theme];
    if (!th) return;
    const c = this.ctx;
    if (this.nextTime < c.currentTime) this.nextTime = c.currentTime + 0.05;
    const stepDur = 60 / th.bpm / 2; // corcheas
    while (this.nextTime < c.currentTime + 0.4) {
      this.playStep(th, this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  playStep(th, step, t, sd) {
    if (this.musicVol <= 0.001) return;
    const bar = Math.floor(step / 8);
    const chord = th.chords[bar % th.chords.length];
    const inBar = step % 8;
    const dest = this.musicGain;
    const root = th.root;
    // pad
    if (inBar === 0) {
      for (const n of chord) {
        this.tone(NOTE(root + n - 12), t, sd * 8, { type: 'triangle', vol: th.pad, attack: 0.4, release: sd * 7.5, dest, detune: (Math.random() - 0.5) * 8 });
      }
    }
    // bajo
    if (inBar === 0 || inBar === 4 || (th.drums && inBar === 6)) {
      const bn = inBar === 6 ? chord[1] : chord[0];
      this.tone(NOTE(root + bn - 24), t, sd * 1.8, { type: 'sine', vol: th.bass, attack: 0.01, dest });
    }
    // percusión suave
    if (th.drums) {
      if (inBar % 4 === 0) this.tone(110, t, 0.12, { type: 'sine', vol: 0.12, slideTo: 50, dest });
      if (inBar % 4 === 2) this.noise(t, 0.06, { vol: 0.05, freq: 6000, q: 0.6, type: 'highpass', dest });
      if (inBar === 4) this.noise(t, 0.1, { vol: 0.06, freq: 1800, q: 0.7, dest });
    }
    // melodía (paseo aleatorio por la escala)
    const seedR = Math.sin(step * 12.9898 + bar * 78.233) * 43758.5453;
    const r = seedR - Math.floor(seedR);
    if (r < th.density && (inBar % 2 === 0 || r < th.density * 0.4)) {
      this.melIdx = this.melIdx ?? 2;
      this.melIdx += Math.floor(r * 100) % 3 - 1;
      if (this.melIdx < 0) this.melIdx = 1;
      if (this.melIdx >= th.scale.length * 2) this.melIdx = th.scale.length * 2 - 2;
      const deg = this.melIdx % th.scale.length;
      const octv = Math.floor(this.melIdx / th.scale.length) * 12;
      let n = root + th.oct + th.scale[deg] + octv - 12;
      if (inBar === 0) n = root + th.oct + chord[(step >> 3) % chord.length] - 12 + 12;
      this.instrument(th.lead, NOTE(n), t, sd, dest);
    }
  }

  instrument(kind, f, t, sd, dest) {
    switch (kind) {
      case 'box':
        this.tone(f, t, sd * 3, { type: 'sine', vol: 0.07, attack: 0.003, dest });
        this.tone(f * 2, t, sd * 1.5, { type: 'sine', vol: 0.02, attack: 0.003, dest });
        break;
      case 'marimba':
        this.tone(f, t, sd * 1.5, { type: 'sine', vol: 0.09, attack: 0.002, dest });
        this.tone(f * 4, t, sd * 0.3, { type: 'sine', vol: 0.015, attack: 0.002, dest });
        break;
      case 'pizz':
        this.tone(f, t, sd * 0.9, { type: 'triangle', vol: 0.08, attack: 0.002, dest, filter: { freq: 1500 } });
        break;
      default:
        this.tone(f, t, sd * 2, { type: 'triangle', vol: 0.07, attack: 0.003, dest });
        break;
    }
  }

  // Melodía especial (original) para un momento muy especial.
  playHeartMelody() {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + 0.1;
    const q = 0.36;
    // [nota MIDI, duración en negras]
    const mel = [
      [76, 1], [79, 1], [84, 2], [83, 1], [81, 1], [79, 2],
      [77, 1], [79, 1], [81, 1], [84, 1], [79, 3], [0, 1],
      [76, 1], [77, 1], [79, 2], [81, 1], [83, 1], [84, 4],
    ];
    let t = t0;
    const dest = this.sfxGain;
    for (const [n, d] of mel) {
      if (n) {
        this.tone(NOTE(n), t, q * d * 1.6, { type: 'sine', vol: 0.16, attack: 0.004, dest });
        this.tone(NOTE(n + 12), t, q * d * 0.8, { type: 'sine', vol: 0.03, attack: 0.004, dest });
      }
      t += q * d;
    }
    // acordes suaves debajo
    const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67]];
    chords.forEach((ch, i) => ch.forEach((n) => this.tone(NOTE(n), t0 + i * q * 4, q * 4.2, { type: 'triangle', vol: 0.045, attack: 0.3, dest })));
    return (t - t0) * 1000;
  }
}
