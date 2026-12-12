// Salas privadas: el servidor guarda la isla en memoria mientras la sala existe,
// ordena las operaciones (bloques, estrellitas...) y retransmite lo demás.
// No escribe nada en disco: el guardado real vive en los teléfonos.
import { MAX_PLAYERS, ROOM_ALPHABET, ROOM_CODE_LEN, PROTOCOL } from '../shared/constants.js';
import { decodeWorld, encodeWorld, applyOp } from '../shared/state.js';

const OP_LOG_MAX = 400;
const HOST_GRACE_MS = 15000;
const MEMBER_TTL_MS = 20 * 60 * 1000;
const ROOM_TTL_MS = 45 * 60 * 1000;

export class RoomManager {
  constructor(log = () => {}) {
    this.rooms = new Map();
    this.log = log;
    setInterval(() => this.sweep(), 30000).unref?.();
  }

  newCode() {
    for (let tries = 0; tries < 1000; tries++) {
      let c = '';
      for (let i = 0; i < ROOM_CODE_LEN; i++) c += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
    throw new Error('sin códigos libres');
  }

  sweep() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      for (const [id, m] of room.members) {
        if (!m.ws && now - m.lastSeen > MEMBER_TTL_MS) room.members.delete(id);
      }
      const anyOnline = [...room.members.values()].some((m) => m.ws);
      if (!anyOnline && now - room.lastActive > ROOM_TTL_MS) {
        this.rooms.delete(code);
        this.log(`sala ${code} cerrada por inactividad`);
      }
      room.checkHost();
    }
  }

  get(code) {
    return this.rooms.get(String(code || '').toUpperCase());
  }

  create(code) {
    const room = new Room(code, this);
    this.rooms.set(code, room);
    return room;
  }
}

class Room {
  constructor(code, mgr) {
    this.code = code;
    this.mgr = mgr;
    this.members = new Map(); // clientId -> {id, name, look, ws, lastSeen, joinedAt, st}
    this.world = null;
    this.seq = 0;
    this.log = []; // [{seq, op, from, cid}]
    this.hostId = null;
    this.hostOfflineSince = 0;
    this.lastActive = Date.now();
    this.mg = null; // último estado anunciado de minijuego (para quien reconecta)
    this.epoch = Math.random().toString(36).slice(2, 10); // cambia si la sala se recrea
  }

  online() {
    return [...this.members.values()].filter((m) => m.ws);
  }

  memberList() {
    return [...this.members.values()].map((m) => ({ id: m.id, name: m.name, look: m.look, pet: m.pet, online: !!m.ws }));
  }

  send(m, msg) {
    if (m.ws && m.ws.readyState === 1) {
      try {
        m.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
      } catch {}
    }
  }

  broadcast(msg, exceptId = null) {
    const s = JSON.stringify(msg);
    for (const m of this.members.values()) if (m.id !== exceptId) this.send(m, s);
  }

  checkHost() {
    const host = this.members.get(this.hostId);
    const now = Date.now();
    if (host && host.ws) {
      this.hostOfflineSince = 0;
      return;
    }
    if (host && !host.ws) {
      if (!this.hostOfflineSince) this.hostOfflineSince = now;
      if (now - this.hostOfflineSince < HOST_GRACE_MS) return;
    }
    const next = this.online().sort((a, b) => a.joinedAt - b.joinedAt)[0];
    const newHost = next ? next.id : host ? host.id : null;
    if (newHost !== this.hostId) {
      this.hostId = newHost;
      this.hostOfflineSince = 0;
      this.broadcastMembers();
    }
  }

  broadcastMembers() {
    this.broadcast({ t: 'members', members: this.memberList(), host: this.hostId });
  }

  snapshotMsg() {
    return { t: 'snap', world: encodeWorld(this.world), seq: this.seq };
  }

  setWorld(encoded) {
    this.world = decodeWorld(encoded);
    this.seq += 1;
    this.log = [];
  }

  addMember(ws, msg) {
    const id = String(msg.clientId || '').slice(0, 40);
    let m = this.members.get(id);
    if (!m) {
      if (this.members.size >= MAX_PLAYERS) {
        // si hay alguien que lleva mucho desconectado, se libera su lugar
        const stale = [...this.members.values()].find((x) => !x.ws && Date.now() - x.lastSeen > 60000);
        if (stale) this.members.delete(stale.id);
        else return null;
      }
      m = { id, joinedAt: Date.now(), st: null };
      this.members.set(id, m);
    }
    if (m.ws && m.ws !== ws) {
      try { m.ws.close(4000, 'otra conexión'); } catch {}
    }
    m.ws = ws;
    m.name = String(msg.profile?.name || 'Jugador').slice(0, 24);
    m.look = msg.profile?.look && typeof msg.profile.look === 'object' ? msg.profile.look : {};
    m.pet = msg.profile?.pet && typeof msg.profile.pet === 'object' ? msg.profile.pet : null;
    m.lastSeen = Date.now();
    if (!this.hostId || !this.members.has(this.hostId)) this.hostId = id;
    this.checkHost();
    return m;
  }

  removeSocket(ws) {
    for (const m of this.members.values()) {
      if (m.ws === ws) {
        m.ws = null;
        m.lastSeen = Date.now();
        this.broadcast({ t: 'left', id: m.id });
        this.broadcastMembers();
      }
    }
    this.lastActive = Date.now();
    this.checkHost();
  }

  welcome(m) {
    this.send(m, { t: 'room', code: this.code, epoch: this.epoch, you: m.id, host: this.hostId, members: this.memberList(), proto: PROTOCOL });
    // estados conocidos de los demás
    for (const o of this.members.values()) if (o.id !== m.id && o.st) this.send(m, { t: 'st', from: o.id, ...o.st });
    if (this.mg) this.send(m, { t: 'rl', from: this.mg.from, d: this.mg.d });
  }

  // Envía a "m" lo que le falte de la isla.
  syncTo(m, lastSeq, theirUpdatedAt, epoch) {
    if (!this.world) {
      this.send(m, { t: 'needUpload' });
      return;
    }
    if (Number.isFinite(theirUpdatedAt) && theirUpdatedAt > this.world.updatedAt) {
      // su copia es más reciente: que la suba
      this.send(m, { t: 'needUpload' });
      return;
    }
    if (epoch === this.epoch && Number.isInteger(lastSeq) && lastSeq <= this.seq) {
      const first = this.log.length ? this.log[0].seq : this.seq + 1;
      if (lastSeq === this.seq) {
        this.send(m, { t: 'ops', list: [], seq: this.seq });
        return;
      }
      if (lastSeq + 1 >= first) {
        this.send(m, { t: 'ops', list: this.log.filter((e) => e.seq > lastSeq), seq: this.seq });
        return;
      }
    }
    this.send(m, this.snapshotMsg());
  }

  handleUpload(m, encoded) {
    let incoming;
    try {
      incoming = decodeWorld(encoded);
    } catch {
      this.send(m, { t: 'err', code: 'badWorld', msg: 'No se pudo leer la isla' });
      return;
    }
    if (!this.world || incoming.updatedAt >= this.world.updatedAt) {
      this.world = incoming;
      this.seq += 1;
      this.log = [];
      this.broadcast(this.snapshotMsg());
    } else {
      this.send(m, this.snapshotMsg());
    }
  }

  handleOp(m, op, cid) {
    if (!this.world) return;
    const ts = Date.now();
    const ok = applyOp(this.world, op, ts);
    if (!ok) {
      this.send(m, { t: 'opReject', cid });
      return;
    }
    this.seq += 1;
    const entry = { seq: this.seq, op, from: m.id, cid, ts };
    this.log.push(entry);
    if (this.log.length > OP_LOG_MAX) this.log.splice(0, this.log.length - OP_LOG_MAX);
    this.broadcast({ t: 'op', ...entry });
    this.lastActive = ts;
  }
}
