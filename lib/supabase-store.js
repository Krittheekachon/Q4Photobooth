'use strict';

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const LOCK_MS = 8000;
const WAIT_MS = 22000;
const CAS_RETRIES = 80;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Vercel-safe store. Queue state is one JSONB row and all writes take a short
 * Postgres lease lock, so 50 simultaneous bookings are serialized instead of
 * overwriting each other. If a function crashes, the lock expires by itself.
 */
function createSupabaseStore(options = {}) {
  const url = options.url || process.env.SUPABASE_URL;
  const key = options.serviceRoleKey || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!options.client && (!url || !key)) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for Vercel/Supabase mode'
    );
  }

  const supabase =
    options.client ||
    createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

  async function readRow() {
    const { data, error } = await supabase
      .from('app_state')
      .select('data,version')
      .eq('id', 1)
      .maybeSingle();

    if (error) throw new Error(`Supabase read failed: ${error.message}`);
    if (data) return data;

    const initial = { rooms: {} };
    const { error: insertError } = await supabase
      .from('app_state')
      .insert({ id: 1, data: initial, version: 0 });

    if (insertError && insertError.code !== '23505') {
      throw new Error(`Supabase init failed: ${insertError.message}`);
    }

    const { data: created, error: createdError } = await supabase
      .from('app_state')
      .select('data,version')
      .eq('id', 1)
      .single();

    if (createdError) throw new Error(`Supabase read failed: ${createdError.message}`);
    return created;
  }

  async function acquire(owner) {
    const deadline = Date.now() + WAIT_MS;
    const until = new Date(Date.now() + LOCK_MS).toISOString();

    while (Date.now() < deadline) {
      const now = new Date().toISOString();
      const lockPatch = { lock_owner: owner, lock_until: until };

      // Fast path: no current lock.
      const { data: free, error: freeError } = await supabase
        .from('app_state')
        .update(lockPatch)
        .eq('id', 1)
        .is('lock_until', null)
        .select('id');
      if (freeError) throw new Error(`Supabase lock failed: ${freeError.message}`);
      if (free && free.length) return;

      // Stale lock from a crashed function.
      const { data: stale, error: staleError } = await supabase
        .from('app_state')
        .update(lockPatch)
        .eq('id', 1)
        .lt('lock_until', now)
        .select('id');
      if (staleError) throw new Error(`Supabase lock failed: ${staleError.message}`);
      if (stale && stale.length) return;

      await sleep(45 + Math.floor(Math.random() * 115));
    }

    throw new Error('ระบบมีผู้ใช้งานหนาแน่น กรุณาลองใหม่อีกครั้ง');
  }

  async function release(owner) {
    try {
      await supabase
        .from('app_state')
        .update({ lock_owner: null, lock_until: null })
        .eq('id', 1)
        .eq('lock_owner', owner);
    } catch {
      /* The lease expires even if release fails. */
    }
  }

  // Compatibility path for projects that already created app_state before the
  // lock columns were added. Upgrade with supabase/schema.sql for lease locking.
  async function mutateCas(fn) {
    for (let attempt = 0; attempt < CAS_RETRIES; attempt += 1) {
      const row = await readRow();
      const draft = structuredClone(row.data || { rooms: {} });
      const result = await fn(draft);
      const nextVersion = Number(row.version) + 1;

      const { data: updated, error } = await supabase
        .from('app_state')
        .update({ data: draft, version: nextVersion })
        .eq('id', 1)
        .eq('version', row.version)
        .select('version');

      if (error) throw new Error(`Supabase write failed: ${error.message}`);
      if (updated && updated.length === 1) return { state: draft, result };
      await sleep(35 + Math.floor(Math.random() * 95));
    }
    throw new Error('ระบบมีผู้ใช้งานหนาแน่น กรุณาลองใหม่อีกครั้ง');
  }

  let lockReady = true;

  return {
    mode: 'supabase',

    async read() {
      const row = await readRow();
      return row.data || { rooms: {} };
    },

    async mutate(fn) {
      if (!lockReady) return mutateCas(fn);

      await readRow();
      const owner = crypto.randomUUID();
      try {
        await acquire(owner);
      } catch (error) {
        if (/lock_owner|lock_until|schema cache/i.test(error.message)) {
          lockReady = false;
          return mutateCas(fn);
        }
        throw error;
      }
      let committed = false;

      try {
        const row = await readRow();
        const draft = structuredClone(row.data || { rooms: {} });
        const result = await fn(draft);
        const nextVersion = Number(row.version) + 1;

        const { data: updated, error } = await supabase
          .from('app_state')
          .update({
            data: draft,
            version: nextVersion,
            lock_owner: null,
            lock_until: null
          })
          .eq('id', 1)
          .eq('lock_owner', owner)
          .select('version');

        if (error) throw new Error(`Supabase write failed: ${error.message}`);
        if (!updated || updated.length !== 1) {
          throw new Error('เขียนข้อมูลคิวไม่สำเร็จ กรุณาลองใหม่');
        }

        committed = true;
        return { state: draft, result };
      } finally {
        if (!committed) await release(owner);
      }
    }
  };
}

module.exports = { createSupabaseStore };
