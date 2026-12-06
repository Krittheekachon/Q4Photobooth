'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');
const { createApp } = require('../server');
const { createSupabaseStore } = require('../lib/supabase-store');

const testVapid = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = testVapid.publicKey;
process.env.VAPID_PRIVATE_KEY = testVapid.privateKey;

function memoryStore() {
  const state = { rooms: {} };
  return {
    mode: 'supabase',
    async read() {
      return state;
    },
    async mutate(fn) {
      const draft = structuredClone(state);
      const result = await fn(draft);
      Object.assign(state, draft);
      return { state, result };
    }
  };
}

function startServerlessApp() {
  const store = memoryStore();
  const app = createApp({ store, serverless: true });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ app, server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function call(base, pathname, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.hostKey) headers['X-Host-Key'] = options.hostKey;
  const response = await fetch(`${base}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json();
  return { response, data };
}

test('serverless app uses polling mode and keeps the queue flow', async () => {
  const { app, server, base } = await startServerlessApp();
  try {
    const config = await call(base, '/api/config');
    assert.equal(config.data.realtime, 'poll');
    assert.equal(config.data.pollHostMs, 2500);
    assert.ok(config.data.vapidPublicKey);

    const health = await call(base, '/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.data.database.connected, true);

    const created = await call(base, '/api/rooms', {
      method: 'POST',
      body: { name: 'ห้องทดสอบ Vercel', pin: '1357' }
    });
    assert.equal(created.response.status, 201);
    const code = created.data.room.code;
    const hostKey = created.data.hostKey;

    const joined = await call(base, `/api/rooms/${code}/entries`, {
      method: 'POST',
      body: { name: 'มีน', year: 'grad' }
    });
    assert.equal(joined.response.status, 201);

    const stream = await fetch(`${base}/api/rooms/${code}/stream`);
    assert.equal(stream.status, 501);

    const called = await call(base, `/api/host/rooms/${code}/call-next`, {
      method: 'POST',
      hostKey,
      body: {}
    });
    assert.equal(called.data.current.status, 'called');

    const host = await call(base, `/api/host/rooms/${code}`, { hostKey });
    assert.equal(host.data.current.name, 'มีน');
  } finally {
    app.locals.close();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('supabase store retries a version conflict without losing a booking', async () => {
  let row = { data: { rooms: {} }, version: 0 };
  let conflictOnce = true;

  const fake = {
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: structuredClone(row), error: null };
                }
              };
            }
          };
        },
        insert(value) {
          row = { data: value.data, version: value.version || 0 };
          return Promise.resolve({ error: null });
        },
        update(patch) {
          let expected = null;
          return {
            eq(column, value) {
              if (column === 'id') {
                return {
                  eq(nextColumn, nextValue) {
                    expected = nextValue;
                    return {
                      async select() {
                        if (conflictOnce) {
                          conflictOnce = false;
                          row = { ...row, version: row.version + 1 };
                          return { data: [], error: null };
                        }
                        if (Number(expected) !== Number(row.version)) {
                          return { data: [], error: null };
                        }
                        row = { ...row, data: patch.data, version: Number(patch.version) };
                        return { data: [{ version: row.version }], error: null };
                      }
                    };
                  }
                };
              }
              return { select: async () => ({ data: [], error: null }) };
            }
          };
        }
      };
    }
  };

  const store = createSupabaseStore({ client: fake });
  const { result } = await store.mutate((state) => {
    state.rooms.TEST = { code: 'TEST', name: 'ทดสอบ' };
    return 'saved';
  });

  assert.equal(result, 'saved');
  const read = await store.read();
  assert.equal(read.rooms.TEST.name, 'ทดสอบ');
  assert.ok(row.version >= 1);
});
