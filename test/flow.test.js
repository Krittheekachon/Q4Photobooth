'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');

function startApp(dataDir) {
  const app = createApp({ dataDir });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ app, server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function closeApp(app, server) {
  app.locals.close();
  server.closeAllConnections?.();
  return new Promise((resolve) => server.close(resolve));
}

async function call(base, pathname, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.hostKey) headers['X-Host-Key'] = options.hostKey;
  if (options.entryToken) headers['X-Entry-Token'] = options.entryToken;
  const response = await fetch(`${base}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.arrayBuffer();
  return { response, data };
}

test('photobooth queue flow: book, call, arrive, serve, next', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashe-test-'));
  let { app, server, base } = await startApp(dataDir);

  try {
    const config = await call(base, '/api/config');
    assert.equal(config.response.status, 200);
    assert.ok(config.data.vapidPublicKey);
    assert.equal(config.data.years.length, 8);

    const created = await call(base, '/api/rooms', {
      method: 'POST',
      body: { name: 'บูธรับปริญญา วิทย์ศึกษา', pin: '2468' }
    });
    assert.equal(created.response.status, 201);
    assert.match(created.data.room.code, /^[A-Z0-9]{5}$/);
    assert.ok(created.data.hostKey.length > 20);
    assert.match(created.data.joinUrl, /\/r\/[A-Z0-9]{5}$/);

    const code = created.data.room.code;
    const hostKey = created.data.hostKey;

    const wrongPin = await call(base, `/api/host/rooms/${code}/unlock`, {
      method: 'POST',
      body: { pin: '0000' }
    });
    assert.equal(wrongPin.response.status, 401);

    const unlocked = await call(base, `/api/host/rooms/${code}/unlock`, {
      method: 'POST',
      body: { pin: '2468' }
    });
    assert.equal(unlocked.response.status, 200);
    assert.equal(unlocked.data.hostKey, hostKey);

    const first = await call(base, `/api/rooms/${code}/entries`, {
      method: 'POST',
      body: { name: 'มีน', year: 'grad' }
    });
    const second = await call(base, `/api/rooms/${code}/entries`, {
      method: 'POST',
      body: { name: 'เจได', year: 'y4' }
    });
    const third = await call(base, `/api/rooms/${code}/entries`, {
      method: 'POST',
      body: { name: 'เฟิร์น', year: 'alumni' }
    });

    assert.equal(first.response.status, 201);
    assert.equal(first.data.ticket.entry.number, 1);
    assert.equal(first.data.ticket.entry.name, 'มีน');
    assert.equal(first.data.ticket.entry.yearLabel, 'บัณฑิต');
    assert.ok(first.data.token);
    assert.equal(second.data.ticket.entry.number, 2);
    assert.equal(third.data.ticket.entry.number, 3);

    const publicRoom = await call(base, `/api/rooms/${code}`);
    assert.equal(publicRoom.data.stats.waiting, 3);
    assert.equal(publicRoom.data.currentNumber, null);

    const denied = await call(base, `/api/host/rooms/${code}`, { hostKey: 'wrong' });
    assert.equal(denied.response.status, 401);

    const hostBefore = await call(base, `/api/host/rooms/${code}`, { hostKey });
    assert.equal(hostBefore.response.status, 200);
    assert.equal(hostBefore.data.entries.length, 3);
    assert.equal(hostBefore.data.next.name, 'มีน');

    const called = await call(base, `/api/host/rooms/${code}/call-next`, {
      method: 'POST',
      hostKey,
      body: {}
    });
    assert.equal(called.response.status, 200);
    assert.equal(called.data.current.number, 1);
    assert.equal(called.data.current.status, 'called');

    const duplicateCall = await call(base, `/api/host/rooms/${code}/call-next`, {
      method: 'POST',
      hostKey,
      body: {}
    });
    assert.equal(duplicateCall.response.status, 409);

    const ticket = await call(base, `/api/entries/${first.data.ticket.entry.id}?token=${first.data.token}`);
    assert.equal(ticket.data.entry.status, 'called');

    const coming = await call(base, `/api/entries/${first.data.ticket.entry.id}/coming`, {
      method: 'POST',
      entryToken: first.data.token,
      body: {}
    });
    assert.equal(coming.data.entry.status, 'coming');

    const arrived = await call(base, `/api/host/rooms/${code}/entries/${first.data.ticket.entry.id}/arrive`, {
      method: 'POST',
      hostKey,
      body: {}
    });
    assert.equal(arrived.data.current.status, 'serving');
    assert.ok(arrived.data.current.servingAt);

    const done = await call(base, `/api/host/rooms/${code}/entries/${first.data.ticket.entry.id}/done`, {
      method: 'POST',
      hostKey,
      body: { callNext: true }
    });
    assert.equal(done.data.current.number, 2);
    assert.equal(done.data.current.status, 'called');
    assert.equal(done.data.stats.done, 1);

    const wrongToken = await call(base, `/api/entries/${first.data.ticket.entry.id}?token=nope`);
    assert.equal(wrongToken.response.status, 401);

    const cancelled = await call(base, `/api/entries/${third.data.ticket.entry.id}/cancel`, {
      method: 'POST',
      entryToken: third.data.token,
      body: {}
    });
    assert.equal(cancelled.response.status, 200);

    const hostAfter = await call(base, `/api/host/rooms/${code}`, { hostKey });
    assert.equal(hostAfter.data.stats.waiting, 0);
    assert.equal(hostAfter.data.entries.length, 2);

    const qr = await call(base, `/api/rooms/${code}/qr.png?size=320`);
    assert.equal(qr.response.status, 200);
    assert.equal(qr.response.headers.get('content-type'), 'image/png');
    const bytes = new Uint8Array(qr.data);
    assert.deepEqual([...bytes.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

    const paused = await call(base, `/api/host/rooms/${code}/status`, {
      method: 'POST',
      hostKey,
      body: { status: 'paused' }
    });
    assert.equal(paused.data.room.status, 'paused');

    const rejected = await call(base, `/api/rooms/${code}/entries`, {
      method: 'POST',
      body: { name: 'สาย', year: 'y1' }
    });
    assert.equal(rejected.response.status, 409);
    assert.match(rejected.data.error, /ปิดรับคิว/);

    await closeApp(app, server);
    ({ app, server, base } = await startApp(dataDir));

    const resumed = await call(base, `/api/host/rooms/${code}`, { hostKey });
    assert.equal(resumed.response.status, 200);
    assert.equal(resumed.data.room.name, 'บูธรับปริญญา วิทย์ศึกษา');
    assert.equal(resumed.data.entries.length, 2);
    assert.equal(resumed.data.stats.done, 1);
  } finally {
    await closeApp(app, server);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
