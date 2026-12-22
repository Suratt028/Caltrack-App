// Shared by the scripts/fetch-*.js downloaders: polite HTTP and safe output.
const fs = require('fs');
const path = require('path');

const TIMEOUT_MS = 60_000;
// A new snapshot holding less than this share of the old one's foods is
// treated as a failed fetch (site down, page layout changed), not as news.
const MIN_KEEP_RATIO = 0.9;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetch() that gives up instead of hanging when a server stops answering. */
function fetchWithTimeout(url, options = {}, timeoutMs = TIMEOUT_MS) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

/** Runs `task`, trying again after a pause when the connection or the server fails (not on 4xx). */
async function withRetry(task, { attempts = 4, delayMs = 3000 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts || (error.status >= 400 && error.status < 500)) throw error;
      await sleep(delayMs * attempt);
    }
  }
}

/** Writes JSON through a temp file, so a crash can't leave a half-written snapshot. */
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(temp, file);
}

const countFoods = (snapshot) => Object.keys(snapshot?.foods || {}).length;

/** Throws when `next` lost too many foods compared with the snapshot already in `file`. */
function assertNotShrinking(file, next, { force = false } = {}) {
  const count = countFoods(next);
  if (count === 0) throw new Error(`nothing fetched; kept the existing ${path.basename(file)}`);
  if (force || !fs.existsSync(file)) return;
  const before = countFoods(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (count < before * MIN_KEEP_RATIO) {
    throw new Error(`only ${count} foods fetched but ${path.basename(file)} has ${before}; kept it. Use --force to overwrite.`);
  }
}

module.exports = { sleep, fetchWithTimeout, withRetry, writeJson, assertNotShrinking };
