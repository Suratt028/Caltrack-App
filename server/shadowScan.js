// Shadow test of our own food classifier (ml/serve.py, docs/shadow-scan.md).
//
// While Gemini answers the user, the same photo also goes to our model. Its answer
// is only written to the scan log, so we can measure it on real photos before
// anyone depends on it. It must never slow down, change or break a scan.

const TIMEOUT_MS = 5000;
const MAX_PARALLEL = 4;
const MAX_PREDICTIONS = 5;

const text = (value, max = 120) => (typeof value === 'string' && value ? value.slice(0, max) : null);

function cleanAnswer(answer) {
  const predictions = (Array.isArray(answer?.predictions) ? answer.predictions : [])
    .filter((p) => text(p?.label) && Number.isFinite(p.confidence))
    .slice(0, MAX_PREDICTIONS)
    .map((p) => ({
      label: text(p.label),
      nameTh: text(p.nameTh),
      foodId: text(p.foodId),
      dbNameTh: text(p.dbNameTh, 200),
      match: text(p.match),
      confidence: p.confidence,
    }));
  if (!predictions.length) throw new Error('no predictions in the answer');
  return { model: text(answer.model), trusted: answer.trusted === true, predictions };
}

/**
 * Returns classify(base64, mimeType) → a record for the scan log, or null when `url`
 * is empty (shadow test off). It never rejects: problems come back as status 'error',
 * and photos beyond `maxParallel` at once are 'skipped'.
 */
function createShadowScanner({ url, timeoutMs = TIMEOUT_MS, maxParallel = MAX_PARALLEL, fetchImpl } = {}) {
  const base = String(url || '').trim().replace(/\/+$/, '');
  let running = 0;
  return async function classify(base64, mimeType) {
    if (!base) return null;
    if (running >= maxParallel) return { status: 'skipped' };
    running += 1;
    const startedAt = Date.now();
    try {
      const response = await (fetchImpl || fetch)(`${base}/classify`, {
        method: 'POST',
        headers: { 'Content-Type': mimeType },
        body: Buffer.from(base64, 'base64'),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`classifier HTTP ${response.status}`);
      return { status: 'ok', ...cleanAnswer(await response.json()), latencyMs: Date.now() - startedAt };
    } catch (error) {
      return { status: 'error', error: String(error.cause?.code || error.message).slice(0, 200), latencyMs: Date.now() - startedAt };
    } finally {
      running -= 1;
    }
  };
}

const sameName = (a, b) => {
  const clean = (value) => String(value || '').replace(/[\s,()./-]+/g, '');
  return Boolean(clean(a)) && clean(a) === clean(b);
};
const isFood = (guess, food) => Boolean(guess)
  && ((Boolean(guess.foodId) && String(guess.foodId) === String(food.foodId)) || sameName(guess.dbNameTh, food.name));

/**
 * Pairs scans with the one food the user saved from them: { pairs: [{ scan, food }], left },
 * where `left` counts the scans that can't be scored and why.
 */
function savedFoods(scans, logs) {
  const logByScan = new Map();
  for (const log of logs) {
    const id = log.entry?.aiPredictions?.[0]?.scanLogId;
    if (id && !logByScan.has(String(id))) logByScan.set(String(id), log);
  }
  const pairs = [];
  const left = { notSaved: 0, severalDishes: 0, noDatabaseFood: 0 };
  for (const scan of scans) {
    const log = logByScan.get(String(scan._id));
    // The id comes back through the app, so only trust it for the same person.
    if (!log || !scan.userId || String(log.userId) !== String(scan.userId)) { left.notSaved += 1; continue; }
    const items = log.entry.items || [];
    // Our model names one dish per photo, so plates with several can't be scored.
    if (items.length !== 1 || scan.items?.length !== 1) { left.severalDishes += 1; continue; }
    if (!items[0].foodId) { left.noDatabaseFood += 1; continue; }
    pairs.push({ scan, food: items[0] });
  }
  return { pairs, left };
}

/**
 * Compares both AIs with the food the user saved.
 * @param {object[]} scans scanLogs rows with `shadow`
 * @param {object[]} logs  food logs whose entry.aiPredictions carry a scanLogId
 * @param {Set<string>} knownFoodIds foods our model has a label for
 */
function summarizeShadowScans(scans, logs, knownFoodIds) {
  const count = (list, test) => list.filter(test).length;
  const answered = scans.filter((scan) => scan.shadow?.status === 'ok');

  const { pairs, left } = savedFoods(answered, logs);
  const cases = pairs.map(({ scan, food }) => {
    const [first] = scan.shadow.predictions;
    return {
      food: { foodId: String(food.foodId), name: food.name },
      known: knownFoodIds.has(String(food.foodId)),
      trusted: scan.shadow.trusted,
      model: first,
      modelRight: isFood(first, food),
      modelTop5: scan.shadow.predictions.some((p) => isFood(p, food)),
      geminiName: scan.items[0].name_th,
      geminiRight: isFood(scan.items[0], food),
    };
  });

  const score = (list) => ({
    photos: list.length,
    model: count(list, (c) => c.modelRight),
    modelTop5: count(list, (c) => c.modelTop5),
    gemini: count(list, (c) => c.geminiRight),
    onlyModel: count(list, (c) => c.modelRight && !c.geminiRight),
    onlyGemini: count(list, (c) => !c.modelRight && c.geminiRight),
  });
  const latencies = answered.map((scan) => scan.shadow.latencyMs).filter(Number.isFinite).sort((a, b) => a - b);
  return {
    scans: scans.length,
    answered: answered.length,
    errors: count(scans, (scan) => scan.shadow?.status === 'error'),
    skipped: count(scans, (scan) => scan.shadow?.status === 'skipped'),
    models: [...new Set(answered.map((scan) => scan.shadow.model).filter(Boolean))],
    medianLatencyMs: latencies.length ? latencies[Math.floor(latencies.length / 2)] : null,
    left,
    all: score(cases),
    trusted: score(cases.filter((c) => c.trusted)),
    // Dishes it was never taught: every trusted answer here is a confident mistake.
    unknownDishes: { photos: count(cases, (c) => !c.known), trusted: count(cases, (c) => !c.known && c.trusted) },
    disagreements: cases.filter((c) => c.modelRight !== c.geminiRight || (!c.modelRight && c.trusted)),
  };
}

module.exports = { createShadowScanner, isFood, sameName, savedFoods, summarizeShadowScans };
