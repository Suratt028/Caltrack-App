require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');

const { addNutritionTotals, scaleNutrition } = require('./server/nutritionMath');
const { getGeminiScanError } = require('./server/geminiScanError');
const { requestWithGeminiFallback } = require('./server/geminiScanRequest');
const { createPasswordResetMailer } = require('./server/passwordResetMail');
const {
  candidateSearchTerms,
  englishWords,
  spellingRegexSource,
  looseNameRegexSource,
  queryWords,
  thaiNameVariants,
  rankFoodCandidates,
  rankSearchResults,
  isConfidentMatch,
} = require('./server/foodMatching');

const { reserveScanSlot } = require('./server/scanQuota');
const { createShadowScanner } = require('./server/shadowScan');
const { buildFuzzyIndex } = require('./server/fuzzySearch');
const { DEFAULT_SCAN_PROMPT, SHORT_RESPONSE_SCHEMA, SHORT_SCAN_PROMPT, geminiScanBody, parseScanJson } = require('./server/scanPrompt');
const { backupProviders, canBackupHelp, requestScan, scanWithBackups } = require('./server/backupScan');
const { createScanTeam, teamSettings } = require('./server/scanTeam');
const { MEAL_TEXT_MODEL, mealTextBody, parseMeal } = require('./server/mealParser');
const { splitScanToppings } = require('./server/scanToppings');
const { SPEECH_MODEL, readRecording, readSpeechAnswer, speechBody } = require('./server/speechText');
const { ADULT_HEADER, aiAgeProblem, guestAgeProblem } = require('./src/utils/aiAge');
const { MAX_TEXT_LENGTH: MEAL_TEXT_MAX_LENGTH } = require('./src/utils/mealText');
const { FOCUS_MACROS, rankFoodsByFocus } = require('./server/foodFocus');
const {
  KINDS: ANNOUNCEMENT_KINDS,
  announcementStatus,
  validateAnnouncement,
  visibleAnnouncements,
} = require('./server/announcements');
const { createRateLimiter } = require('./server/rateLimit');
const { createChatHandler } = require('./server/chat');
const { createChatDay } = require('./server/chatDay');
const { createChatFoods } = require('./server/chatFoods');
const { createChatHistory } = require('./server/chatHistory');
const { createRedisClient } = require('./server/redisClient');
const { bodyCheckProblem } = require('./server/bodyCheck');
const { createWebApp } = require('./server/webApp');
const { productionProblems } = require('./server/productionCheck');
const { profileProblem } = require('./server/profileRules');

// Optional. Shares rate-limit counters across server instances (see server/rateLimit.js).
const redisClient = createRedisClient(process.env.REDIS_URL);

const app = express();
// Behind a load balancer or reverse proxy, req.ip is the proxy's address unless
// Express is told to trust X-Forwarded-For; then every user would share one
// rate-limit bucket. Set TRUST_PROXY to the number of proxy hops (e.g. 1).
// Leave it unset when clients connect directly, or anyone could fake their IP.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
}
// CORS_ORIGINS: comma-separated sites allowed to call the API from a browser; "none" when the
// web app comes from this server (same address). Empty = any site. Phones are not affected.
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);
app.use(cors({ origin: corsOrigins.length ? corsOrigins : '*' }));
// Before maintenance mode, so the app can still open and explain the pause.
if (process.env.SERVE_WEB) app.use(createWebApp(require('path').join(__dirname, 'dist')));
// Only the scan route takes photos, so only it gets the big body limit, and it
// parses after requireUser so anonymous callers can't make us buffer 10 MB.
const SCAN_PATH = '/api/ai/scan';
// Guest trial scan: parsed after its per-IP limit, with a smaller cap
// (the app sends a ~1024 px JPEG, well under 2 MB as base64).
const TRIAL_SCAN_PATH = '/api/ai/scan/trial';
const defaultJsonBody = express.json({ limit: '1mb' });
const scanJsonBody = express.json({ limit: '10mb' });
const trialScanJsonBody = express.json({ limit: '2mb' });
app.use((req, res, next) => (
  req.path === SCAN_PATH || req.path === TRIAL_SCAN_PATH ? next() : defaultJsonBody(req, res, next)
));
app.use(express.urlencoded({ extended: false }));

// Maintenance mode (Admin → Settings): block the app's API while keeping the
// admin console, health checks and sign-in reachable.
// Announcements stay readable so the app can explain a planned maintenance window.
const MAINTENANCE_ALLOWED = ['/health', '/api/health', '/api/admin', '/api/auth/login', '/api/diagnostics', '/api/announcements'];
app.use(async (req, res, next) => {
  if (MAINTENANCE_ALLOWED.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`))) return next();
  try {
    const { maintenanceMode } = await getSystemSettings();
    if (maintenanceMode) {
      return res.status(503).json({ error: 'ระบบปิดปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง', code: 'MAINTENANCE' });
    }
  } catch (error) {
    console.warn('System settings check failed:', error.message);
  }
  return next();
});

const dbName = process.env.MONGODB_DB_NAME || 'caltrack';
const mongoUser = process.env.MONGODB_USERNAME;
const mongoPassword = process.env.MONGODB_PASSWORD;
const mongoHost = process.env.MONGODB_HOST || 'cluster0.eef27bu.mongodb.net';
const authSecret = process.env.AUTH_SECRET || 'dev-secret-change-me';
const adminEmail = (process.env.ADMIN_EMAIL || 'admin@caltrack.app').trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@1234';
const adminDisplayName = process.env.ADMIN_DISPLAY_NAME || 'CalTrack Administrator';
// The fallbacks above are public (they are in the repo), so anyone could sign
// admin tokens or log in as admin. Fine for local dev only.
const PLACEHOLDER_SECRETS = ['dev-secret-change-me', 'change-me-in-production'];
if (!process.env.AUTH_SECRET || PLACEHOLDER_SECRETS.includes(process.env.AUTH_SECRET)) {
  console.warn('⚠️  AUTH_SECRET is not set or is a placeholder; anyone could forge sign-in tokens. Set a random value before deploying.');
} else if (Buffer.byteLength(process.env.AUTH_SECRET) < 32) {
  console.warn('⚠️  AUTH_SECRET is shorter than 32 characters; use a longer random value (e.g. `openssl rand -hex 32`).');
}
if (!process.env.ADMIN_PASSWORD) {
  console.warn('⚠️  ADMIN_PASSWORD is not set; the admin account uses a public default password. Set it before deploying.');
}
const googleOAuthClientIds = (process.env.GOOGLE_OAUTH_CLIENT_IDS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const appleOAuthClientIds = (process.env.APPLE_OAUTH_CLIENT_IDS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const appleServiceId = process.env.APPLE_SERVICE_ID;
const appleRedirectUri = process.env.APPLE_REDIRECT_URI;
const googleOAuthClient = new OAuth2Client();
// Server-only. Never read an EXPO_PUBLIC_* key here: those are bundled into the app.
const geminiApiKey = process.env.GEMINI_API_KEY || '';
// Optional other providers, asked in this order only after every Gemini model failed.
// Keys alone don't switch them on: scripts/measure-backup-scan.js uses the same ones.
const scanBackups = backupProviders(process.env);
const BACKUP_TASK = { prompt: SHORT_SCAN_PROMPT, schema: SHORT_RESPONSE_SCHEMA };
// The app gives up on a scan after 90 s (src/services/aiVisionService.js).
const SCAN_BUDGET_MS = 85_000;
// Gemini 3.6 Flash took 34 s for half of the test photos (docs/backup-scan.md). One slow
// model must still leave the next one time to answer.
const GEMINI_TIMEOUT_MS = 45_000;
const configuredGeminiScanModels = [...new Set(
  (process.env.GEMINI_SCAN_MODELS || 'gemini-3.6-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean)
)];
const geminiScanModels = configuredGeminiScanModels.length > 0
  ? configuredGeminiScanModels
  : ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

const uri =
  process.env.MONGODB_URI ||
  (mongoUser && mongoPassword
    ? `mongodb+srv://${encodeURIComponent(mongoUser)}:${encodeURIComponent(mongoPassword)}@${mongoHost}/${dbName}?retryWrites=true&w=majority&appName=Cluster0`
    : undefined);

if (!uri) {
  console.error('❌ Missing MONGODB_URI in environment');
}

let isMongoReady = false;

async function requestGemini(url, body, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await response.json();
    if (response.ok) return data;
    const error = new Error(data?.error?.message || `Gemini HTTP ${response.status}`);
    error.status = response.status;
    error.code = data?.error?.status || data?.error?.code;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// isMongoReady follows the driver's connection events, so it recovers after a
// network drop (the driver reconnects by itself). If the very first connect
// fails, connectMongo keeps retrying with backoff instead of staying down
// until someone restarts the server.
const MONGO_RETRY_START_MS = 2000;
const MONGO_RETRY_MAX_MS = 60 * 1000;
let mongoRetryDelayMs = MONGO_RETRY_START_MS;
let adminAccountEnsured = false;

function onMongoUp(event) {
  const wasReady = isMongoReady;
  isMongoReady = true;
  mongoRetryDelayMs = MONGO_RETRY_START_MS;
  if (!wasReady) console.log(`✅ MongoDB ${event}`);
  if (!adminAccountEnsured) {
    adminAccountEnsured = true;
    ensureAdminAccount().catch((error) => {
      adminAccountEnsured = false;
      console.error('❌ Admin account setup failed:', error.message);
    });
  }
}

mongoose.connection.on('connected', () => onMongoUp('connected'));
mongoose.connection.on('reconnected', () => onMongoUp('reconnected'));
mongoose.connection.on('disconnected', () => {
  if (isMongoReady) console.warn('⚠️ MongoDB disconnected; the driver will try to reconnect');
  isMongoReady = false;
});

async function connectMongo() {
  if (!uri) return;
  try {
    await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    });
  } catch (err) {
    isMongoReady = false;
    console.error(`❌ MongoDB connection error: ${err.message} (retrying in ${mongoRetryDelayMs / 1000}s)`);
    setTimeout(connectMongo, mongoRetryDelayMs);
    mongoRetryDelayMs = Math.min(mongoRetryDelayMs * 2, MONGO_RETRY_MAX_MS);
  }
}

// Schema Definitions
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: false },
  googleId: { type: String, unique: true, sparse: true },
  appleId: { type: String, unique: true, sparse: true },
  displayName: String,
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  // Which AI providers may read this account's food log in the chat, e.g. { gemini: true }.
  chatConsent: { type: Map, of: Boolean, default: undefined, select: false },
  createdAt: { type: Date, default: Date.now },
});

const profileSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  name: String,
  gender: String,
  age: Number,
  heightCm: Number,
  weightKg: Number,
  activityLevel: String,
  workActivityLevel: String,
  exerciseDaysPerWeek: Number,
  exerciseMinutes: Number,
  exerciseIntensity: String,
  goal: String,
  targetWeightKg: Number,
  // Day key when weight and height were last checked together (server/bodyCheck.js).
  bodyCheckedOn: String,
  kcalGoal: Number,
  proteinGoal: Number,
  carbsGoal: Number,
  fatGoal: Number,
  updatedAt: { type: Date, default: Date.now },
});

const logSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  // Id the app made for this entry; a retried POST with the same one returns the
  // first log instead of saving a duplicate. Older logs don't have it.
  clientId: { type: String },
  // Fingerprint of the POST that made this log, so a clientId reused for different
  // food is refused instead of being answered with the old log. Internal only.
  clientHash: { type: String, select: false },
  dateKey: String,
  entry: Object,
  createdAt: { type: Date, default: Date.now },
});
// Every diary read is "this user's logs", optionally for a date range.
logSchema.index({ userId: 1, dateKey: -1, createdAt: -1 });
logSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);

const weightLogSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  dateKey: { type: String, required: true },
  weightKg: { type: Number, required: true },
  updatedAt: { type: Date, default: Date.now },
});
weightLogSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

const scanImageSchema = new mongoose.Schema({
  userId: { type: String, required: false },
  imageBase64: { type: String, required: true },
  mimeType: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

// One row per /api/ai/scan request, for the admin "Recent Scan Audit Log".
// Images are not stored here; scanId links to scanImages when the user consented.
const scanLogSchema = new mongoose.Schema({
  userId: { type: String, default: null },
  // Trial scan from the sign-in screen (no account yet).
  guest: { type: Boolean, default: false },
  scanId: { type: String, default: null },
  mimeType: String,
  model: { type: String, default: null },
  status: { type: String, enum: ['success', 'low_conf', 'no_food', 'failed'], required: true },
  // foodId/dbNameTh: the first database match offered for the dish.
  items: [{ _id: false, name_th: String, confidence: Number, foodId: String, dbNameTh: String }],
  // What our own classifier said about the same photo (server/shadowScan.js); never shown to users.
  shadow: { type: Object, default: undefined },
  // The other models' answers and the vote (server/scanTeam.js); never shown to users.
  team: { type: Object, default: undefined },
  topConfidence: { type: Number, default: null },
  latencyMs: Number,
  tokens: { type: Number, default: null },
  error: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});
scanLogSchema.index({ createdAt: -1 });

// Admin-editable settings, one document per key (e.g. 'aiScan').
const appSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: Object,
  updatedBy: String,
  updatedAt: { type: Date, default: Date.now },
});

const ticketSchema = new mongoose.Schema({
  ticketId: { type: String, required: true, unique: true },
  userId: { type: String },
  userEmail: { type: String, required: true },
  topic: { type: String, required: true },
  detail: { type: String, default: '' },
  status: { type: String, enum: ['Open', 'In Progress', 'Resolved'], default: 'Open' },
  createdAt: { type: Date, default: Date.now },
});

const oauthTicketSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

// One pending "forgot password" code per account; Mongo drops it at expiresAt.
const passwordResetSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const userFoodSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  logId: { type: mongoose.Schema.Types.ObjectId },
  dateKey: String,
  foodName: String,
  kcal: { type: Number, default: 0 },
  protein: { type: Number, default: 0 },
  carbs: { type: Number, default: 0 },
  fat: { type: Number, default: 0 },
  fiber: { type: Number, default: 0 },
  sugar: { type: Number, default: 0 },
  sodium: { type: Number, default: 0 },
  source: { type: String, default: 'log' },
  entry: Object,
  createdAt: { type: Date, default: Date.now },
});
// Log edits/deletes update the mirror row by logId.
userFoodSchema.index({ logId: 1 });

const User = mongoose.model('User', userSchema, 'users');
const Profile = mongoose.model('Profile', profileSchema, 'profiles');
const Log = mongoose.model('Log', logSchema, 'logs');
const WeightLog = mongoose.model('WeightLog', weightLogSchema, 'weightLogs');
const ScanImage = mongoose.model('ScanImage', scanImageSchema, 'scanImages');
const ScanLog = mongoose.model('ScanLog', scanLogSchema, 'scanLogs');
const AppSetting = mongoose.model('AppSetting', appSettingSchema, 'appSettings');

// Scheduled notices from the admin console (planned maintenance, app updates…).
const announcementSchema = new mongoose.Schema({
  kind: { type: String, enum: ANNOUNCEMENT_KINDS, default: 'info' },
  title: { type: String, required: true },
  message: { type: String, default: '' },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  notifyFrom: { type: Date, required: true },
  active: { type: Boolean, default: true },
  createdBy: { type: String, default: null },
}, { timestamps: true });
announcementSchema.index({ active: 1, endsAt: 1 });
const Announcement = mongoose.model('Announcement', announcementSchema, 'announcements');

// Admin → Settings. maxFreeScansPerDay: 0 means unlimited.
const DEFAULT_SYSTEM_SETTINGS = { maxFreeScansPerDay: 0, maintenanceMode: false };
const SYSTEM_SETTINGS_TTL_MS = 15 * 1000;
let systemSettingsCache = { value: DEFAULT_SYSTEM_SETTINGS, loadedAt: 0 };

// Cached briefly because the maintenance check runs on every request.
async function getSystemSettings({ fresh = false } = {}) {
  if (!isMongoReady) return systemSettingsCache.value;
  if (!fresh && Date.now() - systemSettingsCache.loadedAt < SYSTEM_SETTINGS_TTL_MS) {
    return systemSettingsCache.value;
  }
  const saved = (await AppSetting.findOne({ key: 'system' }).lean())?.value || {};
  const value = {
    maxFreeScansPerDay: Number.isInteger(saved.maxFreeScansPerDay) && saved.maxFreeScansPerDay >= 0
      ? saved.maxFreeScansPerDay
      : DEFAULT_SYSTEM_SETTINGS.maxFreeScansPerDay,
    maintenanceMode: saved.maintenanceMode === true,
  };
  systemSettingsCache = { value, loadedAt: Date.now() };
  return value;
}

// Admin reports and daily quotas are bucketed by the app's local day.
const REPORT_TIMEZONE = process.env.REPORT_TIMEZONE || 'Asia/Bangkok';

function startOfLocalDay(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: REPORT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const offsetMs = asUtc - Math.floor(date.getTime() / 1000) * 1000;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day) - offsetMs);
}
const Ticket = mongoose.model('Ticket', ticketSchema, 'tickets');
const OAuthTicket = mongoose.model('OAuthTicket', oauthTicketSchema, 'oauthTickets');
const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema, 'passwordResets');
const UserFood = mongoose.model('UserFood', userFoodSchema, 'user.foods');

// Flexible schema: the "foods" collection holds ~1,167 Thai food-composition
// records with many optional micronutrient fields, so we don't lock it down.
const foodSchema = new mongoose.Schema({}, { strict: false });
// foodId is always stored as a string; the unique index makes duplicate admin
// inserts fail with E11000 (reported as "foodId already exists").
foodSchema.index({ foodId: 1 }, { unique: true });
const Food = mongoose.model('Food', foodSchema, 'foods');

// Nutrient fields stored per 100g edible portion (see data/foods.json / seed-foods.js)
const NUTRIENT_FIELDS = [
  'kcal', 'water_g', 'protein_g', 'fat_g', 'carbAvailable_g', 'carbTotal_g', 'fiber_g', 'ash_g',
  'calcium_mg', 'phosphorus_mg', 'magnesium_mg', 'sodium_mg', 'potassium_mg', 'iron_mg', 'copper_mg',
  'zinc_mg', 'iodine_ug', 'betacarotene_ug', 'retinol_ug', 'vitaminA_RAE_ug', 'thiamin_mg',
  'riboflavin_mg', 'niacin_mg', 'vitaminC_mg', 'vitaminE_mg', 'sugar_g', 'cholesterol_mg', 'folate_ug',
];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ?limit= as a whole number from 1 to max; the fallback when missing or not a number.
function parseLimit(value, fallback, max) {
  const limit = parseInt(value, 10);
  return Math.min(Math.max(Number.isFinite(limit) ? limit : fallback, 1), max);
}

function normalizeFoodLog(log) {
  const { clientHash: _internalHash, ...raw } = typeof log.toObject === 'function' ? log.toObject() : log;
  const entry = raw.entry && typeof raw.entry === 'object' ? raw.entry : {};
  const macros = entry.macros && typeof entry.macros === 'object' ? entry.macros : {};
  const protein = Number(entry.protein ?? macros.protein) || 0;
  const carbs = Number(entry.carbs ?? entry.carb ?? macros.carbs ?? macros.carb) || 0;
  const fat = Number(entry.fat ?? macros.fat) || 0;
  const dateKey = raw.dateKey || entry.date || new Date(raw.createdAt || Date.now()).toISOString().slice(0, 10);

  return {
    ...raw,
    entry: {
      ...entry,
      id: String(raw._id),
      date: entry.date || dateKey,
      meal: entry.meal || entry.mealType || 'snack',
      protein,
      carbs,
      fat,
      macros: { protein, carb: carbs, fat },
    },
  };
}

// Unexpected (5xx) failures: log the detail here, send the client a generic message.
const SERVER_ERROR_MESSAGE = 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง';
function sendServerError(req, res, error) {
  console.error(`${req.method} ${req.path} failed:`, error);
  return res.status(500).json({ error: SERVER_ERROR_MESSAGE });
}

// ---------------------------------------------------------------------------
// Food-log entry validation (POST /api/logs, PATCH /api/logs/:logId)
// ---------------------------------------------------------------------------
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
// Upper bounds per entry (a whole meal, not per 100 g); anything above is a client bug.
const LOG_NUMBER_CAPS = {
  kcal: 10000,
  protein: 1000,
  carbs: 1000,
  fat: 1000,
  fiber: 1000,
  sugar: 1000,
  sodium: 50000,
  calcium: 50000,
  iron: 1000,
  vitaminC: 10000,
  servings: 100,
  grams: 10000,
};
const LOG_PATCH_NUMBER_FIELDS = Object.keys(LOG_NUMBER_CAPS);
const LOG_PATCH_STRING_FIELDS = { name: 200, meal: 30, time: 40, unit: 30 };
// Same keys as MEALS in src/components/MealChips.js.
const LOG_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const LOG_MAX_ITEMS = 20;
const LOG_MAX_ENTRY_BYTES = 32 * 1024;
const LOG_MAX_STRING_LENGTH = 1000;

class LogValidationError extends Error {}

function isValidDateKey(value) {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// The app's local calendar day (REPORT_TIMEZONE), not UTC: 00:00–07:00 in Bangkok is still "yesterday" in UTC.
function localDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: REPORT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

// "Today" on the phone can be a day off Bangkok's when the user is abroad or its clock is a little off.
function isAroundToday(dateKey) {
  return [-1, 0, 1].some((days) => dateKey === localDateKey(new Date(Date.now() + days * 24 * 60 * 60 * 1000)));
}

// Missing/blank → undefined; otherwise a finite number in [0, cap] or a LogValidationError.
function parseLogNumber(field, value) {
  if (value === undefined || value === null || value === '') return undefined;
  // Number('  ') is 0, so whitespace has to be refused by hand.
  const number = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() ? Number(value) : NaN);
  const cap = LOG_NUMBER_CAPS[field];
  if (!Number.isFinite(number) || number < 0 || number > cap) {
    throw new LogValidationError(`${field} ต้องเป็นตัวเลขระหว่าง 0 ถึง ${cap}`);
  }
  return number;
}

function parseLogString(field, value, maxLength) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new LogValidationError(`${field} ต้องเป็นข้อความไม่เกิน ${maxLength} ตัวอักษร`);
  }
  return value;
}

// Missing → undefined; otherwise one of the app's meals or a LogValidationError.
function parseLogMeal(value) {
  if (value === undefined || value === null) return undefined;
  if (!LOG_MEALS.includes(value)) throw new LogValidationError(`meal ต้องเป็น ${LOG_MEALS.join(', ')}`);
  return value;
}

function sortedKeys(value) {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys(value[key])]));
}

// What makes two POSTs "the same log". `time` and `feedbackCapturedAt` are left out because the
// app stamps them again on a retry, and a defaulted day because the retry may come after midnight.
function logRequestHash(requestedDateKey, entry) {
  const { time: _time, feedbackCapturedAt: _capturedAt, date: _date, ...food } = entry;
  return crypto.createHash('sha256')
    .update(JSON.stringify([requestedDateKey ?? null, sortedKeys(food)]))
    .digest('hex');
}

// Rejects Mongo operator / dotted keys and over-long strings anywhere in the stored entry.
function assertSafeLogValue(value, depth = 0) {
  if (depth > 6) throw new LogValidationError('ข้อมูลอาหารซ้อนกันลึกเกินไป');
  if (typeof value === 'string') {
    if (value.length > LOG_MAX_STRING_LENGTH) throw new LogValidationError('ข้อความในรายการอาหารยาวเกินไป');
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (value.length > LOG_MAX_ITEMS * 2) throw new LogValidationError('รายการในข้อมูลอาหารมากเกินไป');
    value.forEach((item) => assertSafeLogValue(item, depth + 1));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.')) throw new LogValidationError(`ชื่อฟิลด์ไม่ถูกต้อง: ${key}`);
    assertSafeLogValue(child, depth + 1);
  }
}

// Builds the entry stored by POST /api/logs from the client's entry. Extra fields
// (items, aiPredictions, foodId, source, ...) are kept for feedback, within size limits.
function buildLogEntry(inputEntry, dateKey) {
  if (!inputEntry || typeof inputEntry !== 'object' || Array.isArray(inputEntry)) {
    throw new LogValidationError('entry is required');
  }
  const name = parseLogString('name', inputEntry.name ?? inputEntry.foodName, LOG_PATCH_STRING_FIELDS.name);
  if (!name || !name.trim()) throw new LogValidationError('กรุณาระบุชื่ออาหาร');
  if (inputEntry.items !== undefined && (!Array.isArray(inputEntry.items) || inputEntry.items.length > LOG_MAX_ITEMS)) {
    throw new LogValidationError(`items ต้องเป็นรายการไม่เกิน ${LOG_MAX_ITEMS} รายการ`);
  }
  assertSafeLogValue(inputEntry);
  if (Buffer.byteLength(JSON.stringify(inputEntry), 'utf8') > LOG_MAX_ENTRY_BYTES) {
    throw new LogValidationError('ข้อมูลรายการอาหารมีขนาดใหญ่เกินไป');
  }

  const macros = inputEntry.macros && typeof inputEntry.macros === 'object' ? inputEntry.macros : {};
  const numbers = {};
  for (const field of Object.keys(LOG_NUMBER_CAPS)) {
    let raw = inputEntry[field];
    if (field === 'kcal') raw = raw ?? inputEntry.calories;
    if (field === 'protein') raw = raw ?? macros.protein;
    if (field === 'carbs') raw = raw ?? inputEntry.carb ?? macros.carbs ?? macros.carb;
    if (field === 'fat') raw = raw ?? macros.fat;
    const value = parseLogNumber(field, raw);
    // JSON turns NaN and Infinity into null; don't save such a kcal as 0.
    if (field === 'kcal' && value === undefined && ('kcal' in inputEntry || 'calories' in inputEntry)) {
      throw new LogValidationError(`kcal ต้องเป็นตัวเลขระหว่าง 0 ถึง ${LOG_NUMBER_CAPS.kcal}`);
    }
    if (value !== undefined) numbers[field] = value;
  }
  const meal = parseLogMeal(inputEntry.meal ?? inputEntry.mealType);
  const protein = numbers.protein || 0;
  const carbs = numbers.carbs || 0;
  const fat = numbers.fat || 0;

  const { id: _ignoredId, _id: _ignoredMongoId, calories: _ignoredCalories, carb: _ignoredCarb, ...rest } = inputEntry;
  return {
    ...rest,
    ...numbers,
    name: name.trim(),
    date: dateKey,
    meal: meal || 'snack',
    kcal: numbers.kcal || 0,
    protein,
    carbs,
    fat,
    macros: { protein, carb: carbs, fat },
  };
}

// Whitelisted PATCH fields → { field: value } (validated), or a LogValidationError.
function parseLogPatch(body) {
  const source = body?.entry && typeof body.entry === 'object' ? body.entry : body;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new LogValidationError('ไม่มีข้อมูลที่จะแก้ไข');
  }
  const patch = {};
  for (const [field, maxLength] of Object.entries(LOG_PATCH_STRING_FIELDS)) {
    if (!(field in source)) continue;
    const value = field === 'meal' ? parseLogMeal(source.meal) : parseLogString(field, source[field], maxLength);
    if (value === undefined) continue;
    if (field === 'name' && !value.trim()) throw new LogValidationError('กรุณาระบุชื่ออาหาร');
    patch[field] = field === 'name' ? value.trim() : value;
  }
  for (const field of LOG_PATCH_NUMBER_FIELDS) {
    if (!(field in source)) continue;
    const value = parseLogNumber(field, source[field]);
    // A sent-but-empty number (NaN arrives as null) would otherwise be skipped and still answer 200.
    if (value === undefined) throw new LogValidationError(`${field} ต้องเป็นตัวเลขระหว่าง 0 ถึง ${LOG_NUMBER_CAPS[field]}`);
    patch[field] = value;
  }
  if (Object.keys(patch).length === 0) throw new LogValidationError('ไม่มีข้อมูลที่แก้ไขได้');
  return patch;
}

// The analytics mirror of a log entry (user.foods).
function userFoodFieldsFromEntry(entry) {
  return {
    foodName: entry.name || entry.foodName || 'อาหารทั่วไป',
    kcal: Number(entry.kcal ?? entry.calories) || 0,
    protein: Number(entry.protein) || 0,
    carbs: Number(entry.carbs) || 0,
    fat: Number(entry.fat) || 0,
    fiber: Number(entry.fiber) || 0,
    sugar: Number(entry.sugar) || 0,
    sodium: Number(entry.sodium) || 0,
    entry,
  };
}

// Helper Functions
// Passwords: salted scrypt, stored as "scrypt$<salt hex>$<hash hex>".
// Older accounts hold an unsalted HMAC-SHA256 (keyed with AUTH_SECRET); those
// still verify and are rehashed on the next successful login.
const SCRYPT_KEYLEN = 64;
// Async scrypt runs on libuv's thread pool. scryptSync blocked the event loop
// for every login, so a burst of sign-ins stalled every other request too.
const scryptAsync = require('util').promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(String(password), salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function isLegacyPasswordHash(storedPassword) {
  return typeof storedPassword === 'string' && !storedPassword.startsWith('scrypt$');
}

function safeEqualHex(a, b) {
  const left = Buffer.from(String(a), 'hex');
  const right = Buffer.from(String(b), 'hex');
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function verifyPassword(inputPassword, storedPassword) {
  if (!storedPassword) return false;
  if (isLegacyPasswordHash(storedPassword)) {
    const legacy = crypto.createHmac('sha256', authSecret).update(String(inputPassword)).digest('hex');
    return safeEqualHex(legacy, storedPassword);
  }
  const [, saltHex, hashHex] = storedPassword.split('$');
  if (!saltHex || !hashHex) return false;
  const hash = await scryptAsync(String(inputPassword), Buffer.from(saltHex, 'hex'), SCRYPT_KEYLEN);
  return safeEqualHex(hash.toString('hex'), hashHex);
}

// Constant-time string comparison (for the ADMIN_PASSWORD from .env).
function safeEqualText(a, b) {
  const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b)) && String(a) === String(b);
}

// Call after a successful verifyPassword: moves legacy hashes to scrypt.
async function upgradePasswordHashIfNeeded(user, password) {
  if (!isLegacyPasswordHash(user.password)) return;
  try {
    await User.updateOne({ _id: user._id }, { $set: { password: await hashPassword(password) } });
  } catch (error) {
    console.warn('Password hash upgrade failed:', error.message);
  }
}

function parseAppleOAuthState(state) {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET === 'dev-secret-change-me' || Buffer.byteLength(authSecret) < 32) {
    throw new Error('A strong AUTH_SECRET is required for Apple OAuth');
  }
  if (typeof state !== 'string') throw new Error('Invalid Apple OAuth state');
  const [encodedPayload, signature] = state.split('.');
  if (!encodedPayload || !signature) throw new Error('Invalid Apple OAuth state');

  const expected = crypto.createHmac('sha256', authSecret).update(encodedPayload).digest('base64url');
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new Error('Invalid Apple OAuth state');
  }

  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  if (!payload.exp || payload.exp < Date.now()) throw new Error('Apple OAuth state expired');
  return payload;
}

function createAppleOAuthState(returnUri, nonce) {
  const encodedPayload = Buffer.from(JSON.stringify({
    returnUri,
    nonce,
    exp: Date.now() + 10 * 60 * 1000,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', authSecret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function isAllowedAppleReturnUri(value) {
  try {
    const uri = new URL(value);
    return uri.protocol === 'caltrack:' && uri.hostname === 'oauth' && uri.pathname === '/apple';
  } catch {
    return false;
  }
}

async function verifyAppleIdentityToken(idToken, expectedNonce) {
  if (!appleOAuthClientIds.length) {
    const error = new Error('Apple OAuth is not configured on the server');
    error.status = 503;
    throw error;
  }
  const { createRemoteJWKSet, jwtVerify } = await import('jose');
  const appleKeys = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));
  const { payload } = await jwtVerify(idToken, appleKeys, {
    issuer: 'https://appleid.apple.com',
    audience: appleOAuthClientIds,
  });
  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new Error('Apple identity token nonce did not match');
  }
  if (!payload.sub || !payload.email || ![true, 'true'].includes(payload.email_verified)) {
    throw new Error('Apple did not return a verified email address');
  }
  return {
    provider: 'apple',
    subject: payload.sub,
    email: String(payload.email).trim().toLowerCase(),
    displayName: '',
  };
}

async function verifyGoogleIdentityToken(idToken) {
  if (!googleOAuthClientIds.length) {
    const error = new Error('Google OAuth is not configured on the server');
    error.status = 503;
    throw error;
  }
  const ticket = await googleOAuthClient.verifyIdToken({
    idToken,
    audience: googleOAuthClientIds,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new Error('Google did not return a verified email address');
  }
  return {
    provider: 'google',
    subject: payload.sub,
    email: payload.email.trim().toLowerCase(),
    displayName: payload.name || '',
  };
}

async function findOrCreateOAuthUser(identity) {
  if (!isMongoReady) {
    const error = new Error('Social sign-in requires an active MongoDB connection');
    error.status = 503;
    throw error;
  }

  const providerIdField = identity.provider === 'google' ? 'googleId' : 'appleId';
  let user = await User.findOne({ [providerIdField]: identity.subject });
  if (!user) {
    user = await User.findOne({ email: identity.email });
    if (user?.role === 'admin') {
      throw new Error('Admin accounts cannot use social sign-in');
    }
    if (user) {
      user[providerIdField] = identity.subject;
      if (!user.displayName && identity.displayName) user.displayName = identity.displayName;
      await user.save();
    } else {
      user = await User.create({
        email: identity.email,
        displayName: identity.displayName || identity.email.split('@')[0],
        [providerIdField]: identity.subject,
      });
    }
  }

  if (user.role === 'admin') throw new Error('Admin accounts cannot use social sign-in');
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    role: user.role || 'user',
  };
}

function createAppleClientSecret() {
  const { APPLE_TEAM_ID: teamId, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY: rawPrivateKey } = process.env;
  if (!appleServiceId || !teamId || !keyId || !rawPrivateKey) {
    const error = new Error('Apple OAuth server credentials are not configured');
    error.status = 503;
    throw error;
  }
  return import('jose').then(async ({ SignJWT, importPKCS8 }) => {
    const privateKey = await importPKCS8(rawPrivateKey.replace(/\\n/g, '\n'), 'ES256');
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: keyId })
      .setIssuer(teamId)
      .setSubject(appleServiceId)
      .setAudience('https://appleid.apple.com')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  });
}

async function ensureAdminAccount() {
  if (!isMongoReady) return null;

  const admin = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      $set: { displayName: adminDisplayName, role: 'admin' },
      $setOnInsert: { password: await hashPassword(adminPassword) },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  console.log(`✅ Admin account ready: ${adminEmail}`);
  return admin;
}

function signToken(claims) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = crypto.createHmac('sha256', authSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

// Returns the claims of a validly signed, unexpired Bearer token, or null.
function readBearerToken(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = crypto.createHmac('sha256', authSecret).update(payload).digest('base64url');
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return claims && claims.exp > Date.now() ? claims : null;
  } catch {
    return null;
  }
}

function createAdminToken(email) {
  return signToken({ email, role: 'admin', exp: Date.now() + 8 * 60 * 60 * 1000 });
}

const USER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function createUserToken(user) {
  return signToken({
    sub: String(user.id || user._id),
    email: user.email,
    role: 'user',
    exp: Date.now() + USER_TOKEN_TTL_MS,
  });
}

// A signed token outlives its account, so every request also checks that the account
// still exists (and is still an admin, for admin tokens). One indexed read per request,
// not cached on purpose: a cache would keep a deleted account working for a while on
// other server instances.
async function requireLiveAccount(claims, req, res, next) {
  // 503, not 401: the app signs the user out on a 401.
  if (!isMongoReady) return res.status(503).json({ error: 'database is unavailable; please try again later' });
  try {
    const account = await User.exists(
      claims.role === 'admin' ? { email: claims.email, role: 'admin' } : { _id: claims.sub }
    );
    if (!account) {
      return res.status(401).json({ error: 'account was removed or lost its rights', code: 'AUTH_REQUIRED' });
    }
  } catch (error) {
    return sendServerError(req, res, error);
  }
  return next();
}

function requireAdmin(req, res, next) {
  const claims = readBearerToken(req);
  if (!claims) return res.status(401).json({ error: 'admin authentication required' });
  if (claims.role !== 'admin' || !claims.email) return res.status(401).json({ error: 'invalid admin token' });
  req.admin = claims;
  return requireLiveAccount(claims, req, res, next);
}

// Any signed-in user (or admin). Sets req.user = { id, email } for users.
function requireUser(req, res, next) {
  const claims = readBearerToken(req);
  if (claims?.role === 'user' && claims.sub) {
    req.user = { id: claims.sub, email: String(claims.email || '').toLowerCase() };
    return requireLiveAccount(claims, req, res, next);
  }
  if (claims?.role === 'admin' && claims.email) {
    req.admin = claims;
    return requireLiveAccount(claims, req, res, next);
  }
  return res.status(401).json({ error: 'authentication required', code: 'AUTH_REQUIRED' });
}

// For /:userId routes: only that user, or an admin, may access the data.
function requireSelf(req, res, next) {
  return requireUser(req, res, () => {
    if (req.admin || req.user.id === req.params.userId) return next();
    return res.status(403).json({ error: 'you can only access your own data' });
  });
}

async function seedDemoData() {
  const demoEmail = 'demo@caltrack.app';
  let user = await User.findOne({ email: demoEmail });

  if (!user) {
    user = await User.create({
      email: demoEmail,
      password: await hashPassword('demo1234'),
      displayName: 'Demo User',
    });
  } else {
    await User.updateOne({ _id: user._id }, { $set: { displayName: 'Demo User' } });
    user = await User.findOne({ _id: user._id });
  }

  let profile = await Profile.findOne({ userId: user._id.toString() });
  if (!profile) {
    profile = await Profile.create({
      userId: user._id.toString(),
      gender: 'female',
      age: 28,
      heightCm: 168,
      weightKg: 62,
      activityLevel: 'moderate',
      goal: 'maintain',
      targetWeightKg: 60,
      kcalGoal: 1900,
      proteinGoal: 140,
      carbsGoal: 210,
      fatGoal: 60,
      updatedAt: new Date(),
    });
  } else {
    profile.updatedAt = new Date();
    await profile.save();
  }

  const demoLogs = [
    {
      userId: user._id.toString(),
      dateKey: '2026-07-27',
      entry: {
        breakfast: { name: 'Greek yogurt', calories: 220 },
        lunch: { name: 'Chicken rice bowl', calories: 540 },
        dinner: { name: 'Salmon salad', calories: 480 },
      },
    },
    {
      userId: user._id.toString(),
      dateKey: '2026-07-28',
      entry: {
        breakfast: { name: 'Oatmeal', calories: 280 },
        lunch: { name: 'Turkey wrap', calories: 430 },
        dinner: { name: 'Pasta', calories: 620 },
      },
    },
  ];

  await Log.deleteMany({ userId: user._id.toString(), dateKey: { $in: ['2026-07-27', '2026-07-28'] } });
  const logs = await Log.insertMany(demoLogs);

  return { user, profile, logs };
}

// Fixed-window rate limits for sign-in/sign-up and guest scans. Counts every
// attempt; keyed by IP, plus the email for login so one account can't be
// brute-forced from many addresses without hitting the IP limit too.
// With REDIS_URL set the counters are shared by all server instances;
// without it (or while Redis is down) each process counts on its own.
const rateLimit = createRateLimiter({ redis: redisClient });

const MINUTE_MS = 60 * 1000;
const clientIp = (req) => req.ip || req.socket?.remoteAddress || 'unknown';
const loginEmail = (req) => String(req.body?.email || '').trim().toLowerCase();
const loginIpLimit = rateLimit({ name: 'login-ip', windowMs: 15 * MINUTE_MS, max: 30, keyFn: clientIp });
const loginAccountLimit = rateLimit({
  name: 'login-account', windowMs: 15 * MINUTE_MS, max: 10, keyFn: (req) => `${clientIp(req)}:${loginEmail(req)}`,
});
const adminLoginLimit = rateLimit({
  name: 'admin-login', windowMs: 15 * MINUTE_MS, max: 5, keyFn: (req) => `${clientIp(req)}:${loginEmail(req)}`,
});
const registerLimit = rateLimit({ name: 'register', windowMs: 60 * MINUTE_MS, max: 5, keyFn: clientIp });
const oauthLimit = rateLimit({ name: 'oauth', windowMs: 15 * MINUTE_MS, max: 30, keyFn: clientIp });
const forgotPasswordLimit = rateLimit({ name: 'forgot-password', windowMs: 15 * MINUTE_MS, max: 5, keyFn: clientIp });
const resetPasswordLimit = rateLimit({ name: 'reset-password', windowMs: 15 * MINUTE_MS, max: 20, keyFn: clientIp });

// API Routes
app.get('/health', (req, res) => {
  res.json({ status: 'ok', mongo: isMongoReady });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Backend server is running correctly!',
  });
});

app.get('/api/diagnostics', (req, res) => {
  res.json({
    geminiApiKeyLoaded: !!geminiApiKey,
    geminiApiKey: geminiApiKey ? 'SET' : 'NOT_SET',
    // 'memory' = per-process counters; 'redis:ready' = shared; any other redis:* = falling back to memory.
    rateLimitStore: redisClient ? `redis:${redisClient.status}` : 'memory',
    // The caller's own address as rate limits see it. If it isn't their real one, TRUST_PROXY is wrong.
    clientIp: req.ip,
  });
});

// Seeding writes to the database, so it is admin-only.
app.get('/api/seed-demo', requireAdmin, async (req, res) => {
  try {
    const data = await seedDemoData();
    res.json({ message: 'Demo data created successfully', data });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.post('/api/seed-demo', requireAdmin, async (req, res) => {
  try {
    const data = await seedDemoData();
    res.json({ message: 'Demo data created successfully', data });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.post('/api/auth/oauth/:provider', oauthLimit, async (req, res) => {
  try {
    const { provider } = req.params;
    if (!['google', 'apple'].includes(provider)) {
      return res.status(400).json({ error: 'unsupported OAuth provider' });
    }
    const idToken = String(req.body.idToken || '');
    if (!idToken || idToken.length > 12000) {
      return res.status(400).json({ error: 'a valid identity token is required' });
    }
    const identity = provider === 'google'
      ? await verifyGoogleIdentityToken(idToken)
      : await verifyAppleIdentityToken(idToken);
    const user = await findOrCreateOAuthUser(identity);
    return res.json({ user: { ...user, token: createUserToken(user) } });
  } catch (error) {
    console.error('OAuth sign-in failed:', error.message);
    return res.status(error.status || 401).json({ error: error.message || 'OAuth sign-in failed' });
  }
});

app.get('/api/auth/apple/start', (req, res) => {
  const redirectIsHttps = typeof appleRedirectUri === 'string' && appleRedirectUri.startsWith('https://');
  if (
    !appleServiceId ||
    !redirectIsHttps ||
    !process.env.APPLE_TEAM_ID ||
    !process.env.APPLE_KEY_ID ||
    !process.env.APPLE_PRIVATE_KEY ||
    !process.env.AUTH_SECRET ||
    process.env.AUTH_SECRET === 'dev-secret-change-me' ||
    Buffer.byteLength(authSecret) < 32
  ) {
    return res.status(503).json({ error: 'Apple OAuth server credentials are not configured' });
  }
  const returnUri = String(req.query.returnUri || '');
  if (!isAllowedAppleReturnUri(returnUri)) {
    return res.status(400).json({ error: 'unapproved Apple OAuth return URI' });
  }

  const nonce = crypto.randomBytes(32).toString('base64url');
  const state = createAppleOAuthState(returnUri, nonce);
  const authUrl = new URL('https://appleid.apple.com/auth/authorize');
  authUrl.searchParams.set('client_id', appleServiceId);
  authUrl.searchParams.set('redirect_uri', appleRedirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('response_mode', 'form_post');
  authUrl.searchParams.set('scope', 'name email');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  return res.json({ authUrl: authUrl.toString() });
});

app.post('/api/auth/apple/callback', async (req, res) => {
  let stateData;
  try {
    stateData = parseAppleOAuthState(req.body.state);
    if (req.body.error) throw new Error('Apple sign-in was cancelled or denied');
    if (!req.body.code || !appleRedirectUri || !appleServiceId) {
      throw new Error('Apple authorization response is incomplete');
    }

    const clientSecret = await createAppleClientSecret();
    const tokenResponse = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: appleServiceId,
        client_secret: clientSecret,
        code: String(req.body.code),
        grant_type: 'authorization_code',
        redirect_uri: appleRedirectUri,
      }),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.id_token) {
      throw new Error('Apple could not complete sign-in');
    }

    const identity = await verifyAppleIdentityToken(tokenData.id_token, stateData.nonce);
    const user = await findOrCreateOAuthUser(identity);
    const ticket = crypto.randomBytes(32).toString('base64url');
    await OAuthTicket.create({
      tokenHash: crypto.createHash('sha256').update(ticket).digest('hex'),
      userId: user.id,
      expiresAt: new Date(Date.now() + 2 * 60 * 1000),
    });

    const returnUrl = new URL(stateData.returnUri);
    returnUrl.searchParams.set('ticket', ticket);
    return res.redirect(returnUrl.toString());
  } catch (error) {
    console.error('Apple OAuth callback failed:', error.message);
    if (stateData?.returnUri && isAllowedAppleReturnUri(stateData.returnUri)) {
      const returnUrl = new URL(stateData.returnUri);
      returnUrl.searchParams.set('error', 'apple_sign_in_failed');
      return res.redirect(returnUrl.toString());
    }
    return res.status(error.status || 400).send('Apple sign-in could not be completed');
  }
});

app.post('/api/auth/apple/exchange', oauthLimit, async (req, res) => {
  try {
    const ticket = String(req.body.ticket || '');
    if (!ticket || ticket.length > 200) {
      return res.status(400).json({ error: 'a valid Apple sign-in ticket is required' });
    }
    const tokenHash = crypto.createHash('sha256').update(ticket).digest('hex');
    const ticketRecord = await OAuthTicket.findOneAndDelete({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (!ticketRecord) return res.status(401).json({ error: 'Apple sign-in ticket expired or already used' });

    const user = await User.findById(ticketRecord.userId);
    if (!user || user.role === 'admin') return res.status(401).json({ error: 'Apple sign-in could not be completed' });
    return res.json({
      user: {
        id: user._id.toString(),
        email: user.email,
        displayName: user.displayName,
        role: user.role || 'user',
        token: createUserToken(user),
      },
    });
  } catch (error) {
    console.error('Apple OAuth ticket exchange failed:', error.message);
    return res.status(500).json({ error: 'Apple sign-in could not be completed' });
  }
});

app.post('/api/auth/register', registerLimit, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const displayName = String(req.body.displayName || '').trim();
    if (!email || !password) return res.status(400).json({ error: 'email and password are required' });
    if (password.length < 6) return res.status(400).json({ error: 'password must be at least 6 characters' });
    if (!isMongoReady || mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'database is unavailable; account was not created' });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'email already exists' });

    const user = await User.create({ email, password: await hashPassword(password), displayName });
    return res.json({
      user: { id: user._id.toString(), email: user.email, displayName: user.displayName, token: createUserToken(user) },
    });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ error: 'email already exists' });
    console.error('Account registration failed:', error.message);
    return res.status(500).json({ error: 'account registration failed' });
  }
});

// Forgot password: email a 6-digit code, then trade the code for a new password.
const RESET_CODE_TTL_MS = 15 * MINUTE_MS;
const RESET_CODE_MAX_ATTEMPTS = 5;
let sendPasswordResetCode = createPasswordResetMailer();

// Tests swap in a sender that captures the code instead of mailing it.
function setPasswordResetSender(sender) {
  sendPasswordResetCode = sender;
}

const resetCodeHash = (userId, code) =>
  crypto.createHmac('sha256', authSecret).update(`${userId}:${code}`).digest('hex');

app.post('/api/auth/forgot-password', forgotPasswordLimit, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'email is required' });
    if (!sendPasswordResetCode) return res.status(503).json({ error: 'password reset email is not configured' });
    if (!isMongoReady || mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'database is unavailable; please try again later' });
    }

    // Same reply whether or not the account exists, so this can't be used to probe emails.
    // The .env admin signs in with ADMIN_PASSWORD, so a reset code would not help it.
    const user = await User.findOne({ email });
    if (user && email !== adminEmail) {
      const userId = user._id.toString();
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      await PasswordReset.findOneAndUpdate(
        { userId },
        { codeHash: resetCodeHash(userId, code), attempts: 0, expiresAt: new Date(Date.now() + RESET_CODE_TTL_MS) },
        { upsert: true }
      );
      await sendPasswordResetCode({ to: user.email, code, minutes: RESET_CODE_TTL_MS / MINUTE_MS });
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('Password reset email failed:', error.message);
    return res.status(500).json({ error: 'could not send the reset code' });
  }
});

app.post('/api/auth/reset-password', resetPasswordLimit, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').trim();
    const password = String(req.body.password || '');
    if (!email || !code || !password) return res.status(400).json({ error: 'email, code and password are required' });
    if (password.length < 6) return res.status(400).json({ error: 'password must be at least 6 characters' });
    if (!isMongoReady || mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'database is unavailable; please try again later' });
    }

    const invalidCode = () => res.status(400).json({ error: 'invalid or expired code', code: 'INVALID_RESET_CODE' });
    const user = await User.findOne({ email });
    if (!user) return invalidCode();
    const reset = await PasswordReset.findOne({ userId: user._id.toString() });
    if (!reset || reset.expiresAt <= new Date() || reset.attempts >= RESET_CODE_MAX_ATTEMPTS) return invalidCode();

    if (!safeEqualHex(resetCodeHash(reset.userId, code), reset.codeHash)) {
      // Too many wrong guesses burns the code; the user has to request a new one.
      const updated = await PasswordReset.findOneAndUpdate({ _id: reset._id }, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
      if (updated && updated.attempts >= RESET_CODE_MAX_ATTEMPTS) await PasswordReset.deleteOne({ _id: reset._id });
      return invalidCode();
    }

    // Delete first so the same code can't be used twice by concurrent requests.
    const consumed = await PasswordReset.findOneAndDelete({ _id: reset._id, codeHash: reset.codeHash });
    if (!consumed) return invalidCode();
    await User.updateOne({ _id: user._id }, { $set: { password: await hashPassword(password) } });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Password reset failed:', error.message);
    return res.status(500).json({ error: 'password reset failed' });
  }
});

app.post('/api/auth/login', loginIpLimit, loginAccountLimit, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const configuredAdmin = email === adminEmail && safeEqualText(password, adminPassword);

    if (configuredAdmin) {
      // Recreates the account if another admin removed it; its tokens need one to work.
      const user = await ensureAdminAccount();
      const adminUser = {
        id: user?._id?.toString() || 'admin-configured',
        email: adminEmail,
        displayName: user?.displayName || adminDisplayName,
        role: 'admin',
        // The app loads the admin's own profile and logs like any user's, so it needs a user token too.
        ...(user ? { token: createUserToken(user) } : {}),
        adminToken: createAdminToken(adminEmail),
      };
      return res.json({ user: adminUser });
    }

    if (!isMongoReady || mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'database is unavailable; please try again later' });
    }

    const user = await User.findOne({ email });
    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(401).json({ error: 'invalid credentials' });
    }
    await upgradePasswordHashIfNeeded(user, password);

    const signedInUser = {
      id: user._id.toString(),
      email: user.email,
      displayName: user.displayName,
      role: user.role || 'user',
      token: createUserToken(user),
    };
    if (user.role === 'admin') signedInUser.adminToken = createAdminToken(user.email);
    return res.json({ user: signedInUser });
  } catch (error) {
    console.error('Account login failed:', error.message);
    return res.status(500).json({ error: 'account login failed' });
  }
});

app.post('/api/admin/login', adminLoginLimit, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const configuredAdmin = email === adminEmail && safeEqualText(password, adminPassword);
    const databaseAdmin = await User.findOne({ email, role: 'admin' });

    const databaseAdminOk = Boolean(databaseAdmin) && await verifyPassword(password, databaseAdmin.password);
    if (!configuredAdmin && !databaseAdminOk) {
      return res.status(401).json({ error: 'invalid admin credentials' });
    }
    if (databaseAdminOk) await upgradePasswordHashIfNeeded(databaseAdmin, password);
    // Recreates the account if another admin removed it; its tokens need one to work.
    if (configuredAdmin) await ensureAdminAccount();

    return res.json({
      token: createAdminToken(email),
      admin: { email, role: 'admin', displayName: databaseAdmin?.displayName || 'Administrator' },
    });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
  try {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const todayStart = startOfLocalDay();
    const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
    const [users, foods, logs, newUsers7d, dailyRows] = await Promise.all([
      User.countDocuments(),
      Food.countDocuments(),
      Log.countDocuments(),
      User.countDocuments({ createdAt: { $gte: weekStart } }),
      UserFood.aggregate([
        { $match: { createdAt: { $gte: weekStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: REPORT_TIMEZONE } },
            logs: { $sum: 1 },
            users: { $addToSet: '$userId' },
          },
        },
      ]),
    ]);

    // One entry per day, oldest first, including days with no activity.
    const byDay = new Map(dailyRows.map((row) => [row._id, row]));
    const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: REPORT_TIMEZONE });
    const daily = Array.from({ length: 7 }, (_, index) => {
      const date = dayKey.format(new Date(weekStart.getTime() + index * DAY_MS + 12 * 60 * 60 * 1000));
      const row = byDay.get(date);
      return { date, logs: row?.logs || 0, activeUsers: row?.users.length || 0 };
    });

    return res.json({ users, foods, logs, newUsers7d, daily });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/reports', requireAdmin, async (req, res) => {
  try {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const last24h = new Date(now - DAY_MS);
    const last30d = new Date(now - 30 * DAY_MS);
    const prev30d = new Date(now - 60 * DAY_MS);

    const [activeUsers, [intake], topFoods, newUsers30d, newUsersPrev30d] = await Promise.all([
      UserFood.distinct('userId', { createdAt: { $gte: last24h } }),
      // Average kcal per user per logged day over the last 30 days.
      UserFood.aggregate([
        { $match: { createdAt: { $gte: last30d } } },
        { $group: { _id: { userId: '$userId', day: '$dateKey' }, kcal: { $sum: '$kcal' } } },
        { $group: { _id: null, avgKcal: { $avg: '$kcal' }, userDays: { $sum: 1 } } },
      ]),
      UserFood.aggregate([
        { $match: { createdAt: { $gte: last30d }, foodName: { $nin: [null, ''] } } },
        { $group: { _id: '$foodName', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 5 },
      ]),
      User.countDocuments({ createdAt: { $gte: last30d } }),
      User.countDocuments({ createdAt: { $gte: prev30d, $lt: last30d } }),
    ]);

    return res.json({
      activeUsers24h: activeUsers.length,
      avgDailyIntakeKcal: intake?.avgKcal == null ? null : Math.round(intake.avgKcal),
      userDays30d: intake?.userDays || 0,
      newUsers30d,
      newUsersPrev30d,
      // null when there is nothing to compare against.
      userGrowthPct: newUsersPrev30d > 0 ? ((newUsers30d - newUsersPrev30d) / newUsersPrev30d) * 100 : null,
      topFoods: topFoods.map((row) => ({ name: row._id, count: row.count })),
    });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// Spreadsheet apps execute cells starting with = + - @ as formulas.
function csvCell(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let text = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

app.get('/api/admin/export/user-foods.csv', requireAdmin, async (req, res) => {
  try {
    const emails = new Map(
      (await User.find({}, { email: 1 }).lean()).map((user) => [user._id.toString(), user.email])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="caltrack-user-logs-${new Date().toISOString().slice(0, 10)}.csv"`);
    // BOM so Excel opens Thai text as UTF-8.
    res.write('﻿');
    const columns = ['userId', 'email', 'dateKey', 'foodName', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'source', 'createdAt'];
    res.write(`${columns.join(',')}\r\n`);
    const cursor = UserFood.find({}, { entry: 0 }).sort({ createdAt: 1 }).lean().cursor();
    for await (const row of cursor) {
      const record = { ...row, email: emails.get(String(row.userId)) || '' };
      res.write(`${columns.map((column) => csvCell(record[column])).join(',')}\r\n`);
    }
    return res.end();
  } catch (error) {
    if (res.headersSent) return res.end();
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/export/foods.json', requireAdmin, async (req, res) => {
  try {
    const foods = await Food.find({}, { _id: 0, __v: 0 }).sort({ foodId: 1 }).lean();
    res.setHeader('Content-Disposition', `attachment; filename="caltrack-foods-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.json(foods);
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/scan-logs', requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [logs, [totals]] = await Promise.all([
      ScanLog.find().sort({ createdAt: -1 }).limit(limit).lean(),
      ScanLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: null,
            scans: { $sum: 1 },
            avgLatencyMs: { $avg: '$latencyMs' },
            tokens: { $sum: { $ifNull: ['$tokens', 0] } },
            succeeded: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          },
        },
      ]),
    ]);
    const stats = {
      scans: totals?.scans || 0,
      avgLatencyMs: totals?.avgLatencyMs == null ? null : Math.round(totals.avgLatencyMs),
      successRate: totals?.scans ? totals.succeeded / totals.scans : null,
      tokens: totals?.tokens || 0,
      failed: totals?.failed || 0,
    };
    return res.json({ logs, stats });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// Returns an error message if removing admin rights from `target` (delete or
// demote) would lock the acting admin out or leave no admin account.
async function checkAdminRemoval(target, actingAdmin) {
  if (String(target.email || '').toLowerCase() === String(actingAdmin?.email || '').toLowerCase()) {
    return 'You cannot remove your own admin account or rights';
  }
  const adminCount = await User.countDocuments({ role: 'admin' });
  if (adminCount <= 1) return 'At least one admin account must remain';
  return null;
}

app.get('/api/admin/users', requireAdmin, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
    const pattern = q ? new RegExp(escapeRegex(q), 'i') : null;
    const filter = pattern ? { $or: [{ email: pattern }, { displayName: pattern }] } : {};
    const [users, total] = await Promise.all([
      User.find(filter, { password: 0 }).sort({ createdAt: -1 }).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return res.json({ users, total });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.post('/api/admin/users', requireAdmin, async (req, res) => {
  try {
    const { email, password, displayName, role } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail });
    if (existing) return res.status(409).json({ error: 'Email already exists' });
    const user = await User.create({
      email: cleanEmail,
      password: await hashPassword(password),
      displayName: String(displayName || '').trim(),
      role: role === 'admin' ? 'admin' : 'user',
    });
    return res.status(201).json({ user: { _id: user._id.toString(), email: user.email, displayName: user.displayName, role: user.role, createdAt: user.createdAt } });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.patch('/api/admin/users/:userId', requireAdmin, async (req, res) => {
  try {
    const { displayName, password, role } = req.body;
    const updates = {};
    if (displayName !== undefined) updates.displayName = String(displayName).trim();
    if (password) updates.password = await hashPassword(password);
    if (role) updates.role = role === 'admin' ? 'admin' : 'user';

    const target = await User.findById(req.params.userId).lean();
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'admin' && updates.role === 'user') {
      const guardError = await checkAdminRemoval(target, req.admin);
      if (guardError) return res.status(400).json({ error: guardError });
    }

    const user = await User.findByIdAndUpdate(req.params.userId, updates, { returnDocument: 'after', select: '-password' }).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

async function clearDiary(userId, session) {
  // Operations in one MongoDB session must run sequentially.
  for (const model of [Profile, Log, WeightLog, UserFood, chatHistory.Conversation]) {
    await model.deleteMany({ userId }, { session });
  }
}

app.delete('/api/admin/users/:userId', requireAdmin, async (req, res) => {
  try {
    const target = await User.findById(req.params.userId).lean();
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'admin') {
      const guardError = await checkAdminRemoval(target, req.admin);
      if (guardError) return res.status(400).json({ error: guardError });
    }

    const userId = target._id.toString();
    // Remove the user's personal data with the account. Scan audit logs are kept.
    await mongoose.connection.transaction(async (session) => {
      await clearDiary(userId, session);
      await ScanImage.deleteMany({ userId }, { session });
      const removed = await User.deleteOne({ _id: target._id, role: target.role }, { session });
      if (!removed.deletedCount) throw new Error('Account changed during deletion');
    });
    const { password: _password, ...user } = target;
    return res.json({ success: true, user });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/users/:userId/logs', requireAdmin, async (req, res) => {
  try {
    const userFoods = await UserFood.find({ userId: req.params.userId }).sort({ createdAt: -1 }).limit(100).lean();
    if (userFoods && userFoods.length > 0) {
      return res.json({ logs: userFoods });
    }
    const logs = await Log.find({ userId: req.params.userId }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ logs });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// What an admin may set on a food. Bookkeeping such as servingUnit, source and
// duplicateOf comes from the dataset import and has no check here, so it is refused.
const EDITABLE_FOOD_FIELDS = ['nameTh', 'nameEn', ...NUTRIENT_FIELDS];

// Every nutrient must be a number (or null = unknown): text such as "12 g" would
// turn portion totals into NaN. Returns an error message, or null when valid.
function findInvalidFoodField(fields) {
  for (const [key, value] of Object.entries(fields)) {
    if (!EDITABLE_FOOD_FIELDS.includes(key)) return `field cannot be edited: ${key}`;
    if (value == null && key !== 'nameTh') continue;
    if (NUTRIENT_FIELDS.includes(key) && !(typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
      return `${key} must be a number of 0 or more`;
    }
    if ((key === 'nameTh' || key === 'nameEn') && typeof value !== 'string') return `${key} must be text`;
    if (key === 'nameTh' && !value.trim()) return 'nameTh is required';
  }
  return null;
}

app.get('/api/admin/foods', requireAdmin, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = parseLimit(req.query.limit, 50, 100);
    const filter = q ? { $or: [{ nameTh: new RegExp(escapeRegex(q), 'i') }, { nameEn: new RegExp(escapeRegex(q), 'i') }] } : {};
    const foods = await Food.find(filter).sort({ nameTh: 1 }).limit(limit).lean();
    return res.json({ foods });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.post('/api/admin/foods', requireAdmin, async (req, res) => {
  try {
    const { nameTh, nameEn, kcal, protein_g, carbAvailable_g, fat_g } = req.body;
    const foodId = String(req.body.foodId ?? '').trim();
    if (!foodId || !nameTh) return res.status(400).json({ error: 'foodId and nameTh are required' });
    const invalid = findInvalidFoodField({ nameTh, nameEn, kcal, protein_g, carbAvailable_g, fat_g });
    if (invalid) return res.status(400).json({ error: invalid });
    const food = await Food.create({ foodId, nameTh, nameEn, kcal, protein_g, carbAvailable_g, fat_g });
    clearFoodCaches();
    return res.status(201).json({ food });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'foodId already exists' });
    return sendServerError(req, res, error);
  }
});

app.patch('/api/admin/foods/:foodId', requireAdmin, async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates._id;
    delete updates.foodId;
    const invalid = findInvalidFoodField(updates);
    if (invalid) return res.status(400).json({ error: invalid });
    const food = await Food.findOneAndUpdate({ foodId: req.params.foodId }, { $set: updates }, { returnDocument: 'after' }).lean();
    if (!food) return res.status(404).json({ error: 'food not found' });
    clearFoodCaches();
    return res.json({ food });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.delete('/api/admin/foods/:foodId', requireAdmin, async (req, res) => {
  try {
    const food = await Food.findOneAndDelete({ foodId: req.params.foodId }).lean();
    if (!food) return res.status(404).json({ error: 'food not found' });
    clearFoodCaches();
    return res.json({ food });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/profiles/:userId', requireSelf, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.params.userId });
    res.json({ profile });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.put('/api/profiles/:userId', requireSelf, async (req, res) => {
  try {
    const stored = await Profile.findOne({ userId: req.params.userId }, { age: 1, goal: 1 }).lean();
    const problem = profileProblem(stored, req.body || {});
    if (problem) return res.status(400).json({ error: problem, code: 'INVALID_PROFILE' });
    const payload = { ...req.body, userId: req.params.userId, updatedAt: new Date() };
    // Only today's date (sign-up) is news; an older one is the app sending back what it had.
    if (!isAroundToday(payload.bodyCheckedOn)) delete payload.bodyCheckedOn;
    const profile = await Profile.findOneAndUpdate({ userId: req.params.userId }, payload, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
    res.json({ profile });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.delete('/api/profiles/:userId', requireSelf, async (req, res) => {
  try {
    const profile = await Profile.findOneAndDelete({ userId: req.params.userId });
    res.json({ profile });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.get('/api/weights/:userId', requireSelf, async (req, res) => {
  try {
    const weights = await WeightLog.find({ userId: req.params.userId }).sort({ dateKey: 1 });
    return res.json({ weights });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.put('/api/weights/:userId/:dateKey', requireSelf, async (req, res) => {
  try {
    const { userId, dateKey } = req.params;
    if (!isValidDateKey(dateKey)) return res.status(400).json({ error: 'Invalid dateKey' });
    const weightKg = Number(req.body?.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 400) {
      return res.status(400).json({ error: 'weightKg must be between 20 and 400' });
    }
    const { heightCm } = req.body;
    if (heightCm !== undefined) {
      const stored = await Profile.findOne({ userId }, { age: 1, goal: 1 }).lean();
      const problem = bodyCheckProblem(stored, { ...req.body, weightKg }, isAroundToday(dateKey));
      if (problem) return res.status(400).json({ error: problem, code: 'INVALID_BODY_CHECK' });
    }
    const patch = req.body.profilePatch;
    const numeric = ['age', 'weightKg', 'kcalGoal', 'proteinGoal', 'carbsGoal', 'fatGoal', 'exerciseDaysPerWeek', 'exerciseMinutes'];
    const strings = ['name', 'activityLevel', 'workActivityLevel', 'exerciseIntensity', 'goal'];
    if (patch !== undefined && (
      !isAroundToday(dateKey) || !patch || typeof patch !== 'object' || Array.isArray(patch)
      || Object.entries(patch).some(([key, value]) => strings.includes(key)
        ? typeof value !== 'string'
        : !numeric.includes(key) || !Number.isFinite(value) || value < 0)
      || (patch.weightKg !== undefined && patch.weightKg !== weightKg)
    )) return res.status(400).json({ error: 'Invalid profilePatch for today' });
    if (patch) {
      const stored = await Profile.findOne({ userId }, { age: 1, goal: 1 }).lean();
      const problem = profileProblem(stored, patch);
      if (problem) return res.status(400).json({ error: problem, code: 'INVALID_PROFILE' });
    }

    const updatedAt = new Date();
    const saveWeight = (session) => WeightLog.findOneAndUpdate(
      { userId, dateKey },
      { $set: { weightKg, updatedAt } },
      { upsert: true, returnDocument: 'after', session },
    );
    if (patch === undefined) return res.json({ weight: await saveWeight() });
    const result = await mongoose.connection.transaction(async (session) => {
      const weight = await saveWeight(session);
      const profile = await Profile.findOneAndUpdate(
        { userId },
        { $set: { ...patch, ...(heightCm !== undefined && { heightCm, bodyCheckedOn: dateKey }), weightKg, updatedAt } },
        { returnDocument: 'after', session, runValidators: true, upsert: true },
      );
      if (!profile) throw new Error('Profile missing during weigh-in');
      return { weight, profile };
    });
    return res.json(result);
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.delete('/api/users/:userId/data', requireSelf, async (req, res) => {
  try {
    const { userId } = req.params;
    await mongoose.connection.transaction((session) => clearDiary(userId, session));
    return res.json({ message: 'user data cleared' });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// GET /api/logs/:userId?from=YYYY-MM-DD&to=YYYY-MM-DD
// from/to are optional and inclusive. Without them every log is returned, as
// the app has always expected; new callers should ask for a range.
const LOGS_MAX_RANGE_DAYS = 366;
const CLIENT_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

app.get('/api/logs/:userId', requireSelf, async (req, res) => {
  try {
    const { from, to } = req.query;
    for (const [name, value] of [['from', from], ['to', to]]) {
      if (value !== undefined && !isValidDateKey(value)) {
        return res.status(400).json({ error: `${name} ต้องอยู่ในรูปแบบ YYYY-MM-DD` });
      }
    }
    const filter = { userId: req.params.userId };
    if (from || to) {
      if (from && to) {
        const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
        if (days < 0) return res.status(400).json({ error: 'from ต้องไม่เกิน to' });
        if (days >= LOGS_MAX_RANGE_DAYS) {
          return res.status(400).json({ error: `ช่วงวันที่ต้องไม่เกิน ${LOGS_MAX_RANGE_DAYS} วัน` });
        }
      }
      filter.dateKey = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    }
    const logs = await Log.find(filter).sort({ dateKey: -1, createdAt: -1 });
    res.json({ logs: logs.map(normalizeFoodLog) });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.post('/api/logs/:userId', requireSelf, async (req, res) => {
  try {
    const { userId } = req.params;
    const requestedDateKey = req.body?.dateKey ?? req.body?.entry?.date;
    if (requestedDateKey !== undefined && requestedDateKey !== null && !isValidDateKey(requestedDateKey)) {
      return res.status(400).json({ error: 'dateKey ต้องอยู่ในรูปแบบ YYYY-MM-DD' });
    }
    const today = localDateKey();
    // "Today" can already be tomorrow on a phone east of Bangkok.
    if (requestedDateKey > today && !isAroundToday(requestedDateKey)) {
      return res.status(400).json({ error: 'บันทึกอาหารล่วงหน้าไม่ได้ กรุณาเลือกวันนี้หรือวันที่ผ่านมา' });
    }
    const dateKey = requestedDateKey || today;
    let entry;
    try {
      entry = buildLogEntry(req.body?.entry, dateKey);
    } catch (validationError) {
      if (validationError instanceof LogValidationError) return res.status(400).json({ error: validationError.message });
      throw validationError;
    }

    const rawClientId = req.body?.clientId;
    if (rawClientId !== undefined && (typeof rawClientId !== 'string' || !CLIENT_ID_RE.test(rawClientId))) {
      return res.status(400).json({ error: 'clientId ต้องเป็นตัวอักษร a-z, 0-9, - หรือ _ ยาว 8–64 ตัว' });
    }
    const clientId = rawClientId;
    const clientHash = clientId && logRequestHash(requestedDateKey, entry);

    // Same clientId again (the app retried after a timeout): hand back the first log.
    const replayExisting = async () => {
      const existing = await Log.findOne({ userId, clientId }).select('+clientHash');
      if (!existing) return false;
      // Logs saved before clientHash existed can't be compared; replay them as before.
      if (existing.clientHash && existing.clientHash !== clientHash) {
        res.status(409).json({ error: 'clientId นี้ใช้กับรายการอาหารอื่นแล้ว กรุณาลองใหม่', code: 'CLIENT_ID_REUSED' });
        return true;
      }
      // Logs from before user.foods existed have no mirror; the log itself is still valid.
      const userFood = await UserFood.findOne({ userId, logId: existing._id }).lean();
      res.json({ log: normalizeFoodLog(existing), userFood, duplicate: true });
      return true;
    };
    if (clientId && (await replayExisting())) return undefined;

    try {
      const result = await mongoose.connection.transaction(async (session) => {
        const log = await new Log({ userId, dateKey, entry, ...(clientId && { clientId, clientHash }) }).save({ session });
        const userFood = await new UserFood({
          userId, logId: log._id, dateKey, source: 'log', ...userFoodFieldsFromEntry(entry),
        }).save({ session });
        return { log: normalizeFoodLog(log), userFood };
      });
      return res.json(result);
    } catch (error) {
      if (error?.code === 11000 && clientId && (await replayExisting())) return undefined;
      throw error;
    }
  } catch (error) {
    sendServerError(req, res, error);
  }
});

app.patch('/api/logs/:userId/:logId', requireSelf, async (req, res) => {
  try {
    const { userId, logId } = req.params;
    if (!mongoose.isValidObjectId(logId)) return res.status(404).json({ error: 'log not found' });
    let patch;
    try {
      patch = parseLogPatch(req.body);
    } catch (validationError) {
      if (validationError instanceof LogValidationError) return res.status(400).json({ error: validationError.message });
      throw validationError;
    }

    const log = await mongoose.connection.transaction(async (session) => {
      const existing = await Log.findOne({ userId, _id: logId }).session(session).lean();
      if (!existing) return null;

      const current = existing.entry && typeof existing.entry === 'object' ? existing.entry : {};
      const merged = { ...current, ...patch };
      const macros = current.macros && typeof current.macros === 'object' ? current.macros : {};
      const protein = Number(merged.protein ?? macros.protein) || 0;
      const carbs = Number(merged.carbs ?? merged.carb ?? macros.carbs ?? macros.carb) || 0;
      const fat = Number(merged.fat ?? macros.fat) || 0;
      const $set = Object.fromEntries(Object.entries(patch).map(([field, value]) => [`entry.${field}`, value]));
      $set['entry.macros'] = { protein, carb: carbs, fat };

      const updated = await Log.findOneAndUpdate({ userId, _id: logId }, { $set }, { returnDocument: 'after', session });
      if (!updated) return null;
      // Matches nothing for logs from before user.foods existed; the edit still counts.
      await UserFood.updateMany(
        { userId, logId: updated._id },
        { $set: userFoodFieldsFromEntry(updated.toObject().entry) },
        { session },
      );
      return normalizeFoodLog(updated);
    });
    if (!log) return res.status(404).json({ error: 'log not found' });
    return res.json({ log });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.delete('/api/logs/:userId/:logId', requireSelf, async (req, res) => {
  try {
    const { userId, logId } = req.params;
    const log = await mongoose.connection.transaction(async (session) => {
      const removed = await Log.findOneAndDelete({ userId, _id: logId }, { session });
      if (removed) await UserFood.deleteMany({ userId, logId: removed._id }, { session });
      return removed;
    });
    if (!log) return res.status(404).json({ error: 'log not found' });
    res.json({ log });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

// ---------------------------------------------------------------------------
// FOOD DATABASE — SEARCH, LOOKUP, NUTRITION CALCULATION
// ---------------------------------------------------------------------------

// Rows marked duplicateOf repeat another row. They are left out of search, the focus
// picker and scan matches, but GET /api/foods/:foodId still returns them for old logs.
const NOT_DUPLICATE = { duplicateOf: null };

// GET /api/foods/search?q=ข้าว&limit=20
// Searches nameTh, nameEn and scientificName with a case-insensitive partial match,
// under any listed spelling ("กระเพรา" = "กะเพรา") and everyday-name alias
// ("ข้าวสวย" → "ข้าวเจ้า, นึ่ง"; see server/thaiFoodAliases.js). Rows are ranked in
// server/foodMatching before `limit` is applied, so the best match is never cut off.
// Places still free are filled with similar spellings ("ซาละเปา" → "ซาลาเปา"), marked
// matchType: 'fuzzy' so the app can show them apart from real matches.
const SEARCH_PREFIX_POOL = 300;
const SEARCH_CONTAINS_POOL = 600;

// The similar-spelling index holds every food name in memory. The promise is cached, so
// searches arriving together build it once, and a rebuild after an admin edit can't be
// overwritten by an older one that is still loading.
let fuzzyIndexCache = { promise: null, loadedAt: 0 };
function getFuzzyIndex() {
  if (!fuzzyIndexCache.promise || Date.now() - fuzzyIndexCache.loadedAt > FOOD_CACHE_MS) {
    const promise = Food.find(NOT_DUPLICATE, { foodId: 1, nameTh: 1, nameEn: 1 }).lean().then((foods) => buildFuzzyIndex(foods));
    fuzzyIndexCache = { promise, loadedAt: Date.now() };
    promise.catch(() => {
      if (fuzzyIndexCache.promise === promise) fuzzyIndexCache = { promise: null, loadedAt: 0 };
    });
  }
  return fuzzyIndexCache.promise;
}

async function findSimilarFoods(q, found, limit) {
  const taken = new Set(found.map((food) => String(food.foodId)));
  const search = await getFuzzyIndex();
  const ids = search(q, limit + taken.size).map((hit) => hit.foodId).filter((id) => !taken.has(id)).slice(0, limit);
  if (!ids.length) return [];
  const foods = await Food.find({ ...NOT_DUPLICATE, foodId: { $in: ids } }).lean();
  const byId = new Map(foods.map((food) => [String(food.foodId), food]));
  return ids.filter((id) => byId.has(id)).map((id) => ({ ...byId.get(id), matchType: 'fuzzy' }));
}

async function lookupFoods(q, limit, includeSimilar = true) {
    const rawSource = looseNameRegexSource(q);
    if (!rawSource) return [];
    return lookupFoodNames(q, rawSource, limit, includeSimilar);
}

app.get('/api/foods/search', async (req, res) => {
  try {
    // A repeated or nested ?q= arrives as an array/object; treat it as no query.
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const limit = parseLimit(req.query.limit, 20, 100);
    const results = await lookupFoods(q, limit);
    res.json({ results, count: results.length });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

async function lookupFoodNames(q, rawSource, limit, includeSimilar) {
    const thaiSources = thaiNameVariants(q).map((variant) => looseNameRegexSource(variant.name));
    const anyName = (prefix) => [
      ...thaiSources.map((source) => ({ nameTh: new RegExp(prefix + source, 'i') })),
      { nameEn: new RegExp(prefix + rawSource, 'i') },
    ];
    // Names starting with the query hold the exact/variant matches; fetch them
    // separately so a long list of "contains" hits can't crowd them out.
    const [prefixHits, containsHits] = await Promise.all([
      Food.find({ ...NOT_DUPLICATE, $or: anyName('^') }).limit(SEARCH_PREFIX_POOL).lean(),
      Food.find({ ...NOT_DUPLICATE, $or: [...anyName(''), { scientificName: new RegExp(rawSource, 'i') }] })
        .limit(SEARCH_CONTAINS_POOL)
        .lean(),
    ]);
    const pool = new Map([...prefixHits, ...containsHits].map((food) => [String(food._id), food]));
    // Room left after the whole-name hits: add rows that hold every word of it in any
    // order ("ปลาทูทอด" → "ปลาทู, สด, ทอด"; "rice fried" → "Fried rice …"). They rank last.
    const words = pool.size < limit ? queryWords(q) : [];
    if (words.length > 1) {
      const everyWord = (field) => ({ $and: words.map((word) => ({ [field]: new RegExp(spellingRegexSource(word), 'i') })) });
      const wordHits = await Food.find({ ...NOT_DUPLICATE, $or: [everyWord('nameTh'), everyWord('nameEn')] })
        .limit(SEARCH_CONTAINS_POOL)
        .lean();
      wordHits.forEach((food) => pool.set(String(food._id), food));
    }
    const results = rankSearchResults([...pool.values()], q, limit);
    if (includeSimilar && results.length < limit) results.push(...await findSimilarFoods(q, results, limit - results.length));
    return results;
}

const { describeFoods } = require('./server/describeFoods');
app.post('/api/foods/describe', requireUser, requireAiAge, rateLimit({
  name: 'describe-food', windowMs: 60 * MINUTE_MS, max: 20, keyFn: req => req.user.id,
}), async (req, res) => {
  const q = typeof req.body?.q === 'string' ? req.body.q.trim() : '';
  if (q.length < 2 || q.length > 100 || !looseNameRegexSource(q)) return res.sendStatus(400);
  try {
    const results = await describeFoods(q, name => lookupFoods(name, 5, false));
    res.json({ results });
  } catch (error) {
    res.status(503).json({ error: 'ค้นหาด้วย AI ไม่สำเร็จ กรุณาลองอีกครั้ง' });
  }
});

// GET /api/foods/focus?macro=protein|carbs|fat&limit=20 — foods whose energy
// leans on one macro (Log screen "อาหารตามสไตล์มื้อนี้"). Declared before
// /api/foods/:foodId so "focus" isn't read as a food id.
const FOOD_CACHE_MS = 10 * MINUTE_MS;
let focusFoodsCache = { foods: null, loadedAt: 0 };
// Admin food edits call this so changed or deleted foods don't linger in the picker
// or in similar-spelling results.
function clearFoodCaches() {
  fuzzyIndexCache = { promise: null, loadedAt: 0 };
  focusFoodsCache = { foods: null, loadedAt: 0 };
}
app.get('/api/foods/focus', async (req, res) => {
  try {
    const macro = String(req.query.macro || '');
    if (!FOCUS_MACROS[macro]) {
      return res.status(400).json({ error: 'macro must be protein, carbs or fat' });
    }
    const limit = parseLimit(req.query.limit, 20, 50);
    // The food table changes rarely (admin edits); a short cache avoids a full scan per tap.
    if (!focusFoodsCache.foods || Date.now() - focusFoodsCache.loadedAt > FOOD_CACHE_MS) {
      const foods = await Food.find(
        NOT_DUPLICATE,
        { foodId: 1, nameTh: 1, nameEn: 1, kcal: 1, protein_g: 1, fat_g: 1, carbAvailable_g: 1, fiber_g: 1, sugar_g: 1, sodium_mg: 1, calcium_mg: 1, iron_mg: 1, vitaminC_mg: 1, foodGroupTh: 1, servingUnit: 1, servingSize: 1, estimated: 1 }
      ).lean();
      focusFoodsCache = { foods, loadedAt: Date.now() };
    }
    const results = rankFoodsByFocus(focusFoodsCache.foods, macro, limit);
    return res.json({ results, count: results.length });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// GET /api/foods/:foodId  — full detail for one item (all nutrient fields, per 100g)
app.get('/api/foods/:foodId', async (req, res) => {
  try {
    const food = await Food.findOne({ foodId: req.params.foodId }).lean();
    if (!food) return res.status(404).json({ error: 'food not found' });
    res.json({ food });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

// POST /api/nutrition/calculate
// Body: { items: [{ foodId: "1001", grams: 150 }, { foodId: "4012", grams: 80 }] }
// Scales each food's per-100g values by grams/100 and returns per-item + total nutrition.
const NUTRITION_MAX_ITEMS = 50;
app.post('/api/nutrition/calculate', async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required, e.g. [{ foodId, grams }]' });
    }
    if (items.length > NUTRITION_MAX_ITEMS) {
      return res.status(400).json({ error: `items array can hold at most ${NUTRITION_MAX_ITEMS} foods` });
    }
    const invalidItem = items.find((item) => {
      const grams = Number(item?.grams);
      return (
        !item ||
        (typeof item.foodId !== 'string' && typeof item.foodId !== 'number') ||
        !String(item.foodId).trim() ||
        !Number.isFinite(grams) ||
        grams <= 0 ||
        grams > 5000
      );
    });
    if (invalidItem) {
      return res.status(400).json({ error: 'Each item requires a foodId and a gram amount between 1 and 5000' });
    }

    const foodIds = items.map((i) => String(i.foodId));
    const foods = await Food.find({ foodId: { $in: foodIds } }).lean();
    const foodMap = new Map(foods.map((f) => [String(f.foodId), f]));

    const totals = Object.fromEntries(NUTRIENT_FIELDS.map((k) => [k, 0]));
    const breakdown = [];
    const notFound = [];

    for (const item of items) {
      const food = foodMap.get(String(item.foodId));
      const grams = Number(item.grams) || 0;

      if (!food) {
        notFound.push(item.foodId);
        continue;
      }

      const nutrition = scaleNutrition(food, grams, NUTRIENT_FIELDS);
      addNutritionTotals(totals, nutrition);

      breakdown.push({
        foodId: food.foodId,
        nameTh: food.nameTh,
        nameEn: food.nameEn,
        grams,
        nutrition,
      });
    }

    res.json({ totals, breakdown, notFound });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

// ---------------------------------------------------------------------------
// AI VISION FOOD SCAN ENDPOINT
// ---------------------------------------------------------------------------
const SCAN_LOW_CONFIDENCE = 0.7;

// A finite number, or a string holding one; otherwise null (Number('') and Number([]) are 0).
function scanNumber(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// The least the app needs to show a dish: a name and a weight.
function isUsableScanItem(item) {
  return typeof item?.name_th === 'string' && item.name_th.trim() !== ''
    && scanNumber(item.estimated_grams?.likely) > 0;
}

// Database candidates for one AI-detected dish: pre-filter in MongoDB on the
// whole names (the AI's name, its aliases and table aliases) and on any Thai
// word/word-pair or whole English word, then rank in server/foodMatching.
// The whole-name query runs separately so word hits can't crowd out the best rows.
async function findFoodCandidates(nameTh, nameEn, limit = 5, aliases = []) {
  const { names, terms } = candidateSearchTerms(nameTh, aliases);
  const conditions = [
    ...terms.map((term) => ({ nameTh: new RegExp(spellingRegexSource(term)) })),
    ...englishWords(nameEn).map((word) => ({ nameEn: new RegExp(`\\b${escapeRegex(word)}\\b`, 'i') })),
  ];
  if (!conditions.length) return [];
  const [nameHits, termHits] = await Promise.all([
    names.length
      ? Food.find({ ...NOT_DUPLICATE, $or: names.map((name) => ({ nameTh: new RegExp(looseNameRegexSource(name)) })) }).limit(300).lean()
      : [],
    Food.find({ ...NOT_DUPLICATE, $or: conditions }).limit(1500).lean(),
  ]);
  const pool = [...new Map([...nameHits, ...termHits].map((food) => [String(food._id), food])).values()];
  return rankFoodCandidates(pool, nameTh, nameEn, limit, { aliases });
}
const SCAN_PROMPT_MAX_LENGTH = 4000;

// Returns { model, prompt } with defaults filled in. The saved model is only
// honoured if it is still in GEMINI_SCAN_MODELS.
async function getAiScanConfig() {
  let saved = {};
  if (isMongoReady) {
    try {
      saved = (await AppSetting.findOne({ key: 'aiScan' }).lean())?.value || {};
    } catch (error) {
      console.warn('AI scan config could not be loaded:', error.message);
    }
  }
  return {
    model: geminiScanModels.includes(saved.model) ? saved.model : geminiScanModels[0],
    prompt: typeof saved.prompt === 'string' && saved.prompt.trim() ? saved.prompt : DEFAULT_SCAN_PROMPT,
  };
}

// ---- Scheduled announcements ----------------------------------------------
// Public: notices users should see right now (from notifyFrom until endsAt).
app.get('/api/announcements', async (req, res) => {
  try {
    if (!isMongoReady) return res.json({ announcements: [] });
    const items = await Announcement.find({ active: true, endsAt: { $gte: new Date() } }).lean();
    return res.json({ announcements: visibleAnnouncements(items) });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/announcements', requireAdmin, async (req, res) => {
  try {
    const items = await Announcement.find().sort({ startsAt: -1 }).limit(200).lean();
    const now = new Date();
    return res.json({
      announcements: items.map((item) => ({ ...item, id: String(item._id), status: announcementStatus(item, now) })),
    });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.post('/api/admin/announcements', requireAdmin, async (req, res) => {
  try {
    const { value, error } = validateAnnouncement(req.body);
    if (error) return res.status(400).json({ error });
    const item = await Announcement.create({ ...value, createdBy: req.admin?.email || null });
    return res.status(201).json({ announcement: { ...item.toObject(), id: String(item._id), status: announcementStatus(item) } });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.put('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'announcement not found' });
    const { value, error } = validateAnnouncement(req.body);
    if (error) return res.status(400).json({ error });
    const item = await Announcement.findByIdAndUpdate(req.params.id, value, { returnDocument: 'after' }).lean();
    if (!item) return res.status(404).json({ error: 'announcement not found' });
    return res.json({ announcement: { ...item, id: String(item._id), status: announcementStatus(item) } });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.delete('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'announcement not found' });
    const item = await Announcement.findByIdAndDelete(req.params.id).lean();
    if (!item) return res.status(404).json({ error: 'announcement not found' });
    return res.json({ deleted: String(item._id) });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/system-settings', requireAdmin, async (req, res) => {
  try {
    return res.json(await getSystemSettings({ fresh: true }));
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.put('/api/admin/system-settings', requireAdmin, async (req, res) => {
  try {
    const maxFreeScansPerDay = Number(req.body?.maxFreeScansPerDay);
    const { maintenanceMode } = req.body || {};
    if (!Number.isInteger(maxFreeScansPerDay) || maxFreeScansPerDay < 0 || maxFreeScansPerDay > 1000) {
      return res.status(400).json({ error: 'maxFreeScansPerDay must be a whole number from 0 to 1000' });
    }
    if (typeof maintenanceMode !== 'boolean') {
      return res.status(400).json({ error: 'maintenanceMode must be true or false' });
    }
    if (!isMongoReady) return res.status(503).json({ error: 'database is not connected' });

    await AppSetting.findOneAndUpdate(
      { key: 'system' },
      { value: { maxFreeScansPerDay, maintenanceMode }, updatedBy: req.admin?.email, updatedAt: new Date() },
      { upsert: true }
    );
    return res.json(await getSystemSettings({ fresh: true }));
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

app.get('/api/admin/ai-scan-config', requireAdmin, async (req, res) => {
  const config = await getAiScanConfig();
  return res.json({ ...config, models: geminiScanModels, defaultPrompt: DEFAULT_SCAN_PROMPT });
});

app.put('/api/admin/ai-scan-config', requireAdmin, async (req, res) => {
  try {
    const { model, prompt } = req.body || {};
    if (!geminiScanModels.includes(model)) {
      return res.status(400).json({ error: `model must be one of: ${geminiScanModels.join(', ')}` });
    }
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }
    if (prompt.length > SCAN_PROMPT_MAX_LENGTH) {
      return res.status(400).json({ error: `prompt must be at most ${SCAN_PROMPT_MAX_LENGTH} characters` });
    }
    if (!isMongoReady) return res.status(503).json({ error: 'database is not connected' });

    await AppSetting.findOneAndUpdate(
      { key: 'aiScan' },
      { value: { model, prompt: prompt.trim() }, updatedBy: req.admin?.email, updatedAt: new Date() },
      { upsert: true }
    );
    return res.json(await getAiScanConfig());
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// Guests (not signed in) may try the scanner a few times per IP per day before
// signing up. 0 turns the trial off. Counts every attempt, failed ones included.
const GUEST_TRIAL_SCANS_PER_DAY = (() => {
  const value = Number(process.env.GUEST_TRIAL_SCANS_PER_DAY ?? 3);
  return Number.isInteger(value) && value >= 0 ? value : 3;
})();
const guestScanLimit = rateLimit({
  name: 'guest-scan', windowMs: 24 * 60 * MINUTE_MS, max: GUEST_TRIAL_SCANS_PER_DAY, keyFn: clientIp,
});

const chatDay = createChatDay({ User, Profile, Log, normalizeFoodLog, isValidDateKey, localDateKey, sendServerError });
app.get('/api/chat/providers', requireUser, chatDay.providers);
app.put('/api/chat/consent', requireUser, chatDay.setConsent);
app.post('/api/chat', requireUser, rateLimit({
  name: 'chat', windowMs: 60 * MINUTE_MS, max: 30,
  keyFn: req => req.user?.id || req.admin.email,
  message: 'ส่งครบ 30 ข้อความในหนึ่งชั่วโมงแล้ว กรุณาลองใหม่ภายหลัง',
}), chatDay.load, createChatHandler());
app.get('/api/chat/foods', createChatFoods({ findFoodCandidates, isConfidentMatch, sendServerError }));
const chatHistory = createChatHistory({ isValidDateKey, sendServerError });
app.get('/api/chat/conversations', requireUser, chatHistory.list);
app.delete('/api/chat/conversations', requireUser, chatHistory.removeAll);
app.get('/api/chat/conversations/:id', requireUser, chatHistory.open);
app.delete('/api/chat/conversations/:id', requireUser, chatHistory.remove);
app.put('/api/chat/conversations/:id/turns/:turnId', requireUser, chatHistory.saveTurn);

// The age saved in the caller's own profile decides; an age in the request is never read.
// Admin accounts have no profile, so they can't use the AI features either.
async function callerAiAgeProblem(req) {
  const profile = req.user ? await Profile.findOne({ userId: req.user.id }, { age: 1 }).lean() : null;
  return aiAgeProblem(profile?.age);
}

// For the routes that can't work without Gemini. Runs before the photo or sound is even
// read, so a refusal uses no quota and stores nothing.
async function requireAiAge(req, res, next) {
  try {
    const refusal = await callerAiAgeProblem(req);
    return refusal ? res.status(403).json(refusal) : next();
  } catch (error) {
    return sendServerError(req, res, error);
  }
}

app.post(SCAN_PATH, requireUser, requireAiAge, scanJsonBody, (req, res) => handleScan(req, res));

app.post(TRIAL_SCAN_PATH, (req, res, next) => {
  if (GUEST_TRIAL_SCANS_PER_DAY === 0) {
    return res.status(403).json({ error: 'ยังไม่เปิดให้ทดลองสแกน กรุณาสมัครสมาชิกเพื่อใช้งาน', code: 'TRIAL_DISABLED' });
  }
  const refusal = guestAgeProblem(req.get(ADULT_HEADER));
  return refusal ? res.status(403).json(refusal) : next();
}, guestScanLimit, trialScanJsonBody, (req, res) => handleScan(req, res, { guest: true }));

// Off unless SHADOW_SCAN_URL is set. The photo goes to that address, so keep it on our own machines.
const classifyInShadow = createShadowScanner({ url: process.env.SHADOW_SCAN_URL });

// Off unless SCAN_TEAM and SCAN_TEAM_USERS are set: these photos go to other companies.
const scanTeam = teamSettings(process.env);
const runScanTeam = createScanTeam({
  mode: scanTeam.mode,
  providers: scanTeam.mode === 'off' ? [] : backupProviders(process.env, { setting: 'SCAN_TEAM_PROVIDERS' }),
  ask: async (provider, { base64, mimeType }) => {
    const answer = await requestScan(provider, { env: process.env, ...BACKUP_TASK, base64, mimeType });
    const [first] = parseScanJson(answer.candidates[0].content.parts[0].text).items || [];
    const nameTh = String(first?.name_th || '').trim().slice(0, 120);
    if (!nameTh) throw new Error('no food in the answer');
    const aliases = (Array.isArray(first.aliases) ? first.aliases : []).filter((alias) => typeof alias === 'string');
    const [food] = await findFoodCandidates(nameTh, String(first.name_en || ''), 1, aliases);
    return { nameTh, foodId: food ? String(food.foodId) : null, dbNameTh: food?.nameTh || null };
  },
});

async function handleScan(req, res, { guest = false } = {}) {
  // Set when a quota slot is taken; given back in `finally` unless the scan counted.
  let releaseScanSlot = null;
  let scanCounted = false;
  try {
    const { imageBase64, mimeType = 'image/jpeg' } = req.body || {};
    // Guest photos are never stored: there is no account to consent or to own them.
    const storeImage = !guest && req.body?.storeImage === true;
    // From the token, not the body, so the daily quota can't be dodged. Admin and guest scans have no user.
    const userId = guest ? null : req.user?.id || null;
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      return res.status(400).json({ error: 'imageBase64 is required' });
    }
    if (!/^image\/(jpeg|png|webp)$/i.test(mimeType)) {
      return res.status(400).json({ error: 'mimeType must be JPEG, PNG, or WEBP' });
    }

    const apiKey = geminiApiKey;
    if (!apiKey) {
      return res.status(503).json({ error: 'บริการวิเคราะห์ภาพยังไม่พร้อมใช้งาน กรุณาตั้งค่า GEMINI_API_KEY หรือค้นหาอาหารด้วยตนเอง' });
    }

    // Daily free-scan quota (Admin → Settings). Reserved atomically so parallel
    // scans can't overshoot it; failed scans hand the slot back (see `finally`).
    const { maxFreeScansPerDay } = await getSystemSettings();
    if (maxFreeScansPerDay > 0 && userId && isMongoReady) {
      releaseScanSlot = await reserveScanSlot({ userId, dateKey: localDateKey(), max: maxFreeScansPerDay });
      if (!releaseScanSlot) {
        return res.status(429).json({
          error: `วันนี้ใช้สแกนครบ ${maxFreeScansPerDay} ครั้งแล้ว กรุณาลองใหม่พรุ่งนี้ หรือค้นหาอาหารด้วยตนเอง`,
          code: 'SCAN_QUOTA_EXCEEDED',
        });
      }
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    let scanId = null;
    let usedModel = null;
    const startedAt = Date.now();
    // Runs beside Gemini and never rejects; only logScan reads it, after the user has the answer.
    const shadowAnswer = classifyInShadow(cleanBase64, mimeType);
    // Sent to the app and back with the saved food, to compare both AIs with the user's choice.
    const scanLogId = isMongoReady ? new mongoose.Types.ObjectId() : null;
    // Fire-and-forget: an audit-log failure must never break the scan response.
    const logScan = (status, fields = {}) => {
      if (!scanLogId) return;
      ScanLog.create({
        _id: scanLogId,
        userId,
        guest,
        scanId,
        mimeType,
        model: usedModel,
        status,
        latencyMs: Date.now() - startedAt,
        tokens: Number(data?.usageMetadata?.totalTokenCount) || null,
        ...fields,
      }).then(async () => {
        const shadow = await shadowAnswer;
        if (shadow) await ScanLog.updateOne({ _id: scanLogId }, { $set: { shadow } });
        const tester = scanTeam.mode !== 'off' && !guest && scanTeam.users.has(req.user?.email);
        // Backup answers are named "groq/…"; the comparison is about Gemini's own.
        if (tester && fields.items?.length && !usedModel.includes('/')) {
          const team = await runScanTeam(fields.items, shadow, { base64: cleanBase64, mimeType });
          await ScanLog.updateOne({ _id: scanLogId }, { $set: { team } });
        }
      }).catch((logError) => console.warn('Scan audit log could not be saved:', logError.message));
    };

    if (storeImage === true) {
      try {
        const savedScan = await ScanImage.create({ userId, imageBase64: cleanBase64, mimeType });
        scanId = savedScan._id.toString();
      } catch (storageError) {
        console.warn('Consented scan image could not be saved:', storageError.message);
      }
    }

    const scanConfig = await getAiScanConfig();
    const promptText = scanConfig.prompt;
    // Admin's chosen model first; the remaining configured models stay as fallbacks.
    const scanModels = [scanConfig.model, ...geminiScanModels.filter((m) => m !== scanConfig.model)];

      let data;
      try {
        data = await requestWithGeminiFallback(
          scanModels,
          (model) => {
            usedModel = model;
            return requestGemini(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`,
              geminiScanBody(model, promptText, cleanBase64, mimeType),
              Math.max(1000, Math.min(GEMINI_TIMEOUT_MS, startedAt + SCAN_BUDGET_MS - Date.now()))
            );
          },
          {
            onFallback: (fromModel, toModel, error) => {
              console.warn('Gemini scan switching to fallback model:', {
                fromModel,
                toModel,
                status: error.status || null,
                code: error.code || null,
              });
            },
          }
        ).catch(async (geminiError) => {
          if (!scanBackups.length || !canBackupHelp(geminiError)) throw geminiError;
          console.warn('Gemini scan failed, asking the backups:', { status: geminiError.status || null, code: geminiError.code || null });
          const answer = await scanWithBackups(scanBackups, {
            env: process.env,
            ...BACKUP_TASK,
            base64: cleanBase64,
            mimeType,
            deadline: startedAt + SCAN_BUDGET_MS,
            onError: (name, error) => console.error('Backup scan failed:', { name, status: error.status || null, message: error.message }),
          });
          // Gemini's error is the one worth showing: it is the main service.
          if (!answer) throw geminiError;
          usedModel = answer.model;
          return answer.data;
        });
      } catch (geminiError) {
        const details = getGeminiScanError(geminiError);
        console.error('Gemini scan failed:', {
          status: geminiError.status || null,
          code: geminiError.code || null,
          message: geminiError.message,
        });
        logScan('failed', { error: details.error || geminiError.message });
        return res.status(502).json(details);
      }

      const responseText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!responseText) {
        logScan('failed', { error: 'empty Gemini response' });
        return res.status(502).json({ error: 'AI ไม่ได้ส่งผลวิเคราะห์กลับมา กรุณาลองใหม่' });
      }

      let parsed;
      try {
        parsed = parseScanJson(responseText);
      } catch (parseError) {
        console.warn('Gemini returned malformed scan JSON:', parseError.message);
        logScan('failed', { error: 'malformed Gemini JSON' });
        return res.status(502).json({ error: 'AI ส่งผลวิเคราะห์ในรูปแบบที่อ่านไม่ได้ กรุณาลองใหม่' });
      }
      // One unusable dish fails the whole scan: leaving it out would show a meal, and a
      // calorie total, that looks complete but isn't.
      if (!Array.isArray(parsed.items) || !parsed.items.every(isUsableScanItem)) {
        logScan('failed', { error: 'incomplete item data' });
        return res.status(502).json({ error: 'AI ส่งข้อมูลอาหารไม่ครบถ้วน กรุณาลองใหม่', code: 'INCOMPLETE_SCAN_RESULT' });
      }
      if (parsed.items.length === 0) {
        scanCounted = true; // a "no food" answer still used Gemini, as before
        logScan('no_food');
        return res.status(422).json({ error: 'ไม่พบรายการอาหารในภาพ กรุณาลองถ่ายใหม่หรือค้นหาอาหารด้วยตนเอง' });
      }

      const rawItems = await splitScanToppings(parsed.items, async (egg) => {
        const [food] = await findFoodCandidates(egg, '', 1);
        return isConfidentMatch(food) ? food : undefined;
      }).catch((splitError) => {
        console.warn('Scan toppings could not be split:', splitError.message);
        return parsed.items;
      });

      const items = [];
      for (const rawItem of rawItems) {
        const nameTh = rawItem.name_th.trim();
        const grams = rawItem.estimated_grams;

        const box = Array.isArray(rawItem.box_2d) && rawItem.box_2d.length === 4 &&
          rawItem.box_2d.every((value) => Number.isFinite(Number(value)))
          ? rawItem.box_2d.map(Number)
          : null;
        const nameEn = String(rawItem.name_en || '').trim();
        const aliases = (Array.isArray(rawItem.aliases) ? rawItem.aliases : [])
          .map((alias) => String(alias || '').trim())
          .filter((alias) => alias && alias.length <= 80 && alias !== nameTh)
          .slice(0, 5);
        let candidates = [];
        try {
          candidates = await findFoodCandidates(nameTh, nameEn, 5, aliases);
        } catch (matchError) {
          console.warn('Food candidate lookup failed:', matchError.message);
        }

        items.push({
          name_th: nameTh,
          name_en: nameEn,
          aliases,
          box_2d: box,
          cooking_method: String(rawItem.cooking_method || ''),
          estimated_grams: {
            min: Math.max(0, Number(grams.min) || 0),
            likely: Number(grams.likely),
            max: Math.max(Number(grams.likely), Number(grams.max) || Number(grams.likely)),
          },
          estimated_nutrition: Object.fromEntries(
            ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'calcium', 'iron', 'vitaminC']
              .map((key) => {
                // null tells the app "no data"; a negative estimate is no data either.
                const value = scanNumber(rawItem.estimated_nutrition?.[key]);
                return [key, value !== null && value >= 0 ? value : null];
              })
          ),
          confidence: Math.max(0, Math.min(1, Number(rawItem.confidence) || 0)),
          candidates: candidates.map((food) => ({
            foodId: String(food.foodId),
            nameTh: food.nameTh,
            nameEn: food.nameEn,
            matchType: food.matchType,
            matchScore: food.matchScore,
            // The app pre-selects this candidate instead of the AI's own estimate.
            confident: isConfidentMatch(food),
            estimated: Array.isArray(food.estimated) ? food.estimated : [],
            servingUnit: food.servingUnit || null,
            per100g: {
              kcal: food.kcal,
              protein_g: food.protein_g,
              fat_g: food.fat_g,
              carbAvailable_g: food.carbAvailable_g,
              fiber_g: food.fiber_g,
              sugar_g: food.sugar_g,
              sodium_mg: food.sodium_mg,
              calcium_mg: food.calcium_mg,
              iron_mg: food.iron_mg,
              vitaminC_mg: food.vitaminC_mg,
            },
          })),
        });
      }

      const topConfidence = Math.max(...items.map((item) => item.confidence));
      scanCounted = true;
      logScan(topConfidence < SCAN_LOW_CONFIDENCE ? 'low_conf' : 'success', {
        items: items.map(({ name_th, confidence, candidates: [first] }) => ({
          name_th, confidence, foodId: first?.foodId, dbNameTh: first?.nameTh,
        })),
        topConfidence,
      });

    return res.json({
      success: true,
      source: 'gemini_vision',
      scanId,
      scanLogId,
      result: {
        reference_object: String(parsed.reference_object || ''),
        items,
      },
    });
  } catch (err) {
    console.error('AI Scan Error:', err.message);
    sendServerError(req, res, err);
  } finally {
    if (releaseScanSlot && !scanCounted) {
      releaseScanSlot().catch((releaseError) => console.warn('Scan quota slot could not be released:', releaseError.message));
    }
  }
}

// POST /api/ai/parse-meal
// Body: { text: "เมื่อวานเย็น ข้าวมันไก่ 1 จาน กับชาเย็น", today: "2026-12-27" (the phone's own day) }
// Splits the text into foods for the review screen; saves nothing. See server/mealParser.js.
const MEAL_TEXT_TIMEOUT_MS = 8000;
const MEAL_TEXT_CANDIDATES = 5;
const mealTextUser = (req) => req.user?.id || req.admin?.email;
const mealTextLimits = [
  rateLimit({ name: 'parse-meal', windowMs: MINUTE_MS, max: 10, keyFn: mealTextUser }),
  rateLimit({ name: 'parse-meal-day', windowMs: 24 * 60 * MINUTE_MS, max: 100, keyFn: mealTextUser }),
];

app.post('/api/ai/parse-meal', requireUser, ...mealTextLimits, async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const { today } = req.body || {};
    if (!text || text.length > MEAL_TEXT_MAX_LENGTH) {
      return res.status(400).json({ error: `พิมพ์รายการอาหารไม่เกิน ${MEAL_TEXT_MAX_LENGTH} ตัวอักษร`, code: 'INVALID_TEXT' });
    }
    if (!isValidDateKey(today) || !isAroundToday(today)) {
      return res.status(400).json({ error: 'วันที่ในเครื่องไม่ถูกต้อง กรุณาตรวจสอบการตั้งวันที่', code: 'INVALID_TODAY' });
    }
    // Under 18 the rules answer alone.
    const tooYoung = Boolean(await callerAiAgeProblem(req));
    const result = await parseMeal({
      text,
      today,
      aiOff: tooYoung,
      askAi: tooYoung || !geminiApiKey ? null : (input) => requestGemini(
        `https://generativelanguage.googleapis.com/v1beta/models/${MEAL_TEXT_MODEL}:generateContent?key=${geminiApiKey}`,
        mealTextBody(input),
        MEAL_TEXT_TIMEOUT_MS
      ),
      findFoods: async (name, nameEn) => {
        const matches = await findFoodCandidates(name, nameEn, MEAL_TEXT_CANDIDATES);
        const similar = matches.length < 3 ? await findSimilarFoods(name, matches, 3 - matches.length) : [];
        return [...matches.map((food) => ({ ...food, confident: isConfidentMatch(food) })), ...similar];
      },
      // Never the text itself: what someone ate is personal.
      onAiError: (error) => console.warn('Meal text AI failed, using the rules:', { status: error.status || null, code: error.code || error.name }),
    });
    if (result.problem === 'TOO_MANY_ITEMS') {
      return res.status(422).json({ error: 'รายการเยอะเกินไป กรุณาแบ่งส่งทีละมื้อ', code: result.problem });
    }
    if (result.problem) {
      return res.status(422).json({ error: 'ไม่พบชื่ออาหารในข้อความ ลองพิมพ์ชื่อเมนู เช่น "ข้าวมันไก่ 1 จาน"', code: result.problem });
    }
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendServerError(req, res, error);
  }
});

// POST /api/ai/transcribe
// Body: { audioBase64, mimeType } (up to 30 s). Returns { text } for the user to check; keeps nothing.
const SPEECH_TIMEOUT_MS = 15000;
const speechLimits = [
  rateLimit({ name: 'transcribe', windowMs: MINUTE_MS, max: 6, keyFn: mealTextUser }),
  rateLimit({ name: 'transcribe-day', windowMs: 24 * 60 * MINUTE_MS, max: 40, keyFn: mealTextUser }),
];

app.post('/api/ai/transcribe', requireUser, requireAiAge, ...speechLimits, async (req, res) => {
  const recording = readRecording(req.body);
  if (!recording) return res.status(400).json({ error: 'ไฟล์เสียงไม่ถูกต้องหรือยาวเกินไป ลองพูดใหม่ให้สั้นลง', code: 'INVALID_AUDIO' });
  const unavailable = { error: 'ตอนนี้ถอดเสียงไม่ได้ พิมพ์หรือใช้ไมค์บนแป้นพิมพ์แทนได้เลย', code: 'SPEECH_UNAVAILABLE' };
  if (!geminiApiKey) return res.status(503).json(unavailable);
  try {
    const text = readSpeechAnswer(await requestGemini(
      `https://generativelanguage.googleapis.com/v1beta/models/${SPEECH_MODEL}:generateContent?key=${geminiApiKey}`,
      speechBody(recording),
      SPEECH_TIMEOUT_MS
    ));
    if (!text) return res.status(422).json({ error: 'ไม่ได้ยินเสียงพูด ลองพูดใกล้ไมค์อีกครั้ง', code: 'NO_SPEECH' });
    return res.json({ success: true, text });
  } catch (error) {
    console.warn('Speech to text failed:', { status: error.status || null, code: error.code || error.name });
    return res.status(502).json(unavailable);
  }
});

app.get('/api/scan-images/:scanId', requireUser, async (req, res) => {
  try {
    const scan = await ScanImage.findById(req.params.scanId).lean();
    // Same 404 for "not yours" so scan ids can't be probed.
    if (!scan || (!req.admin && scan.userId !== req.user.id)) {
      return res.status(404).json({ error: 'scan image not found' });
    }
    res.json({ scan });
  } catch (error) {
    sendServerError(req, res, error);
  }
});

// ---------------------------------------------------------------------------
// TICKET / REPORT ENDPOINTS
// ---------------------------------------------------------------------------
const handleCreateTicket = async (req, res) => {
  try {
    const { topic, detail } = req.body;
    // Signed-in users file tickets as themselves; only an admin may name another email.
    const userId = req.user ? req.user.id : String(req.body.userId || '');
    const userEmail = req.user ? req.user.email : String(req.body.userEmail || '');
    if (!userEmail || typeof topic !== 'string' || !topic.trim()) {
      return res.status(400).json({ error: 'userEmail and topic are required' });
    }
    const fields = {
      userId,
      userEmail: userEmail.trim().toLowerCase(),
      topic: topic.trim().slice(0, 200),
      detail: String(detail || '').trim().slice(0, 5000),
      status: 'Open',
    };
    // 8 random hex chars (~4 billion ids); retry on the rare unique-index collision.
    let ticket;
    for (let attempt = 0; !ticket; attempt += 1) {
      const ticketId = `TK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      try {
        ticket = await Ticket.create({ ...fields, ticketId });
      } catch (error) {
        if (error?.code !== 11000 || attempt >= 4) throw error;
      }
    }
    res.status(201).json({ ticket });
  } catch (error) {
    sendServerError(req, res, error);
  }
};

const handleGetTickets = async (req, res) => {
  try {
    // Users always get their own tickets; admins get all, or one email via ?email=.
    const email = req.user ? req.user.email : String(req.query.email || '').trim().toLowerCase();
    const filter = email ? { userEmail: email } : {};
    const tickets = await Ticket.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ tickets });
  } catch (error) {
    sendServerError(req, res, error);
  }
};

const handleUpdateTicket = async (req, res) => {
  try {
    const { status } = req.body;
    const { id } = req.params;
    if (!['Open', 'In Progress', 'Resolved'].includes(status)) {
      return res.status(400).json({ error: 'status must be Open, In Progress, or Resolved' });
    }
    const filter = mongoose.Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { ticketId: id }] } : { ticketId: id };
    const ticket = await Ticket.findOneAndUpdate(filter, { status }, { returnDocument: 'after' });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    res.json({ ticket });
  } catch (error) {
    sendServerError(req, res, error);
  }
};

const handleDeleteTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const filter = mongoose.Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { ticketId: id }] } : { ticketId: id };
    const ticket = await Ticket.findOneAndDelete(filter);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    res.json({ success: true, ticket });
  } catch (error) {
    sendServerError(req, res, error);
  }
};

app.post('/tickets', requireUser, handleCreateTicket);
app.post('/api/tickets', requireUser, handleCreateTicket);
app.get('/tickets', requireUser, handleGetTickets);
app.get('/api/tickets', requireUser, handleGetTickets);
app.patch('/tickets/:id', requireAdmin, handleUpdateTicket);
app.patch('/api/tickets/:id', requireAdmin, handleUpdateTicket);
app.delete('/tickets/:id', requireAdmin, handleDeleteTicket);
app.delete('/api/tickets/:id', requireAdmin, handleDeleteTicket);

// ---------------------------------------------------------------------------
// SERVER STARTUP
// ---------------------------------------------------------------------------
// FIX: previously connectMongo() was fired-and-forgotten while app.listen()
// ran immediately after, so the server could accept requests (e.g. register)
// before Mongoose had actually finished connecting to Atlas. Any query that
// arrived in that window would sit in Mongoose's command buffer and, if the
// connection wasn't ready within 10s, fail with:
//   "Operation `logs.insertOne()` buffering timed out after 10000ms"
// Waiting for connectMongo() to finish before app.listen() removes that race.
const port = process.env.PORT || 3001;

async function startServer() {
  const problems = productionProblems();
  if (problems.length) {
    problems.forEach((problem) => console.error(`❌ ${problem}`));
    process.exit(1);
  }
  // Wait for the first attempt so early requests don't race the connection;
  // the admin account is ensured from the 'connected' handler.
  await connectMongo();

  const server = app.listen(port, () => {
    console.log(`🚀 Server listening on port ${port}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`⚠️ Port ${port} is currently in use (another server is probably still running).`);
      console.error(`👉 Stop that server, or find it with "netstat -ano | findstr :${port}" and end only that PID, or change PORT in .env.`);
    } else {
      console.error('❌ Server error:', err);
    }
  });
}

// Start only when run directly (`node server.js`); tests require the app
// and connect it to their own database.
if (require.main === module) {
  startServer();
}

module.exports = { app, setPasswordResetSender };
