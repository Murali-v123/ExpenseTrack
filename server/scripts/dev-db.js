#!/usr/bin/env node
/**
 * P11 — Persistent Local Dev Database
 *
 * Starts a MongoMemoryReplSet that persists to server/.local/devdb/
 * so data survives restarts between dev sessions.
 *
 * Usage:
 *   node server/scripts/dev-db.js           # start and print URI
 *   node server/scripts/dev-db.js --stop    # stop any running instance
 *
 * Safety: Never connects to Atlas.  assertSafeDatabase() is NOT called here
 * because the URI is local by definition.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const LOCAL_DIR = path.resolve(__dirname, '../.local/devdb');
const URI_FILE  = path.resolve(__dirname, '../.local/devdb-uri.txt');

async function start() {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });

  console.log('[dev-db] Starting persistent local replica-set…');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ dbPath: LOCAL_DIR, storageEngine: 'wiredTiger' }],
  });

  const uri = replSet.getUri();
  fs.writeFileSync(URI_FILE, uri, 'utf8');
  console.log('[dev-db] Ready:', uri);
  console.log('[dev-db] URI saved to', URI_FILE);
  console.log('[dev-db] Press Ctrl+C to stop.');

  process.on('SIGINT', async () => {
    console.log('\n[dev-db] Stopping…');
    await replSet.stop({ doCleanup: false }); // keep data
    console.log('[dev-db] Stopped. Data preserved in', LOCAL_DIR);
    process.exit(0);
  });

  // Keep process alive
  await new Promise(() => {});
}

start().catch((err) => {
  console.error('[dev-db] Fatal:', err.message);
  process.exit(1);
});
