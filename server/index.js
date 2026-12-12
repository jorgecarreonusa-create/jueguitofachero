// Servidor de Isla Nube: sirve el juego compilado (dist/) y hace de relé
// WebSocket entre los dos jugadores de cada sala.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { RoomManager } from './rooms.js';
import { PROTOCOL } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 3000;
const log = (...a) => console.log(new Date().toISOString(), ...a);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);
const gzCache = new Map();

function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      // SPA: cualquier ruta desconocida sirve index.html
      if (!filePath.endsWith('index.html')) return serveFile(req, res, path.join(DIST, 'index.html'));
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('El juego todavía no está compilado. Ejecuta: npm run build');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const rel = path.relative(DIST, filePath).replace(/\\/g, '/');
    const headers = { 'content-type': MIME[ext] || 'application/octet-stream' };
    if (rel.startsWith('assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
    else headers['cache-control'] = 'no-cache';
    const acceptGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (COMPRESSIBLE.has(ext) && acceptGzip) {
      const key = filePath + ':' + st.mtimeMs;
      let buf = gzCache.get(key);
      if (!buf) {
        buf = zlib.gzipSync(fs.readFileSync(filePath), { level: 9 });
        gzCache.set(key, buf);
      }
      headers['content-encoding'] = 'gzip';
      headers['vary'] = 'accept-encoding';
      headers['content-length'] = buf.length;
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : buf);
      return;
    }
    headers['content-length'] = st.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

const rooms = new RoomManager(log);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health' || url.pathname === '/despertar') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, proto: PROTOCOL, rooms: rooms.rooms.size, t: Date.now() }));
    return;
  }
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const filePath = path.resolve(DIST, '.' + p);
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end();
    return;
  }
  serveFile(req, res, filePath);
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024, perMessageDeflate: { threshold: 1024 } });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.room = null;
  ws.member = null;
  ws.msgCount = 0;
  ws.msgWindow = Date.now();
  ws.on('pong', () => (ws.isAlive = true));

  ws.on('message', (raw) => {
    // límite sencillo de mensajes por segundo
    const now = Date.now();
    if (now - ws.msgWindow > 1000) {
      ws.msgWindow = now;
      ws.msgCount = 0;
    }
    if (++ws.msgCount > 240) return;
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    try {
      handle(ws, msg);
    } catch (e) {
      log('error manejando mensaje', msg.t, e?.message);
    }
  });

  ws.on('close', () => {
    if (ws.room) ws.room.removeSocket(ws);
  });
  ws.on('error', () => {});
});

function sendWs(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function handle(ws, msg) {
  switch (msg.t) {
    case 'ping':
      sendWs(ws, { t: 'pong', c: msg.c, s: Date.now() });
      return;
    case 'create': {
      if (ws.room) ws.room.removeSocket(ws);
      const code = rooms.newCode();
      const room = rooms.create(code);
      const m = room.addMember(ws, msg);
      if (!m) return;
      ws.room = room;
      ws.member = m;
      try {
        room.setWorld(msg.world);
      } catch {
        sendWs(ws, { t: 'err', code: 'badWorld', msg: 'No se pudo leer la isla' });
        return;
      }
      log(`sala ${code} creada`);
      room.welcome(m);
      room.send(m, { t: 'ops', list: [], seq: room.seq });
      room.broadcastMembers();
      return;
    }
    case 'join': {
      const code = String(msg.code || '').toUpperCase().trim();
      let room = rooms.get(code);
      if (!room) {
        if (msg.rejoin && /^[A-Z]{4,5}$/.test(code)) {
          // el servidor se reinició o la sala expiró: la revivimos con la copia del jugador
          room = rooms.create(code);
          log(`sala ${code} revivida`);
        } else {
          sendWs(ws, { t: 'err', code: 'noRoom', msg: 'No existe una sala con ese código' });
          return;
        }
      }
      if (ws.room && ws.room !== room) ws.room.removeSocket(ws);
      const m = room.addMember(ws, msg);
      if (!m) {
        sendWs(ws, { t: 'err', code: 'full', msg: 'La sala ya tiene dos jugadores' });
        return;
      }
      ws.room = room;
      ws.member = m;
      room.lastActive = Date.now();
      room.welcome(m);
      room.syncTo(m, msg.lastSeq, msg.updatedAt, msg.epoch);
      room.broadcastMembers();
      return;
    }
    default:
      break;
  }

  const room = ws.room, m = ws.member;
  if (!room || !m || m.ws !== ws) return;
  m.lastSeen = Date.now();
  switch (msg.t) {
    case 'upload':
      room.handleUpload(m, msg.world);
      break;
    case 'op':
      room.handleOp(m, msg.op, msg.cid);
      break;
    case 'st': {
      // estado del jugador (posición, animación...) -> a los demás
      const st = { ...msg };
      delete st.t;
      m.st = st;
      room.broadcast({ t: 'st', from: m.id, ...st }, m.id);
      break;
    }
    case 'rl': {
      // mensaje libre (minijuegos, emotes...) -> a los demás
      if (msg.keep) room.mg = { from: m.id, d: msg.d };
      if (msg.clearKeep) room.mg = null;
      room.broadcast({ t: 'rl', from: m.id, d: msg.d }, m.id);
      break;
    }
    case 'profile':
      m.name = String(msg.profile?.name || m.name).slice(0, 24);
      if (msg.profile?.look && typeof msg.profile.look === 'object') m.look = msg.profile.look;
      if (msg.profile?.pet && typeof msg.profile.pet === 'object') m.pet = msg.profile.pet;
      room.broadcastMembers();
      break;
    case 'leave':
      room.members.delete(m.id);
      ws.room = null;
      ws.member = null;
      room.broadcast({ t: 'left', id: m.id });
      room.checkHost();
      room.broadcastMembers();
      break;
    default:
      break;
  }
}

// Latido: detecta conexiones muertas (cambios de red, celular bloqueado...)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {}
  }
}, 15000).unref();

server.listen(PORT, () => log(`Isla Nube escuchando en el puerto ${PORT}`));
