'use strict';

// Local stand-in for Vercel: static files + serverless API + polling, with a
// memory store instead of Supabase. Useful for checking the deployed UX.
const express = require('express');
const path = require('path');
const { createApp } = require('../server');

const state = { rooms: {} };
const store = {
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

const apiApp = createApp({ store, serverless: true });
const app = express();
app.use(apiApp);
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

const port = Number(process.env.PORT) || 3100;
app.listen(port, '127.0.0.1', () => {
  console.log(`Serverless preview: http://localhost:${port}/host`);
});
