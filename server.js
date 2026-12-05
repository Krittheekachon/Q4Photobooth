'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const webpush = require('web-push');

const PUBLIC_DIR = path.join(__dirname, 'public');

// Small .env reader so the same file works on a laptop and a small VPS
// without adding a dependency. Existing environment variables always win.
function loadDotEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
    if (!match || match[1].startsWith('#')) continue;
    let value = (match[2] || '').trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}
loadDotEnv();

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_SERVICE_MINUTES = 4;
const MAX_QUEUE = 200;

const YEARS = {
  y1: 'ปี 1',
  y2: 'ปี 2',
  y3: 'ปี 3',
  y4: 'ปี 4',
  grad: 'บัณฑิต',
  alumni: 'ศิษย์เก่า',
  senior: 'พี่ปีสูง',
  teacher: 'อาจารย์'
};

const ACTIVE_STATUSES = new Set(['called', 'coming', 'serving']);
const WAITING_STATUSES = new Set(['waiting', 'called', 'coming', 'serving']);

function nowIso() {
  return new Date().toISOString();
}

function randomToken(bytes) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function loadDb(file) {
  if (!fs.existsSync(file)) return { rooms: {} };
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || !parsed.rooms) return { rooms: {} };
  return parsed;
}

function loadVapid(dataDir) {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (pub && priv) return { publicKey: pub, privateKey: priv };

  const file = path.join(dataDir, 'vapid.json');
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.publicKey && saved.privateKey) return saved;
  }

  const keys = webpush.generateVAPIDKeys();
  fs.writeFileSync(file, JSON.stringify(keys, null, 2));
  return keys;
}

function createApp(options = {}) {
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  const dbFile = path.join(dataDir, 'state.json');
  const db = loadDb(dbFile);
  const vapid = loadVapid(dataDir);
  let pushReady = false;

  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:photobooth@example.com',
      vapid.publicKey,
      vapid.privateKey
    );
    pushReady = true;
  } catch (error) {
    console.warn('[push] disabled:', error.message);
  }

  function persist() {
    const temp = `${dbFile}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(db));
    fs.renameSync(temp, dbFile);
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '24kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src https://fonts.gstatic.com",
        "script-src 'self'",
        "connect-src 'self'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'"
      ].join('; ')
    );
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const rateBuckets = new Map();

  function rateLimited(key, limit, windowMs) {
    const now = Date.now();
    const bucket = rateBuckets.get(key) || [];
    const recent = bucket.filter((time) => now - time < windowMs);
    if (recent.length >= limit) return true;
    recent.push(now);
    rateBuckets.set(key, recent);
    return false;
  }

  function requestOrigin(req) {
    if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '');
    return `${req.protocol}://${req.get('host')}`;
  }

  function joinUrl(req, room) {
    return `${requestOrigin(req)}/r/${room.code}`;
  }

  function ticketUrl(req, entry) {
    return `${requestOrigin(req)}/t/${entry.id}?t=${encodeURIComponent(entry.token)}`;
  }

  function findRoom(code) {
    return db.rooms[String(code || '').toUpperCase()] || null;
  }

  function findEntry(entryId) {
    for (const room of Object.values(db.rooms)) {
      const entry = room.entries.find((item) => item.id === entryId);
      if (entry) return { room, entry };
    }
    return null;
  }

  function avgServiceMinutes(room) {
    const recent = room.entries
      .filter((entry) => entry.servingAt && entry.doneAt)
      .slice(-12);
    if (!recent.length) return DEFAULT_SERVICE_MINUTES;
    const total = recent.reduce(
      (sum, entry) => sum + (new Date(entry.doneAt) - new Date(entry.servingAt)),
      0
    );
    return Math.min(15, Math.max(2, Math.round(total / recent.length / 60000)));
  }

  function entryAhead(room, entry) {
    if (entry.status !== 'waiting') return 0;
    const active = room.entries.filter((item) => ACTIVE_STATUSES.has(item.status)).length;
    const waitingBefore = room.entries.filter(
      (item) => item.status === 'waiting' && item.number < entry.number
    ).length;
    return active + waitingBefore;
  }

  function viewEntry(room, entry) {
    const ahead = entryAhead(room, entry);
    const avg = avgServiceMinutes(room);
    const queued = entry.status === 'waiting';
    return {
      entry: {
        id: entry.id,
        number: entry.number,
        name: entry.name,
        year: entry.year,
        yearLabel: YEARS[entry.year] || entry.year,
        status: entry.status,
        joinedAt: entry.joinedAt,
        calledAt: entry.calledAt || null,
        comingAt: entry.comingAt || null,
        servingAt: entry.servingAt || null,
        doneAt: entry.doneAt || null,
        ahead: queued ? ahead : 0,
        position: queued ? ahead + 1 : null,
        etaMinutes: queued ? ahead * avg : 0
      },
      room: {
        code: room.code,
        name: room.name,
        status: room.status
      },
      stats: {
        waiting: room.entries.filter((item) => item.status === 'waiting').length,
        active: room.entries.filter((item) => ACTIVE_STATUSES.has(item.status)).length,
        avgServiceMinutes: avg
      }
    };
  }

  function publicRoom(room) {
    const active = room.entries.find((entry) => ACTIVE_STATUSES.has(entry.status));
    return {
      room: {
        code: room.code,
        name: room.name,
        status: room.status
      },
      stats: {
        waiting: room.entries.filter((entry) => entry.status === 'waiting').length,
        active: active ? 1 : 0,
        avgServiceMinutes: avgServiceMinutes(room)
      },
      currentNumber: active ? active.number : null
    };
  }

  function hostState(room, origin) {
    const sorted = [...room.entries].sort((a, b) => a.number - b.number);
    const active = sorted.find((entry) => ACTIVE_STATUSES.has(entry.status)) || null;
    const waiting = sorted.filter((entry) => entry.status === 'waiting');
    const done = sorted.filter((entry) => entry.status === 'done');
    return {
      room: {
        code: room.code,
        name: room.name,
        status: room.status,
        createdAt: room.createdAt
      },
      joinUrl: `${origin}/r/${room.code}`,
      stats: {
        total: sorted.filter((entry) => !['cancelled'].includes(entry.status)).length,
        waiting: waiting.length,
        active: active ? 1 : 0,
        done: done.length,
        avgServiceMinutes: avgServiceMinutes(room)
      },
      current: active ? viewEntry(room, active).entry : null,
      next: waiting[0]
        ? {
            number: waiting[0].number,
            name: waiting[0].name,
            year: waiting[0].year,
            yearLabel: YEARS[waiting[0].year] || waiting[0].year
          }
        : null,
      entries: sorted
        .filter((entry) => entry.status !== 'cancelled')
        .map((entry) => ({
          id: entry.id,
          number: entry.number,
          name: entry.name,
          year: entry.year,
          yearLabel: YEARS[entry.year] || entry.year,
          status: entry.status,
          joinedAt: entry.joinedAt,
          calledAt: entry.calledAt || null,
          comingAt: entry.comingAt || null,
          servingAt: entry.servingAt || null,
          doneAt: entry.doneAt || null
        }))
    };
  }

  const sseRooms = new Map();
  const sseEntries = new Map();

  function sendEvent(res, event, payload) {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  function subscribeRoom(code, client) {
    if (!sseRooms.has(code)) sseRooms.set(code, new Set());
    sseRooms.get(code).add(client);
  }

  function unsubscribeRoom(code, client) {
    const clients = sseRooms.get(code);
    if (!clients) return;
    clients.delete(client);
    if (!clients.size) sseRooms.delete(code);
  }

  function subscribeEntry(entryId, client) {
    if (!sseEntries.has(entryId)) sseEntries.set(entryId, new Set());
    sseEntries.get(entryId).add(client);
  }

  function unsubscribeEntry(entryId, client) {
    const clients = sseEntries.get(entryId);
    if (!clients) return;
    clients.delete(client);
    if (!clients.size) sseEntries.delete(entryId);
  }

  function broadcast(room) {
    const roomClients = sseRooms.get(room.code);
    if (roomClients) {
      for (const client of roomClients) {
        const payload =
          client.type === 'host'
            ? hostState(room, client.origin)
            : publicRoom(room);
        sendEvent(client.res, 'state', payload);
      }
    }

    for (const entry of room.entries) {
      const entryClients = sseEntries.get(entry.id);
      if (!entryClients) continue;
      const payload = viewEntry(room, entry);
      for (const client of entryClients) sendEvent(client.res, 'state', payload);
    }
  }

  function pushPayload(title, body, url, tag) {
    return JSON.stringify({
      title,
      body,
      url,
      tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png'
    });
  }

  function sendPush(entry, title, body, tag) {
    if (!pushReady || !entry.pushSubscription) return;
    const subscription = entry.pushSubscription;
    const payload = pushPayload(
      title,
      body,
      entry.ticketUrl || '/',
      tag || `queue-${entry.id}`
    );

    webpush
      .sendNotification(subscription, payload, { TTL: 1800, urgency: 'high' })
      .catch((error) => {
        if (error.statusCode === 404 || error.statusCode === 410) {
          entry.pushSubscription = null;
          try {
            persist();
          } catch (saveError) {
            console.warn('[push] could not save removed subscription:', saveError.message);
          }
        } else {
          console.warn('[push] send failed:', error.statusCode || error.message);
        }
      });
  }

  function notifyNearby(room) {
    if (!pushReady) return;
    const active = room.entries.filter((entry) => ACTIVE_STATUSES.has(entry.status)).length;
    const waiting = room.entries
      .filter((entry) => entry.status === 'waiting')
      .sort((a, b) => a.number - b.number);

    waiting.forEach((entry, index) => {
      const ahead = active + index;
      if (ahead > 2 || ahead === 0 || entry.nearNotified) return;
      entry.nearNotified = true;
      const label = ahead === 1 ? 'อีก 1 คิว' : 'อีก 2 คิว';
      sendPush(
        entry,
        `${label}ถึงคุณแล้ว`,
        `เตรียมตัวที่บูธได้เลย · คิว ${String(entry.number).padStart(2, '0')}`,
        `near-${entry.id}`
      );
    });
  }

  function callWaiting(room) {
    const next = room.entries
      .filter((entry) => entry.status === 'waiting')
      .sort((a, b) => a.number - b.number)[0];
    if (!next) return null;
    next.status = 'called';
    next.calledAt = nowIso();
    next.nearNotified = true;
    return next;
  }

  function sseHeaders(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 2500\n\n');
  }

  const heartbeat = setInterval(() => {
    for (const clients of sseRooms.values()) {
      for (const client of clients) {
        if (!client.res.writableEnded) client.res.write(': ping\n\n');
      }
    }
    for (const clients of sseEntries.values()) {
      for (const client of clients) {
        if (!client.res.writableEnded) client.res.write(': ping\n\n');
      }
    }
  }, 25000);
  heartbeat.unref();

  // --- API -----------------------------------------------------------------

  app.get('/api/config', (req, res) => {
    res.json({
      vapidPublicKey: vapid.publicKey,
      pushReady,
      years: Object.entries(YEARS).map(([id, label]) => ({ id, label }))
    });
  });

  app.post('/api/rooms', (req, res) => {
    if (rateLimited(`create:${req.ip}`, 5, 60000)) {
      return res.status(429).json({ error: 'สร้างห้องบ่อยเกินไป กรุณารอสักครู่' });
    }
    const name = cleanText(req.body?.name, 60);
    if (name.length < 1) {
      return res.status(400).json({ error: 'กรุณาใส่ชื่อห้องคิว' });
    }

    let code;
    do {
      code = Array.from({ length: 5 }, () =>
        CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]
      ).join('');
    } while (db.rooms[code]);

    const room = {
      code,
      name,
      hostKey: randomToken(24),
      status: 'open',
      createdAt: nowIso(),
      seq: 0,
      entries: []
    };
    db.rooms[code] = room;
    persist();

    res.status(201).json({
      room: publicRoom(room).room,
      hostKey: room.hostKey,
      joinUrl: joinUrl(req, room)
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const room = findRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'ไม่พบห้องคิวนี้' });
    res.json({ ...publicRoom(room), joinUrl: joinUrl(req, room) });
  });

  app.get('/api/rooms/:code/qr.png', async (req, res, next) => {
    try {
      const room = findRoom(req.params.code);
      if (!room) return res.status(404).json({ error: 'ไม่พบห้องคิวนี้' });
      const requested = Number.parseInt(req.query.size, 10);
      const size = Math.min(1200, Math.max(240, Number.isFinite(requested) ? requested : 640));
      const buffer = await QRCode.toBuffer(joinUrl(req, room), {
        type: 'png',
        width: size,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#2A211E', light: '#FFFDFA' }
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/rooms/:code/entries', (req, res) => {
    if (rateLimited(`join:${req.ip}`, 15, 60000)) {
      return res.status(429).json({ error: 'จองคิวบ่อยเกินไป กรุณารอสักครู่' });
    }
    const room = findRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'ไม่พบห้องคิวนี้' });
    if (room.status !== 'open') {
      return res.status(409).json({ error: 'ห้องนี้ปิดรับคิวแล้ว' });
    }
    if (room.entries.filter((entry) => WAITING_STATUSES.has(entry.status)).length >= MAX_QUEUE) {
      return res.status(409).json({ error: 'คิวเต็มแล้ว กรุณาสอบถามเจ้าหน้าที่' });
    }

    const name = cleanText(req.body?.name, 50);
    const year = String(req.body?.year || '');
    if (name.length < 1) return res.status(400).json({ error: 'กรุณาใส่ชื่อผู้จอง' });
    if (!YEARS[year]) return res.status(400).json({ error: 'กรุณาเลือกชั้นปี' });

    room.seq += 1;
    const entry = {
      id: crypto.randomUUID(),
      token: randomToken(18),
      number: room.seq,
      name,
      year,
      status: 'waiting',
      joinedAt: nowIso(),
      calledAt: null,
      comingAt: null,
      servingAt: null,
      doneAt: null,
      skippedAt: null,
      nearNotified: false,
      pushSubscription: null,
      ticketUrl: ''
    };
    entry.ticketUrl = ticketUrl(req, entry);
    room.entries.push(entry);
    persist();
    broadcast(room);

    res.status(201).json({
      ticket: viewEntry(room, entry),
      token: entry.token,
      ticketUrl: entry.ticketUrl
    });
  });

  function entryAuth(req, res, next) {
    const found = findEntry(req.params.id);
    if (!found) return res.status(404).json({ error: 'ไม่พบคิวนี้' });
    const token = req.get('x-entry-token') || req.query.token || '';
    if (!safeEqual(token, found.entry.token)) {
      return res.status(401).json({ error: 'ลิงก์คิวนี้ไม่ถูกต้อง' });
    }
    req.room = found.room;
    req.entry = found.entry;
    next();
  }

  app.get('/api/entries/:id', entryAuth, (req, res) => {
    res.json({ ...viewEntry(req.room, req.entry), ticketUrl: req.entry.ticketUrl });
  });

  app.post('/api/entries/:id/coming', entryAuth, (req, res) => {
    if (req.entry.status !== 'called') {
      return res.status(409).json({ error: 'คิวนี้ยังไม่ถูกเรียก หรือถูกดำเนินการแล้ว' });
    }
    req.entry.status = 'coming';
    req.entry.comingAt = nowIso();
    persist();
    broadcast(req.room);
    res.json(viewEntry(req.room, req.entry));
  });

  app.post('/api/entries/:id/cancel', entryAuth, (req, res) => {
    if (!['waiting', 'called', 'coming'].includes(req.entry.status)) {
      return res.status(409).json({ error: 'ไม่สามารถยกเลิกคิวนี้ได้แล้ว' });
    }
    req.entry.status = 'cancelled';
    req.entry.cancelledAt = nowIso();
    persist();
    broadcast(req.room);
    notifyNearby(req.room);
    res.json({ ok: true });
  });

  app.post('/api/entries/:id/push', entryAuth, (req, res) => {
    const subscription = req.body?.subscription;
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    if (
      typeof endpoint !== 'string' ||
      !endpoint.startsWith('https://') ||
      endpoint.length > 1000 ||
      typeof p256dh !== 'string' ||
      typeof auth !== 'string'
    ) {
      return res.status(400).json({ error: 'ข้อมูลการแจ้งเตือนไม่ถูกต้อง' });
    }
    req.entry.pushSubscription = {
      endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: { p256dh, auth }
    };
    persist();
    res.json({ ok: true });
  });

  app.get('/api/rooms/:code/stream', (req, res) => {
    const room = findRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'ไม่พบห้องคิวนี้' });
    sseHeaders(res);
    const client = { res, type: 'public' };
    subscribeRoom(room.code, client);
    sendEvent(res, 'state', publicRoom(room));
    req.on('close', () => unsubscribeRoom(room.code, client));
  });

  app.get('/api/entries/:id/stream', (req, res) => {
    const found = findEntry(req.params.id);
    if (!found) return res.status(404).json({ error: 'ไม่พบคิวนี้' });
    const token = req.query.token || '';
    if (!safeEqual(token, found.entry.token)) {
      return res.status(401).json({ error: 'ลิงก์คิวนี้ไม่ถูกต้อง' });
    }
    sseHeaders(res);
    const client = { res };
    subscribeEntry(found.entry.id, client);
    sendEvent(res, 'state', viewEntry(found.room, found.entry));
    req.on('close', () => unsubscribeEntry(found.entry.id, client));
  });

  function hostAuth(req, res, next) {
    const room = findRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'ไม่พบห้องคิวนี้' });
    const key = req.get('x-host-key') || req.query.key || '';
    if (!safeEqual(key, room.hostKey)) {
      return res.status(401).json({ error: 'ไม่มีสิทธิ์เข้าห้องนี้' });
    }
    req.room = room;
    next();
  }

  app.get('/api/host/rooms/:code', hostAuth, (req, res) => {
    res.json(hostState(req.room, requestOrigin(req)));
  });

  app.get('/api/host/rooms/:code/stream', hostAuth, (req, res) => {
    sseHeaders(res);
    const client = {
      res,
      type: 'host',
      origin: requestOrigin(req)
    };
    subscribeRoom(req.room.code, client);
    sendEvent(res, 'state', hostState(req.room, client.origin));
    req.on('close', () => unsubscribeRoom(req.room.code, client));
  });

  app.post('/api/host/rooms/:code/call-next', hostAuth, (req, res) => {
    const active = req.room.entries.find((entry) => ACTIVE_STATUSES.has(entry.status));
    if (active) {
      return res.status(409).json({ error: 'มีคิวที่กำลังดำเนินอยู่ กรุณาจบคิวก่อน' });
    }
    const next = callWaiting(req.room);
    if (!next) return res.status(409).json({ error: 'ยังไม่มีคิวที่รออยู่' });

    persist();
    broadcast(req.room);
    sendPush(
      next,
      `ถึงคิวของคุณแล้ว · คิว ${String(next.number).padStart(2, '0')}`,
      `กดยืนยันในหน้าเว็บ แล้วไปที่บูธเพื่อแจ้งชื่อ`,
      `call-${next.id}`
    );
    notifyNearby(req.room);
    res.json(hostState(req.room, requestOrigin(req)));
  });

  app.post('/api/host/rooms/:code/entries/:id/arrive', hostAuth, (req, res) => {
    const entry = req.room.entries.find((item) => item.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'ไม่พบคิวนี้' });
    if (!['called', 'coming'].includes(entry.status)) {
      return res.status(409).json({ error: 'คิวนี้ยังไม่พร้อมรับ หรือรับไปแล้ว' });
    }
    entry.status = 'serving';
    entry.servingAt = nowIso();
    persist();
    broadcast(req.room);
    sendPush(
      entry,
      'ยืนยันรับคิวแล้ว',
      'เข้าบูธถ่ายรูปได้เลย · ขอให้สนุกนะ',
      `arrive-${entry.id}`
    );
    res.json(hostState(req.room, requestOrigin(req)));
  });

  app.post('/api/host/rooms/:code/entries/:id/done', hostAuth, (req, res) => {
    const entry = req.room.entries.find((item) => item.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'ไม่พบคิวนี้' });
    if (entry.status !== 'serving') {
      return res.status(409).json({ error: 'คิวนี้ยังไม่ได้รับการยืนยันรับคิว' });
    }
    entry.status = 'done';
    entry.doneAt = nowIso();

    let next = null;
    if (req.body?.callNext !== false) {
      next = callWaiting(req.room);
    }
    persist();
    broadcast(req.room);
    if (next) {
      sendPush(
        next,
        `ถึงคิวของคุณแล้ว · คิว ${String(next.number).padStart(2, '0')}`,
        `กดยืนยันในหน้าเว็บ แล้วไปที่บูธเพื่อแจ้งชื่อ`,
        `call-${next.id}`
      );
    }
    notifyNearby(req.room);
    res.json(hostState(req.room, requestOrigin(req)));
  });

  app.post('/api/host/rooms/:code/entries/:id/skip', hostAuth, (req, res) => {
    const entry = req.room.entries.find((item) => item.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'ไม่พบคิวนี้' });
    if (!['waiting', 'called', 'coming'].includes(entry.status)) {
      return res.status(409).json({ error: 'คิวนี้ข้ามไม่ได้แล้ว' });
    }
    const wasActive = ACTIVE_STATUSES.has(entry.status);
    entry.status = 'skipped';
    entry.skippedAt = nowIso();
    persist();
    broadcast(req.room);
    if (wasActive) {
      sendPush(
        entry,
        'คิวของคุณถูกข้าม',
        'หากยังอยู่ที่งาน กรุณาสอบถามเจ้าหน้าที่ที่บูธ',
        `skip-${entry.id}`
      );
    }
    notifyNearby(req.room);
    res.json(hostState(req.room, requestOrigin(req)));
  });

  app.post('/api/host/rooms/:code/status', hostAuth, (req, res) => {
    const status = req.body?.status;
    if (!['open', 'paused'].includes(status)) {
      return res.status(400).json({ error: 'สถานะห้องไม่ถูกต้อง' });
    }
    req.room.status = status;
    persist();
    broadcast(req.room);
    res.json(hostState(req.room, requestOrigin(req)));
  });

  // --- Static files ---------------------------------------------------------

  app.use(
    express.static(PUBLIC_DIR, {
      extensions: ['html'],
      setHeaders(res, filePath) {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    })
  );

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'ไม่พบ API นี้' });
  });

  app.get('*', (req, res, next) => {
    if (path.extname(req.path)) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use((req, res) => {
    res.status(404).sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('[server]', error);
    res.status(500).json({ error: 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง' });
  });

  app.locals.close = () => {
    clearInterval(heartbeat);
    for (const clients of sseRooms.values()) {
      for (const client of clients) client.res.end();
    }
    for (const clients of sseEntries.values()) {
      for (const client of clients) client.res.end();
    }
  };

  return app;
}

function start() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    const addresses = [];
    for (const cards of Object.values(os.networkInterfaces())) {
      for (const card of cards || []) {
        if (card.family === 'IPv4' && !card.internal) addresses.push(card.address);
      }
    }
    console.log(`\n  Flashé Photobooth`);
    console.log(`  Local   http://localhost:${port}`);
    for (const address of addresses) console.log(`  LAN     http://${address}:${port}`);
    console.log(`\n  Host console: http://localhost:${port}/host`);
    if (!process.env.PUBLIC_URL) {
      console.log('  Tip: set PUBLIC_URL to your HTTPS domain so printed QR codes stay correct.');
    }
    console.log('');
  });

  const shutdown = () => {
    app.locals.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

if (require.main === module) start();

module.exports = { createApp, start, YEARS };
