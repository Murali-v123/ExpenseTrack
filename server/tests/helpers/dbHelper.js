const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const path = require('path');

let replSet = null;

// Pinned MongoDB binary version (7.0.x)
const MONGODB_VERSION = '7.0.14';

/**
 * Start MongoMemoryReplSet pinned to 7.0.x and connect mongoose.
 * Documents: Pinned to 7.0.14. Atlas compatibility remains unverified.
 */
async function connectTestReplSet() {
  if (replSet) {
    return mongoose.connection;
  }

  // Ensure MONGOMS_DOWNLOAD_DIR is configured
  const downloadDir = process.env.MONGOMS_DOWNLOAD_DIR || path.resolve(__dirname, '../../.mongodb-binaries');
  process.env.MONGOMS_DOWNLOAD_DIR = downloadDir;
  process.env.MONGOMS_VERSION = MONGODB_VERSION;

  replSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: 'wiredTiger',
    },
    binary: {
      version: MONGODB_VERSION,
      downloadDir,
    },
  });

  const uri = replSet.getUri();
  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
}

/**
 * Clear all collection documents between tests.
 */
async function clearDatabase() {
  if (mongoose.connection.readyState === 1) {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  }
}

/**
 * Disconnect mongoose and stop replica set.
 */
async function closeDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

module.exports = {
  MONGODB_VERSION,
  connectTestReplSet,
  clearDatabase,
  closeDatabase,
};
