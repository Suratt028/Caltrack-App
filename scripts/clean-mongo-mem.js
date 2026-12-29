// mongodb-memory-server only deletes its ~200 MB temp folder on a clean stop().
// A killed process (always the case for a stopped dev server on Windows) leaves
// it behind, so each start sweeps the leftovers of earlier runs instead.
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const HOUR_MS = 60 * 60 * 1000;

// A running mongod keeps its PID in mongod.lock (on Windows the file may also be
// unreadable). A killed one leaves its old PID there; a clean stop empties it.
async function isInUse(dir) {
  let pid;
  try {
    pid = Number.parseInt(await fs.readFile(path.join(dir, 'mongod.lock'), 'utf8'), 10);
  } catch (err) {
    return err.code !== 'ENOENT';
  }
  if (!(pid > 0)) return false;
  try {
    process.kill(pid, 0); // signal 0 only checks that the process exists
    return true;
  } catch (err) {
    return err.code !== 'ESRCH';
  }
}

// Deletes unused mongo-mem-* folders older than maxAgeMs and returns their names.
// Never throws: a failed sweep must not stop the tests or the dev server.
async function cleanMongoMem({ tmpDir = os.tmpdir(), maxAgeMs = HOUR_MS } = {}) {
  const removed = [];
  const entries = await fs.readdir(tmpDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith('mongo-mem-')) continue;
    const dir = path.join(tmpDir, entry.name);
    try {
      if (Date.now() - (await fs.stat(dir)).mtimeMs < maxAgeMs || (await isInUse(dir))) continue;
      // Windows refuses to rename a folder with open files, so a database that is
      // still in use is never half deleted. The name keeps its prefix, so an
      // interrupted delete is picked up next time.
      const stale = `${dir}.stale`;
      await fs.rename(dir, stale);
      await fs.rm(stale, { recursive: true, force: true });
      removed.push(entry.name);
    } catch {
      // In use, or already removed by another test file sweeping in parallel.
    }
  }
  return removed;
}

module.exports = { cleanMongoMem };
