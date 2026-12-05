'use strict';

const fs = require('fs');
const path = require('path');

function loadState(file) {
  if (!fs.existsSync(file)) return { rooms: {} };
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || !parsed.rooms) return { rooms: {} };
  return parsed;
}

/**
 * The original single-process store. Good for a laptop, VPS or Docker host:
 * writes are serialized in-process and persisted to a JSON file.
 */
function createLocalStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'state.json');
  let db = loadState(file);
  let queue = Promise.resolve();

  return {
    mode: 'local',

    async read() {
      return db;
    },

    mutate(fn) {
      const run = queue.then(async () => {
        const draft = structuredClone(db);
        const result = await fn(draft);
        const temp = `${file}.tmp`;
        fs.writeFileSync(temp, JSON.stringify(draft));
        fs.renameSync(temp, file);
        db = draft;
        return { state: db, result };
      });
      queue = run.catch(() => {});
      return run;
    }
  };
}

module.exports = { createLocalStore };
