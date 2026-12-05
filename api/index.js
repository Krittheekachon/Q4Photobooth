'use strict';

const { createApp } = require('../server');
const { createSupabaseStore } = require('../lib/supabase-store');

let app;

try {
  app = createApp({
    store: createSupabaseStore(),
    serverless: true
  });
} catch (error) {
  console.error('[vercel] configuration error:', error.message);
  app = (req, res) => {
    res.status(500).json({
      error:
        'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า Supabase กรุณาตรวจสอบ Environment Variables บน Vercel'
    });
  };
}

module.exports = app;
