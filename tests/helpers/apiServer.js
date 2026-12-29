// Boots server.js against a throwaway in-memory MongoDB for API tests.
// Each test file runs in its own process (node --test), so each gets its own
// database and its own in-memory rate-limit counters.
const crypto = require('crypto');
const { once } = require('events');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { cleanMongoMem } = require('../../scripts/clean-mongo-mem');

const TEST_ENV = {
  AUTH_SECRET: 'test-auth-secret-0123456789abcdef0123456789abcdef',
  ADMIN_EMAIL: 'admin@caltrack.test',
  ADMIN_PASSWORD: 'Admin-Test-Pass-1',
  MONGODB_DB_NAME: 'caltrack-test',
  // Empty so /api/ai/scan can never reach Gemini.
  GEMINI_API_KEY: '',
  // Empty so tests use in-process rate-limit counters, never a Redis from a local .env.
  REDIS_URL: '',
  // Empty so tests never send photos to a classifier from a local .env.
  SHADOW_SCAN_URL: '',
  // Empty so tests never reach the backup scan providers.
  SCAN_BACKUP: '',
  SCAN_TEAM: '',
};

// On a busy machine the replica set sometimes elects no primary within the
// library's 30 s limit; a second try starts a fresh one.
async function startReplicaSet() {
  const start = () => MongoMemoryReplSet.create({ replSet: { count: 1 } });
  return start().catch(start);
}

async function startApiServer({ env = {} } = {}) {
  await cleanMongoMem();
  const mongod = await startReplicaSet();
  // Set before server.js loads: dotenv never overrides existing variables, so
  // values from a local .env (including the real MONGODB_URI) are ignored.
  Object.assign(process.env, TEST_ENV, env, { MONGODB_URI: mongod.getUri() });

  const mongoose = require('mongoose');
  const { app } = require('../../server');
  await mongoose.connect(mongod.getUri(), { dbName: TEST_ENV.MONGODB_DB_NAME });

  // server.js creates the configured admin account from its 'connected' handler.
  const User = mongoose.model('User');
  for (let i = 0; !(await User.exists({ email: TEST_ENV.ADMIN_EMAIL })); i += 1) {
    if (i > 100) throw new Error('admin account was not created');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { token, body, headers: extraHeaders } = {}) {
    const headers = { ...extraHeaders };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      // Non-JSON body; tests read status/headers only.
    }
    return { status: response.status, headers: response.headers, body: json };
  }

  // The AI features need a profile with an age of 18 or over.
  const setAge = (userId, age = 30) => mongoose.model('Profile').updateOne({ userId }, { $set: { age } }, { upsert: true });

  async function stop() {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  }

  return { request, setAge, stop, mongoose, model: (name) => mongoose.model(name), env: TEST_ENV };
}

// The pre-scrypt password format: unsalted HMAC-SHA256 keyed with AUTH_SECRET.
function legacyPasswordHash(password) {
  return crypto.createHmac('sha256', TEST_ENV.AUTH_SECRET).update(password).digest('hex');
}

module.exports = { startApiServer, legacyPasswordHash };
