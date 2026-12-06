'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const webpush = require('web-push');
const { createLocalStore } = require('./lib/local-store');

const PUBLIC_DIR = path.join(__dirname, 'public');

function loadDotEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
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
const DEFAULT_PHOTO_DRIVE_URL =
  'https://drive.google.com/drive/folders/1dNCHDlosiLX82RpiTbkBU57VRcECS1SM';

function photoDriveUrl() {
  const raw = process.env.PHOTO_DRIVE_URL || DEFAULT_PHOTO_DRIVE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    /* Fall back to the event folder below. */
  }
  return DEFAULT_PHOTO_DRIVE_URL;
}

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

function hashPin(pin) {
  const salt = randomToken(16);
  const hash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return { pinSalt: salt, pinHash: hash };
}

function verifyPin(pin, room) {
  if (!room?.pinHash || !room?.pinSalt) return false;
  const hash = crypto.scryptSync(String(pin), room.pinSalt, 32).toString('hex');
  return safeEqual(hash, room.pinHash);
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('push request timed out')), ms);
    timer.unref?.();
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function loadVapid(dataDir, serverless) {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (pub && priv) return { publicKey: pub, privateKey: priv };

  if (serverless) {
    console.warn('[push] VAPID env vars missing; push is disabled until they are configured.');
    return null;
  }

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
  const serverless = Boolean(options.serverless || process.env.VERCEL);
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
  const store = options.store || createLocalStore(dataDir);
  const vapid = loadVapid(dataDir, serverless);
  const realtime = store.mode === 'supabase' ? 'poll' : 'sse';
  const driveUrl = photoDriveUrl();

  let pushReady = false;
  let pushError = null;
  if (vapid?.publicKey && vapid?.privateKey) {
    try {
      webpush.setVapidDetails(
        process.env.VAPID_SUBJECT || 'mailto:photobooth@example.com',
        vapid.publicKey,
        vapid.privateKey
      );
      pushReady = true;
    } catch (error) {
      pushError = error.message;
      console.warn('[push] disabled:', error.message);
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // Vercel may parse the JSON body before the function runs. In that case
  // Express must not try to read the consumed stream a second time.
  app.use((req, res, next) => {
    if (req.body !== undefined) {
      if ((typeof req.body === 'string' || Buffer.isBuffer(req.body)) && req.body.length) {
        try {
          req.body = JSON.parse(req.body.toString());
        } catch {
          /* Leave a malformed body for route validation. */
        }
      }
      return next();
    }
    express.json({ limit: '32kb' })(req, res, next);
  });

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

  const ah = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

  function requestOrigin(req) {
    if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '');
    return `${req.protocol}://${req.get('host')}`;
  }

  // The printed QR is intentionally generic, Kahoot-style: scanning opens the
  // code entry screen; the room code is printed beside it on the poster.
  function joinUrl(req) {
    return `${requestOrigin(req)}/join`;
  }

  function ticketUrl(req, entry) {
    return `${requestOrigin(req)}/t/${entry.id}?t=${encodeURIComponent(entry.token)}`;
  }

  function findRoom(state, code) {
    return state.rooms[String(code || '').toUpperCase()] || null;
  }

  function findEntry(state, entryId) {
    for (const room of Object.values(state.rooms)) {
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
        status: room.status,
        hasPin: Boolean(room.pinHash)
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
      joinUrl: `${origin}/join`,
      stats: {
        total: sorted.filter((entry) => entry.status !== 'cancelled').length,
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

  // --- SSE (local mode) ----------------------------------------------------

  const unlockAttempts = new Map();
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
    if (realtime !== 'sse') return;

    const roomClients = sseRooms.get(room.code);
    if (roomClients) {
      for (const client of roomClients) {
        const payload =
          client.type === 'host' ? hostState(room, client.origin) : publicRoom(room);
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

  let heartbeat = null;
  if (!serverless) {
    heartbeat = setInterval(() => {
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
  }

  // --- Push ----------------------------------------------------------------

  async function sendPush(entry, title, body, tag) {
    if (!pushReady || !entry.pushSubscription) return;
    const payload = JSON.stringify({
      title,
      body,
      url: entry.ticketUrl || '/',
      tag: tag || `queue-${entry.id}`,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png'
    });

    try {
      await withTimeout(
        webpush.sendNotification(entry.pushSubscription, payload, {
          TTL: 1800,
          urgency: 'high'
        }),
        5000
      );
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        try {
          await store.mutate((state) => {
            const found = findEntry(state, entry.id);
            if (found) found.entry.pushSubscription = null;
          });
        } catch {
          /* A stale subscription is harmless; it will fail again next time. */
        }
      } else if (error.statusCode) {
        console.warn('[push] send failed:', error.statusCode);
      }
    }
  }

  function takeNearby(room) {
    const active = room.entries.filter((entry) => ACTIVE_STATUSES.has(entry.status)).length;
    const waiting = room.entries
      .filter((entry) => entry.status === 'waiting')
      .sort((a, b) => a.number - b.number);
    const near = [];

    waiting.forEach((entry, index) => {
      const ahead = active + index;
      if (ahead > 2 || ahead === 0 || entry.nearNotified) return;
      entry.nearNotified = true;
      near.push({ entry, ahead });
    });

    return near;
  }

  async function pushNear(near) {
    await Promise.allSettled(
      near.map(({ entry, ahead }) =>
        sendPush(
          entry,
          ahead === 1 ? 'อีก 1 คิวถึงคุณ' : 'อีก 2 คิวถึงคุณ',
          `เตรียมตัวที่บูธได้เลย · คิว ${String(entry.number).padStart(2, '0')}`,
          `near-${entry.id}`
        )
      )
    );
  }

  async function pushCalled(entry) {
    await sendPush(
      entry,
      `ถึงคิวของคุณแล้ว · คิว ${String(entry.number).padStart(2, '0')}`,
      'กดยืนยันในหน้าเว็บ แล้วไปที่บูธเพื่อแจ้งชื่อ',
      `call-${entry.id}`
    );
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

  function requireSse(res) {
    if (realtime !== 'sse') {
      res.status(501).json({ error: 'โหมดนี้ใช้การอัปเดตแบบ polling' });
      return false;
    }
    return true;
  }

  // --- API -----------------------------------------------------------------

  app.get('/api/config', (req, res) => {
    res.json({
      vapidPublicKey: vapid?.publicKey || null,
      pushReady,
      years: Object.entries(YEARS).map(([id, label]) => ({ id, label })),
      realtime,
      pollHostMs: realtime === 'poll' ? 2500 : 0,
      pollGuestMs: realtime === 'poll' ? 5000 : 0,
      photoDriveUrl: driveUrl
    });
  });

  app.get(
    '/api/photo-drive/qr.png',
    ah(async (req, res) => {
      const requested = Number.parseInt(req.query.size, 10);
      const size = Math.min(900, Math.max(240, Number.isFinite(requested) ? requested : 420));
      const buffer = await QRCode.toBuffer(driveUrl, {
        type: 'png',
        width: size,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#2A211E', light: '#FFFDFA' }
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    })
  );

  // Safe, read-only diagnostics for deployment setup. Secrets are never returned.
  app.get(
    '/api/health',
    ah(async (req, res) => {
      const result = {
        ok: true,
        mode: store.mode,
        realtime,
        pushReady,
        env: {
          supabaseUrl: Boolean(process.env.SUPABASE_URL),
          serviceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
          vapidPublic: Boolean(process.env.VAPID_PUBLIC_KEY),
          vapidPrivate: Boolean(process.env.VAPID_PRIVATE_KEY),
          vapidSubject: Boolean(process.env.VAPID_SUBJECT)
        }
      };
      if (pushError) result.pushError = pushError;
      if (store.mode === 'supabase') {
        try {
          const state = await store.read();
          result.database = {
            connected: true,
            rooms: Object.keys(state.rooms || {}).length
          };
        } catch (error) {
          result.ok = false;
          result.database = { connected: false, error: error.message };
          return res.status(503).json(result);
        }
      }
      res.json(result);
    })
  );

  app.post(
    '/api/rooms',
    ah(async (req, res) => {
      const name = cleanText(req.body?.name, 60);
      const pin = String(req.body?.pin || '').trim();
      if (name.length < 1) throw httpError(400, 'กรุณาใส่ชื่อห้องคิว');
      if (!/^\d{4}$/.test(pin)) throw httpError(400, 'PIN ต้องเป็นตัวเลข 4 หลัก');

      const pinData = hashPin(pin);
      const { result } = await store.mutate((state) => {
        let code;
        do {
          code = Array.from({ length: 5 }, () =>
            CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]
          ).join('');
        } while (state.rooms[code]);

        const room = {
          code,
          name,
          hostKey: randomToken(24),
          ...pinData,
          status: 'open',
          createdAt: nowIso(),
          seq: 0,
          entries: []
        };
        state.rooms[code] = room;
        return { room, hostKey: room.hostKey };
      });

      res.status(201).json({
        room: publicRoom(result.room).room,
        hostKey: result.hostKey,
        joinUrl: joinUrl(req)
      });
    })
  );

  app.get(
    '/api/rooms/:code',
    ah(async (req, res) => {
      const state = await store.read();
      const room = findRoom(state, req.params.code);
      if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
      res.json({ ...publicRoom(room), joinUrl: joinUrl(req) });
    })
  );

  app.get(
    '/api/rooms/:code/qr.png',
    ah(async (req, res) => {
      const state = await store.read();
      const room = findRoom(state, req.params.code);
      if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
      const requested = Number.parseInt(req.query.size, 10);
      const size = Math.min(1200, Math.max(240, Number.isFinite(requested) ? requested : 640));
      const buffer = await QRCode.toBuffer(joinUrl(req), {
        type: 'png',
        width: size,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#2A211E', light: '#FFFDFA' }
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(buffer);
    })
  );

  app.post(
    '/api/rooms/:code/entries',
    ah(async (req, res) => {
      const name = cleanText(req.body?.name, 50);
      const year = String(req.body?.year || '');
      if (name.length < 1) throw httpError(400, 'กรุณาใส่ชื่อผู้จอง');
      if (!YEARS[year]) throw httpError(400, 'กรุณาเลือกชั้นปี');

      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.params.code);
        if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
        if (room.status !== 'open') throw httpError(409, 'ห้องนี้ปิดรับคิวแล้ว');
        if (
          room.entries.filter((entry) => WAITING_STATUSES.has(entry.status)).length >=
          MAX_QUEUE
        ) {
          throw httpError(409, 'คิวเต็มแล้ว กรุณาสอบถามเจ้าหน้าที่');
        }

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
        return { room, entry, token: entry.token };
      });

      broadcast(result.room);
      res.status(201).json({
        ticket: viewEntry(result.room, result.entry),
        token: result.token,
        ticketUrl: result.entry.ticketUrl
      });
    })
  );

  async function entryAuth(req, res, next) {
    const state = await store.read();
    const found = findEntry(state, req.params.id);
    if (!found) throw httpError(404, 'ไม่พบคิวนี้');
    const token = req.get('x-entry-token') || req.query.token || '';
    if (!safeEqual(token, found.entry.token)) {
      throw httpError(401, 'ลิงก์คิวนี้ไม่ถูกต้อง');
    }
    req.state = state;
    req.roomCode = found.room.code;
    req.entryId = found.entry.id;
    next();
  }

  function requireEntryToken(req, entry) {
    const token = req.get('x-entry-token') || req.query.token || '';
    if (!safeEqual(token, entry.token)) throw httpError(401, 'ลิงก์คิวนี้ไม่ถูกต้อง');
  }

  app.get(
    '/api/entries/:id',
    ah(entryAuth),
    ah(async (req, res) => {
      const room = findRoom(req.state, req.roomCode);
      const entry = room.entries.find((item) => item.id === req.entryId);
      res.json({ ...viewEntry(room, entry), ticketUrl: entry.ticketUrl });
    })
  );

  app.post(
    '/api/entries/:id/coming',
    ah(entryAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const found = findEntry(state, req.params.id);
        if (!found) throw httpError(404, 'ไม่พบคิวนี้');
        requireEntryToken(req, found.entry);
        if (found.entry.status !== 'called') {
          throw httpError(409, 'คิวนี้ยังไม่ถูกเรียก หรือถูกดำเนินการแล้ว');
        }
        found.entry.status = 'coming';
        found.entry.comingAt = nowIso();
        return found;
      });
      broadcast(result.room);
      res.json(viewEntry(result.room, result.entry));
    })
  );

  app.post(
    '/api/entries/:id/cancel',
    ah(entryAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const found = findEntry(state, req.params.id);
        if (!found) throw httpError(404, 'ไม่พบคิวนี้');
        requireEntryToken(req, found.entry);
        if (!['waiting', 'called', 'coming'].includes(found.entry.status)) {
          throw httpError(409, 'ไม่สามารถยกเลิกคิวนี้ได้แล้ว');
        }
        found.entry.status = 'cancelled';
        found.entry.cancelledAt = nowIso();
        const near = takeNearby(found.room);
        return { ...found, near };
      });
      broadcast(result.room);
      await pushNear(result.near);
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/entries/:id/push',
    ah(entryAuth),
    ah(async (req, res) => {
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
        throw httpError(400, 'ข้อมูลการแจ้งเตือนไม่ถูกต้อง');
      }
      await store.mutate((state) => {
        const found = findEntry(state, req.params.id);
        if (!found) throw httpError(404, 'ไม่พบคิวนี้');
        requireEntryToken(req, found.entry);
        found.entry.pushSubscription = {
          endpoint,
          expirationTime: subscription.expirationTime || null,
          keys: { p256dh, auth }
        };
      });
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/rooms/:code/stream',
    ah(async (req, res) => {
      if (!requireSse(res)) return;
      const state = await store.read();
      const room = findRoom(state, req.params.code);
      if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
      sseHeaders(res);
      const client = { res, type: 'public' };
      subscribeRoom(room.code, client);
      sendEvent(res, 'state', publicRoom(room));
      req.on('close', () => unsubscribeRoom(room.code, client));
    })
  );

  app.get(
    '/api/entries/:id/stream',
    ah(async (req, res) => {
      if (!requireSse(res)) return;
      const state = await store.read();
      const found = findEntry(state, req.params.id);
      if (!found) throw httpError(404, 'ไม่พบคิวนี้');
      const token = req.query.token || '';
      if (!safeEqual(token, found.entry.token)) throw httpError(401, 'ลิงก์คิวนี้ไม่ถูกต้อง');
      sseHeaders(res);
      const client = { res };
      subscribeEntry(found.entry.id, client);
      sendEvent(res, 'state', viewEntry(found.room, found.entry));
      req.on('close', () => unsubscribeEntry(found.entry.id, client));
    })
  );

  app.post(
    '/api/host/rooms/:code/unlock',
    ah(async (req, res) => {
      const code = String(req.params.code || '').toUpperCase();
      const bucketKey = `unlock:${req.ip}:${code}`;
      const now = Date.now();
      const attempts = (unlockAttempts.get(bucketKey) || []).filter(
        (time) => now - time < 60000
      );
      if (attempts.length >= 6) {
        throw httpError(429, 'ลอง PIN ผิดหลายครั้ง กรุณารอสักครู่');
      }
      attempts.push(now);
      unlockAttempts.set(bucketKey, attempts);

      const state = await store.read();
      const room = findRoom(state, code);
      if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
      if (!room.pinHash) throw httpError(409, 'ห้องนี้ยังไม่ได้ตั้ง PIN');
      const pin = String(req.body?.pin || '').trim();
      if (!/^\d{4}$/.test(pin) || !verifyPin(pin, room)) {
        throw httpError(401, 'PIN ไม่ถูกต้อง');
      }
      unlockAttempts.delete(bucketKey);
      res.json({ hostKey: room.hostKey, room: publicRoom(room).room });
    })
  );

  async function hostAuth(req, res, next) {
    const state = await store.read();
    const room = findRoom(state, req.params.code);
    if (!room) throw httpError(404, 'ไม่พบห้องคิวนี้');
    const key = req.get('x-host-key') || req.query.key || '';
    if (!safeEqual(key, room.hostKey)) throw httpError(401, 'ไม่มีสิทธิ์เข้าห้องนี้');
    req.state = state;
    req.roomCode = room.code;
    next();
  }

  app.get(
    '/api/host/rooms/:code',
    ah(hostAuth),
    ah(async (req, res) => {
      const room = findRoom(req.state, req.roomCode);
      res.json(hostState(room, requestOrigin(req)));
    })
  );

  app.get(
    '/api/host/rooms/:code/stream',
    ah(hostAuth),
    ah(async (req, res) => {
      if (!requireSse(res)) return;
      const room = findRoom(req.state, req.roomCode);
      sseHeaders(res);
      const client = { res, type: 'host', origin: requestOrigin(req) };
      subscribeRoom(room.code, client);
      sendEvent(res, 'state', hostState(room, client.origin));
      req.on('close', () => unsubscribeRoom(room.code, client));
    })
  );

  app.post(
    '/api/host/rooms/:code/call-next',
    ah(hostAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.roomCode);
        const active = room.entries.find((entry) => ACTIVE_STATUSES.has(entry.status));
        if (active) throw httpError(409, 'มีคิวที่กำลังดำเนินอยู่ กรุณาจบคิวก่อน');
        const next = callWaiting(room);
        if (!next) throw httpError(409, 'ยังไม่มีคิวที่รออยู่');
        return { room, next, near: takeNearby(room) };
      });
      broadcast(result.room);
      await pushCalled(result.next);
      await pushNear(result.near);
      res.json(hostState(result.room, requestOrigin(req)));
    })
  );

  app.post(
    '/api/host/rooms/:code/entries/:id/arrive',
    ah(hostAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.roomCode);
        const entry = room.entries.find((item) => item.id === req.params.id);
        if (!entry) throw httpError(404, 'ไม่พบคิวนี้');
        if (!['called', 'coming'].includes(entry.status)) {
          throw httpError(409, 'คิวนี้ยังไม่พร้อมรับ หรือรับไปแล้ว');
        }
        entry.status = 'serving';
        entry.servingAt = nowIso();
        return { room, entry, near: takeNearby(room) };
      });
      broadcast(result.room);
      await sendPush(
        result.entry,
        'ยืนยันรับคิวแล้ว',
        'เข้าบูธถ่ายรูปได้เลย · ขอให้สนุกนะ',
        `arrive-${result.entry.id}`
      );
      await pushNear(result.near);
      res.json(hostState(result.room, requestOrigin(req)));
    })
  );

  app.post(
    '/api/host/rooms/:code/entries/:id/done',
    ah(hostAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.roomCode);
        const entry = room.entries.find((item) => item.id === req.params.id);
        if (!entry) throw httpError(404, 'ไม่พบคิวนี้');
        if (entry.status !== 'serving') {
          throw httpError(409, 'คิวนี้ยังไม่ได้รับการยืนยันรับคิว');
        }
        entry.status = 'done';
        entry.doneAt = nowIso();
        let next = null;
        if (req.body?.callNext !== false) next = callWaiting(room);
        return { room, next, near: takeNearby(room) };
      });
      broadcast(result.room);
      if (result.next) await pushCalled(result.next);
      await pushNear(result.near);
      res.json(hostState(result.room, requestOrigin(req)));
    })
  );

  app.post(
    '/api/host/rooms/:code/entries/:id/skip',
    ah(hostAuth),
    ah(async (req, res) => {
      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.roomCode);
        const entry = room.entries.find((item) => item.id === req.params.id);
        if (!entry) throw httpError(404, 'ไม่พบคิวนี้');
        if (!['waiting', 'called', 'coming'].includes(entry.status)) {
          throw httpError(409, 'คิวนี้ข้ามไม่ได้แล้ว');
        }
        const wasActive = ACTIVE_STATUSES.has(entry.status);
        entry.status = 'skipped';
        entry.skippedAt = nowIso();
        return { room, entry, wasActive, near: takeNearby(room) };
      });
      broadcast(result.room);
      if (result.wasActive) {
        await sendPush(
          result.entry,
          'คิวของคุณถูกข้าม',
          'หากยังอยู่ที่งาน กรุณาสอบถามเจ้าหน้าที่ที่บูธ',
          `skip-${result.entry.id}`
        );
      }
      await pushNear(result.near);
      res.json(hostState(result.room, requestOrigin(req)));
    })
  );

  app.post(
    '/api/host/rooms/:code/status',
    ah(hostAuth),
    ah(async (req, res) => {
      const status = req.body?.status;
      if (!['open', 'paused'].includes(status)) throw httpError(400, 'สถานะห้องไม่ถูกต้อง');
      const { result } = await store.mutate((state) => {
        const room = findRoom(state, req.roomCode);
        room.status = status;
        return { room };
      });
      broadcast(result.room);
      res.json(hostState(result.room, requestOrigin(req)));
    })
  );

  // --- Static files (local mode) ------------------------------------------

  if (!serverless) {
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
  } else {
    app.use('/api', (req, res) => {
      res.status(404).json({ error: 'ไม่พบ API นี้' });
    });
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number(error.status) || 500;
    if (status >= 500) console.error('[server]', error);
    res.status(status).json({
      error: status >= 500 ? 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง' : error.message
    });
  });

  app.locals.store = store;
  app.locals.close = () => {
    if (heartbeat) clearInterval(heartbeat);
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
    console.log('\n  Flashé Photobooth');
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
