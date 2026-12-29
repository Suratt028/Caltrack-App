// Leftover mongodb-memory-server folders must be removed without touching a
// database that is still running, or anything else in the temp folder.
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanMongoMem } = require('../scripts/clean-mongo-mem');

let tmpDir;
beforeEach(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clean-mongo-mem-test-')); });
afterEach(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

function addDir(name, { lock, ageHours = 2 } = {}) {
  const dir = path.join(tmpDir, name);
  fs.mkdirSync(path.join(dir, 'journal'), { recursive: true });
  if (lock !== undefined) fs.writeFileSync(path.join(dir, 'mongod.lock'), lock);
  const time = new Date(Date.now() - ageHours * 3600 * 1000);
  fs.utimesSync(dir, time, time);
}
const deadPid = () => String(spawnSync(process.execPath, ['-e', '']).pid);

test('removes old folders of killed, cleanly stopped and half-started databases', async () => {
  addDir('mongo-mem-killed', { lock: `${deadPid()}\n` });
  addDir('mongo-mem-stopped', { lock: '' });
  addDir('mongo-mem-nolock');
  addDir('mongo-mem-half.stale');
  assert.equal((await cleanMongoMem({ tmpDir })).length, 4);
  assert.deepEqual(fs.readdirSync(tmpDir), []);
});

test('keeps running databases, recent folders and unrelated folders', async () => {
  addDir('mongo-mem-running', { lock: `${process.pid}\n` });
  addDir('mongo-mem-recent', { ageHours: 0 });
  addDir('something-else');
  assert.deepEqual(await cleanMongoMem({ tmpDir }), []);
  assert.equal(fs.readdirSync(tmpDir).length, 3);
});

test('parallel sweeps, as from parallel test files, remove everything', async () => {
  for (let i = 0; i < 5; i += 1) addDir(`mongo-mem-${i}`, { lock: '' });
  await Promise.all([1, 2, 3].map(() => cleanMongoMem({ tmpDir })));
  assert.deepEqual(fs.readdirSync(tmpDir), []);
});

test('a missing temp folder is not an error', async () => {
  assert.deepEqual(await cleanMongoMem({ tmpDir: path.join(tmpDir, 'missing') }), []);
});
