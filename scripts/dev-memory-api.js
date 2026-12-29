// Runs server.js against a throwaway in-memory MongoDB on PORT (default 3099),
// for trying auth flows (e.g. forgot password) without touching the real database.
// Reset codes are printed to this console because SMTP_HOST is cleared.
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { cleanMongoMem } = require('./clean-mongo-mem');

(async () => {
  await cleanMongoMem();
  // A replica set, like Atlas: server.js uses transactions, which a standalone MongoDB refuses.
  const mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    MONGODB_URI: mongod.getUri(),
    MONGODB_DB_NAME: 'caltrack-dev-memory',
    SMTP_HOST: '',
    GEMINI_API_KEY: '',
    SCAN_BACKUP: '',
    SCAN_TEAM: '',
  });
  const port = Number(process.env.DEV_MEMORY_API_PORT) || 3099;
  const mongoose = require('mongoose');
  const { app } = require('../server');
  await mongoose.connect(mongod.getUri(), { dbName: process.env.MONGODB_DB_NAME });
  app.listen(port, () => console.log(`🧪 In-memory API on http://localhost:${port}/api`));
})();
