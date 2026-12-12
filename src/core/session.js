// Sesión de juego: modo solo (todo local) o en línea (sala con relé WebSocket).
// Se reconecta sola si se cae la señal o el teléfono cambia de wifi a datos.
import { Emitter } from './util.js';
import { applyOp, encodeWorld, decodeWorld } from '../../shared/state.js';
import { getBlock } from '../../shared/state.js';
import { idx } from '../../shared/worldgen.js';
import { PROTOCOL } from '../../shared/constants.js';

const BACKOFF = [300, 800, 1500, 2500, 4000, 5000];

export class Session extends Emitter {
  constructor() {
    super();
    this.mode = 'none';
    this.world = null;
    this.profile = null;
    this.myId = null;
    this.hostId = null;
    this.members = [];
    this.status = 'offline';
    this.code = null;
    this.epoch = null;
    this.seq = 0;
    this.outbox = [];
    this.pending = new Map();
    this.cid = 0;
    this.ws = null;
    this.clockOffset = 0;
    this.clockSamples = [];
    this.attempt = 0;
    this.lastPong = 0;
    this.joined = false; // ya estuvimos en esta sala (para reconectar)
    this.everConnected = false;
    this.closedByUser = false;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.connectStarted = 0;
    this._onVisible = () => {
      if (document.visibilityState === 'visible' && this.mode === 'online') this.kick();
    };
    this._onOnline = () => this.mode === 'online' && this.kick();
  }

  get isOnline() {
    return this.mode === 'online';
  }
  get connected() {
    return this.mode === 'solo' || (this.ws && this.ws.readyState === 1 && this.status === 'online');
  }
  isHost() {
    return this.mode !== 'online' || this.hostId === this.myId;
  }
  now() {
    return Date.now() + (this.mode === 'online' ? this.clockOffset : 0);
  }
  partner() {
    return this.members.find((m) => m.id !== this.myId) || null;
  }
  partnerOnline() {
    const p = this.partner();
    return !!(p && p.online);
  }

  startSolo(world, profile) {
    this.stop();
    this.mode = 'solo';
    this.world = world;
    this.profile = profile;
    this.myId = profile.clientId;
    this.hostId = this.myId;
    this.members = [{ id: this.myId, name: profile.name, look: profile.look, online: true }];
    this.setStatus('solo');
  }

  startOnline({ create, code, world, profile }) {
    this.stop();
    this.mode = 'online';
    this.world = world;
    this.profile = profile;
    this.myId = profile.clientId;
    this.hostId = null;
    this.members = [];
    this.code = create ? null : String(code || '').toUpperCase();
    this.epoch = profile.lastRoom && profile.lastRoom.code === this.code ? profile.lastRoom.epoch : null;
    this.seq = profile.lastRoom && profile.lastRoom.code === this.code ? profile.lastRoom.seq || 0 : 0;
    this.joined = !create && !!(profile.lastRoom && profile.lastRoom.code === this.code);
    this.wantCreate = !!create;
    this.closedByUser = false;
    this.everConnected = false;
    this.attempt = 0;
    window.addEventListener('visibilitychange', this._onVisible);
    window.addEventListener('online', this._onOnline);
    this.connect();
  }

  stop() {
    this.closedByUser = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.reconnectTimer);
    window.removeEventListener('visibilitychange', this._onVisible);
    window.removeEventListener('online', this._onOnline);
    if (this.ws) {
      try {
        if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'leave' }));
        this.ws.close();
      } catch {}
    }
    this.ws = null;
    this.mode = 'none';
    this.outbox = [];
    this.pending.clear();
  }

  setStatus(s) {
    if (this.status === s) return;
    this.status = s;
    this.emit('status', s);
  }

  url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  kick() {
    // reconectar ya (al volver a la app o recuperar red)
    if (this.ws && this.ws.readyState === 1 && Date.now() - this.lastPong < 5000) return;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.attempt = 0;
    this.connect();
  }

  connect() {
    if (this.closedByUser && this.mode !== 'online') return;
    this.closedByUser = false;
    clearTimeout(this.reconnectTimer);
    this.connectStarted = Date.now();
    this.setStatus(this.everConnected ? 'reconnecting' : 'connecting');
    // despierta al servidor por HTTP también (algunos hostings lo prefieren)
    fetch('/health', { cache: 'no-store' }).catch(() => {});
    const wakeTimer = setTimeout(() => {
      if (this.status === 'connecting' || this.status === 'reconnecting') this.setStatus('waking');
    }, 2500);
    let ws;
    try {
      ws = new WebSocket(this.url());
    } catch {
      clearTimeout(wakeTimer);
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      clearTimeout(wakeTimer);
      if (this.ws !== ws) return;
      this.attempt = 0;
      this.lastPong = Date.now();
      this.sendHello();
      clearInterval(this.pingTimer);
      this.ping();
      this.pingTimer = setInterval(() => this.ping(), 2000);
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this.handle(msg);
    };
    ws.onclose = () => {
      clearTimeout(wakeTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.pingTimer);
      if (this.mode === 'online' && !this.closedByUser) this.scheduleReconnect();
    };
    ws.onerror = () => {};
  }

  scheduleReconnect() {
    if (this.mode !== 'online') return;
    const waited = Date.now() - this.connectStarted;
    this.setStatus(!this.everConnected || waited > 4000 ? 'waking' : 'reconnecting');
    const delay = BACKOFF[Math.min(this.attempt, BACKOFF.length - 1)];
    this.attempt++;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  ping() {
    if (!this.ws || this.ws.readyState !== 1) return;
    if (Date.now() - this.lastPong > 8000) {
      // conexión zombi: la cerramos para reconectar
      try {
        this.ws.close();
      } catch {}
      return;
    }
    this.raw({ t: 'ping', c: Date.now() });
  }

  raw(msg) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  sendHello() {
    const profile = { name: this.profile.name, look: this.profile.look, pet: this.profile.pet };
    if (this.wantCreate && !this.code) {
      this.raw({ t: 'create', proto: PROTOCOL, clientId: this.myId, profile, world: encodeWorld(this.world) });
    } else {
      this.raw({
        t: 'join',
        proto: PROTOCOL,
        code: this.code,
        clientId: this.myId,
        profile,
        rejoin: this.joined,
        lastSeq: this.joined ? this.seq : undefined,
        epoch: this.joined ? this.epoch : undefined,
        updatedAt: this.joined ? undefined : this.world.updatedAt,
      });
    }
  }

  flushOutbox() {
    const box = this.outbox;
    this.outbox = [];
    for (const m of box) this.raw(m);
  }

  rememberRoom() {
    this.profile.lastRoom = { code: this.code, epoch: this.epoch, seq: this.seq };
    this.emit('roomSaved');
  }

  handle(msg) {
    switch (msg.t) {
      case 'pong': {
        const now = Date.now();
        this.lastPong = now;
        const rtt = now - msg.c;
        this.clockSamples.push({ rtt, off: msg.s + rtt / 2 - now });
        if (this.clockSamples.length > 10) this.clockSamples.shift();
        const best = [...this.clockSamples].sort((a, b) => a.rtt - b.rtt)[0];
        this.clockOffset = best.off;
        this.rtt = rtt;
        break;
      }
      case 'room': {
        this.code = msg.code;
        if (this.epoch && this.epoch !== msg.epoch) this.seq = 0;
        this.epoch = msg.epoch;
        this.myId = msg.you;
        this.hostId = msg.host;
        this.members = msg.members || [];
        this.joined = true;
        this.wantCreate = false;
        this.everConnected = true;
        this.setStatus('online');
        this.rememberRoom();
        this.emit('room', msg);
        this.emit('members', this.members, this.hostId);
        break;
      }
      case 'members':
        this.members = msg.members || [];
        this.hostId = msg.host;
        this.emit('members', this.members, this.hostId);
        break;
      case 'needUpload':
        this.raw({ t: 'upload', world: encodeWorld(this.world) });
        break;
      case 'snap': {
        let w;
        try {
          w = decodeWorld(msg.world);
        } catch {
          break;
        }
        const old = this.world;
        this.world = w;
        this.seq = msg.seq;
        this.pending.clear();
        this.emit('snap', w, old);
        this.rememberRoom();
        this.flushOutbox();
        this.emit('synced');
        break;
      }
      case 'ops': {
        for (const e of msg.list || []) this.applyRemote(e);
        this.seq = Math.max(this.seq, msg.seq || 0);
        this.rememberRoom();
        this.flushOutbox();
        this.emit('synced');
        break;
      }
      case 'op':
        this.applyRemote(msg);
        break;
      case 'opReject': {
        const p = this.pending.get(msg.cid);
        if (p) {
          this.pending.delete(msg.cid);
          const { x, y, z } = p.op;
          const revert = { t: 'b', x, y, z, id: p.prev, r: p.prevR, nostat: true };
          if (applyOp(this.world, revert, Date.now())) this.emit('op', revert, true, Date.now());
        }
        break;
      }
      case 'st':
        this.emit('st', msg.from, msg);
        break;
      case 'rl':
        this.emit('rl', msg.from, msg.d);
        break;
      case 'left':
        this.emit('left', msg.id);
        break;
      case 'err':
        this.emit('error', msg);
        if (msg.code === 'noRoom' || msg.code === 'full') {
          this.closedByUser = true;
          this.mode = 'none';
          try {
            this.ws.close();
          } catch {}
        }
        break;
      default:
        break;
    }
  }

  applyRemote(e) {
    if (e.seq && e.seq <= this.seq) return; // ya aplicado
    if (e.seq) this.seq = e.seq;
    const mine = e.from === this.myId;
    if (mine && e.cid != null) this.pending.delete(e.cid);
    const changed = applyOp(this.world, e.op, e.ts || Date.now());
    if (changed) this.emit('op', e.op, mine, e.ts);
    if (this.seq % 20 === 0) this.rememberRoom();
  }

  // Cambia la isla compartida.
  sendOp(op) {
    if (this.mode !== 'online') {
      const ts = Date.now();
      if (applyOp(this.world, op, ts)) {
        this.emit('op', op, true, ts);
        return true;
      }
      return false;
    }
    const cid = ++this.cid;
    if (op.t === 'b') {
      // bloques: se ven al instante (optimista) y el servidor confirma
      const prev = getBlock(this.world, op.x, op.y, op.z);
      const prevR = this.world.meta[idx(op.x, op.y, op.z)] || 0;
      if (applyOp(this.world, op, Date.now())) {
        this.pending.set(cid, { op, prev, prevR });
        this.emit('op', op, true, Date.now());
      } else return false;
    }
    const msg = { t: 'op', op, cid };
    if (!(this.ws && this.ws.readyState === 1 && this.status === 'online' && this.raw(msg))) this.outbox.push(msg);
    return true;
  }

  sendState(st) {
    if (this.mode !== 'online' || this.status !== 'online') return;
    this.raw({ t: 'st', ...st });
  }

  relay(d, opts = {}) {
    if (this.mode !== 'online') return;
    this.raw({ t: 'rl', d, keep: opts.keep, clearKeep: opts.clearKeep });
  }

  updateProfile() {
    if (this.mode !== 'online') return;
    this.raw({ t: 'profile', profile: { name: this.profile.name, look: this.profile.look, pet: this.profile.pet } });
  }
}
