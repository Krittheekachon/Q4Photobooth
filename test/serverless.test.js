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

test('supabase store serializes 50 concurrent bookings without losing one', async () => {
  let row = {
    id: 1,
    data: { rooms: {} },
    version: 0,
    lock_owner: null,
    lock_until: null
  };

  function matches(filters) {
    return filters.every(([kind, column, value]) => {
      if (column === 'id') return Number(value) === 1;
      if (column === 'lock_owner') return row.lock_owner === value;
      if (column === 'lock_until' && kind === 'is') return row.lock_until === null;
      if (column === 'lock_until' && kind === 'lt') {
        return Boolean(row.lock_until) && new Date(row.lock_until) < new Date(value);
      }
      return false;
    });
  }

  function updateBuilder(patch) {
    const filters = [];
    const builder = {
      eq(column, value) {
        filters.push(['eq', column, value]);
        return builder;
      },
      is(column, value) {
        filters.push(['is', column, value]);
        return builder;
      },
      lt(column, value) {
        filters.push(['lt', column, value]);
        return builder;
      },
      select(columns) {
        return Promise.resolve(applyUpdate(columns));
      },
      then(resolve, reject) {
        return Promise.resolve(applyUpdate(null)).then(resolve, reject);
      }
    };

    function applyUpdate(columns) {
      if (!matches(filters)) return { data: [], error: null };
      Object.assign(row, patch);
      if (columns === 'version') return { data: [{ version: row.version }], error: null };
      if (columns === 'id') return { data: [{ id: 1 }], error: null };
      return { data: null, error: null };
    }

    return builder;
  }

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
          row = { ...row, data: value.data, version: value.version || 0 };
          return Promise.resolve({ error: null });
        },
        update(patch) {
          return updateBuilder(patch);
        }
      };
    }
  };

  const store = createSupabaseStore({ client: fake });
  await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      store.mutate((state) => {
        state.rooms[`ROOM_${index}`] = { code: `R${index}`, name: `คิว ${index}` };
      })
    )
  );

  const read = await store.read();
  assert.equal(Object.keys(read.rooms).length, 50);
  assert.equal(row.lock_owner, null);
  assert.equal(row.lock_until, null);
});
