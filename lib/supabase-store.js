'use strict';

const { createClient } = require('@supabase/supabase-js');

const RETRY_LIMIT = 10;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Vercel-safe store. The whole queue state lives in one JSONB row and every
 * mutation is a compare-and-swap on `version`. Two simultaneous bookings may
 * collide once; the loser retries with fresh state instead of losing a queue.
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

  return {
    mode: 'supabase',

    async read() {
      const row = await readRow();
      return row.data || { rooms: {} };
    },

    async mutate(fn) {
      for (let attempt = 0; attempt < RETRY_LIMIT; attempt += 1) {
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
        if (updated && updated.length === 1) {
          return { state: draft, result };
        }

        await sleep(25 + Math.floor(Math.random() * 75));
      }

      throw new Error('มีคนอัปเดตคิวพร้อมกัน กรุณาลองใหม่อีกครั้ง');
    }
  };
}

module.exports = { createSupabaseStore };
