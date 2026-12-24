// Several models look at one photo, and code (not another model) compares their answers.
//
//   SCAN_TEAM="all"   every provider answers every photo: collects evidence
//   SCAN_TEAM="auto"  only the photos that need it get extra answers, and the work is
//                     shared so no provider's free allowance is used up first
//
// This is a test: the result is written to the scan log and the user keeps seeing
// Gemini's answer. Photos go to other companies, so only accounts named in
// SCAN_TEAM_USERS take part. Guide: docs/scan-team.md

const { sameName, isFood, savedFoods } = require('./shadowScan');

const LOW_CONFIDENCE = 0.7;
const SHORT_COOLDOWN_MS = 60_000;

/** Reads the settings; anything incomplete means off. */
function teamSettings(env) {
  const mode = String(env.SCAN_TEAM || '').trim().toLowerCase();
  const users = new Set(String(env.SCAN_TEAM_USERS || '').toLowerCase().split(',').map((email) => email.trim()).filter(Boolean));
  return { mode: ['all', 'auto'].includes(mode) && users.size ? mode : 'off', users };
}

/** Our classifier's answer as a vote: only when it is sure and knows the exact food. */
function ownVote(shadow) {
  const [first] = shadow?.status === 'ok' && shadow.trusted ? shadow.predictions : [];
  return first?.match === 'exact' && first.foodId ? first : null;
}

/**
 * What kind of photo is this, and how many more opinions does it need?
 * `items` are Gemini's dishes as logged: { name_th, confidence, foodId, dbNameTh }.
 */
function chooseCase(items, shadow) {
  // One name per helper can't settle a plate with several dishes.
  if (items.length > 1) return { name: 'several-dishes', helpers: 0 };
  const [gemini] = items;
  const own = ownVote(shadow);
  if (own && isFood(own, { foodId: gemini.foodId, name: gemini.dbNameTh })) return { name: 'agree', helpers: 0 };
  if (!gemini.foodId) return { name: 'no-food-match', helpers: 2 };
  if (own) return { name: 'disagree', helpers: 1 };
  if (gemini.confidence < LOW_CONFIDENCE) return { name: 'unsure', helpers: 2 };
  return { name: 'gemini-only', helpers: 0 };
}

/**
 * One vote per opinion; the most votes win and Gemini's answer wins a tie.
 * Opinions: [{ source, foodId, dbNameTh, nameTh }]. Returns { foodId, nameTh, votes, of }.
 */
function combine(opinions) {
  const groups = [];
  for (const opinion of opinions) {
    const name = opinion.dbNameTh || opinion.nameTh;
    if (!name) continue;
    const group = groups.find((g) => (g.foodId && g.foodId === opinion.foodId) || sameName(g.nameTh, name));
    if (group) group.sources.push(opinion.source);
    else groups.push({ foodId: opinion.foodId || null, nameTh: name, sources: [opinion.source] });
  }
  if (!groups.length) return null;
  const [winner] = groups.sort((a, b) => b.sources.length - a.sources.length
    || Number(b.sources.includes('gemini')) - Number(a.sources.includes('gemini')));
  return {
    foodId: winner.foodId,
    nameTh: winner.nameTh,
    votes: winner.sources.length,
    of: groups.reduce((sum, group) => sum + group.sources.length, 0),
  };
}

/** Every vote on a logged scan, optionally with only some of the helpers. */
function votesOf(items, shadow, helpers) {
  const own = ownVote(shadow);
  return [
    { source: 'gemini', foodId: items[0].foodId, dbNameTh: items[0].dbNameTh, nameTh: items[0].name_th },
    ...(own ? [{ source: 'own', foodId: own.foodId, dbNameTh: own.dbNameTh, nameTh: own.nameTh }] : []),
    ...helpers.filter((helper) => helper.status === 'ok'),
  ];
}

/**
 * Returns run(items, shadow, photo) → { case, helpers, combined } for the scan log.
 * `ask(provider, photo)` resolves to { nameTh, foodId, dbNameTh } or throws. Never rejects.
 */
function createScanTeam({ mode, providers, ask, now = Date.now }) {
  const used = new Map(providers.map((name) => [name, 0]));
  const restUntil = new Map();
  const awake = () => providers.filter((name) => (restUntil.get(name) || 0) <= now());

  async function opinion(source, photo) {
    used.set(source, used.get(source) + 1);
    const startedAt = now();
    try {
      return { source, status: 'ok', ...await ask(source, photo), latencyMs: now() - startedAt };
    } catch (error) {
      // Out of allowance: leave it alone for a while instead of failing on every photo.
      if (error.status === 429) {
        const daily = /daily|per day/i.test(error.message);
        const pause = daily ? 86_400_000 - (now() % 86_400_000) : (error.retryAfterSeconds * 1000 || SHORT_COOLDOWN_MS);
        restUntil.set(source, now() + pause);
      }
      return { source, status: 'error', error: String(error.message).slice(0, 160), latencyMs: now() - startedAt };
    }
  }

  return async function run(items, shadow, photo) {
    const kind = chooseCase(items, shadow);
    const available = awake();
    const chosen = mode === 'all'
      ? available
      : [...available].sort((a, b) => used.get(a) - used.get(b)).slice(0, kind.helpers);
    const helpers = await Promise.all(chosen.map((name) => opinion(name, photo)));
    const resting = providers.filter((name) => !available.includes(name));
    return { mode, case: kind.name, helpers, resting, combined: items.length === 1 ? combine(votesOf(items, shadow, helpers)) : null };
  };
}

/** Scores every model, the vote, and what "auto" would have done, against the saved foods. */
function summarizeTeam(scans, logs) {
  const { pairs } = savedFoods(scans.filter((scan) => scan.team), logs);
  const sources = {};
  const add = (name, right, latencyMs) => {
    const row = sources[name] || (sources[name] = { answers: 0, right: 0, latencies: [] });
    row.answers += 1;
    if (right) row.right += 1;
    if (Number.isFinite(latencyMs)) row.latencies.push(latencyMs);
  };
  const cases = {};
  const auto = { photos: 0, right: 0, calls: 0, allCalls: 0 };
  for (const { scan, food } of pairs) {
    const { items, shadow, team } = scan;
    add('gemini', isFood(items[0], food));
    if (shadow?.status === 'ok') add('own', isFood(shadow.predictions[0], food), shadow.latencyMs);
    for (const helper of team.helpers) if (helper.status === 'ok') add(helper.source, isFood(helper, food), helper.latencyMs);
    const voteRight = isFood({ foodId: team.combined?.foodId, dbNameTh: team.combined?.nameTh }, food);
    add('vote', voteRight);
    const row = cases[team.case] || (cases[team.case] = { photos: 0, gemini: 0, vote: 0 });
    row.photos += 1;
    if (isFood(items[0], food)) row.gemini += 1;
    if (voteRight) row.vote += 1;
    if (team.mode === 'all') {
      const wanted = team.helpers.slice(0, chooseCase(items, shadow).helpers);
      const answer = combine(votesOf(items, shadow, wanted));
      auto.photos += 1;
      auto.calls += wanted.length;
      auto.allCalls += team.helpers.length;
      if (isFood({ foodId: answer?.foodId, dbNameTh: answer?.nameTh }, food)) auto.right += 1;
    }
  }
  const failures = {};
  for (const scan of scans) for (const helper of scan.team?.helpers || []) if (helper.status !== 'ok') failures[helper.source] = (failures[helper.source] || 0) + 1;
  return { photos: pairs.length, sources, cases, auto, failures };
}

module.exports = { chooseCase, combine, createScanTeam, summarizeTeam, teamSettings };
