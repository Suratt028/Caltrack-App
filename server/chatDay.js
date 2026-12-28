// Lets the chat answer from the signed-in user's own food log, one day at a time.
//
// GET  /api/chat/providers -> { providers: ['cloudflare', 'groq'], consent: { cloudflare: true } }
// PUT  /api/chat/consent   { provider, allow } -> { consent }
// POST /api/chat           { messages, provider, day?: 'YYYY-MM-DD' } -> { reply, day? }
//
// Without `day` nothing about the user is read. With it, the account in the token decides
// whose log that is, and that account must have allowed this provider first. A user id,
// totals or a profile in the request body are never looked at.
const { calculateBMI, withProfileGoals } = require('../src/utils/calculations.js');
const { thaiDate } = require('../src/utils/thaiDate.js');
const { configuredProviders, defaultProvider, isChatProvider } = require('./chat');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_FOODS = 40;
const MAX_NAME_LENGTH = 80;
const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'];

const rounded = (values) => Object.fromEntries(NUTRIENTS.map((key) => [key, Math.round(Number(values[key]) || 0)]));

// Same rule as validateProfile: nobody under 18 or underweight is offered weight loss.
// When the profile can't tell, the careful answer wins.
function mayDiscussWeightLoss(profile) {
  const bmi = calculateBMI(profile?.weightKg, profile?.heightCm);
  return Number(profile?.age) >= 18 && bmi !== null && bmi >= 18.5;
}

/**
 * What the AI gets to know: `facts` is all of the user's data that leaves the server.
 * No name, email, id, age, weight, note or photo.
 */
function buildChatDay({ entries, profile, day, today }) {
  const totals = Object.fromEntries(NUTRIENTS.map((key) => [
    key, entries.reduce((sum, entry) => sum + (Number(entry[key]) || 0), 0),
  ]));
  // Worked out again like the app does, since the saved goals can be out of date.
  const { calorieGoal, macroGoals } = withProfileGoals(profile || {});
  const goals = calorieGoal ? { kcal: calorieGoal, ...macroGoals } : null;
  const compare = (sign) => goals && Object.fromEntries(NUTRIENTS
    .map((key) => [key, Math.round(sign * (goals[key] - totals[key]))])
    .filter(([, amount]) => amount > 0));

  return {
    day,
    avoidWeightLoss: !mayDiscussWeightLoss(profile),
    facts: {
      date: thaiDate(`${day}T00:00`),
      dayStatus: day < today ? 'finished' : 'in progress',
      units: 'kcal, grams',
      eaten: rounded(totals),
      goals: goals && rounded(goals),
      stillLeft: compare(1),
      overGoal: compare(-1),
      foods: entries.slice(0, MAX_FOODS).map((entry) => ({
        meal: entry.meal,
        name: String(entry.name || '').slice(0, MAX_NAME_LENGTH),
        ...rounded(entry),
      })),
      foodsNotListed: Math.max(0, entries.length - MAX_FOODS),
    },
  };
}

function createChatDay({ User, Profile, Log, normalizeFoodLog, isValidDateKey, localDateKey, sendServerError }) {
  async function readConsent(req) {
    // An admin token has no user account behind it, so there is nothing to allow.
    if (!req.user) return {};
    return (await User.findById(req.user.id, { chatConsent: 1 }).lean())?.chatConsent || {};
  }

  const guarded = (handler) => async (req, res, next) => {
    try {
      return await handler(req, res, next);
    } catch (error) {
      return sendServerError(req, res, error);
    }
  };
  const noDiary = (res) => res.status(403).json({ error: 'บัญชีผู้ดูแลระบบไม่มีบันทึกอาหาร', code: 'NO_DIARY' });

  const providers = guarded(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ providers: configuredProviders(), consent: await readConsent(req) });
  });

  const setConsent = guarded(async (req, res) => {
    const { provider, allow } = req.body || {};
    if (!isChatProvider(provider) || typeof allow !== 'boolean') {
      return res.status(400).json({ error: 'ข้อมูลการยินยอมไม่ถูกต้อง' });
    }
    if (!req.user) return noDiary(res);
    await User.updateOne({ _id: req.user.id }, { $set: { [`chatConsent.${provider}`]: allow } });
    return res.json({ consent: await readConsent(req) });
  });

  // Runs before the chat handler, which reads only req.chatDay.
  const load = guarded(async (req, res, next) => {
    const { day, provider = defaultProvider() } = req.body || {};
    if (day == null) return next();
    // A phone's "today" can be a day ahead of ours.
    if (!isValidDateKey(day) || day > localDateKey(new Date(Date.now() + DAY_MS))) {
      return res.status(400).json({ error: 'วันที่ไม่ถูกต้อง', code: 'INVALID_DAY' });
    }
    if (!isChatProvider(provider)) return next(); // the chat handler refuses it
    if (!req.user) return noDiary(res);
    if ((await readConsent(req))[provider] !== true) {
      return res.status(403).json({ error: 'ยังไม่ได้อนุญาตให้ AI อ่านบันทึกอาหาร', code: 'CHAT_CONSENT_REQUIRED' });
    }
    const [profile, logs] = await Promise.all([
      Profile.findOne({ userId: req.user.id }).lean(),
      Log.find({ userId: req.user.id, dateKey: day }).sort({ createdAt: 1 }).lean(),
    ]);
    req.chatDay = buildChatDay({
      entries: logs.map((log) => normalizeFoodLog(log).entry), profile, day, today: localDateKey(),
    });
    return next();
  });

  return { providers, setConsent, load };
}

module.exports = { buildChatDay, createChatDay };
