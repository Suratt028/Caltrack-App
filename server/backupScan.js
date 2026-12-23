// Backup food scan for when every Gemini model has failed: free vision models from other
// providers, all speaking the OpenAI chat format. They get the same instructions and
// return Gemini's response shape, so the scan route handles every answer the same way.
// Keys, free limits and test results: docs/backup-scan.md

const { SCAN_RESPONSE_SCHEMA } = require('./scanPrompt');

// Cloudflare took 13 s for half of 30 test photos and up to 45 s. The scan's own
// deadline still applies, so a slow Gemini failure leaves less.
const TIMEOUT_MS = 45_000;
const MAX_OUTPUT_TOKENS = 2500;

/** Gemini's schema ("OBJECT", "STRING") as standard JSON Schema. */
function toJsonSchema(schema) {
  const out = { ...schema, type: schema.type.toLowerCase() };
  if (schema.items) out.items = toJsonSchema(schema.items);
  if (schema.properties) {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toJsonSchema(value)]));
    out.additionalProperties = false;
  }
  return out;
}
const JSON_SCHEMA = toJsonSchema(SCAN_RESPONSE_SCHEMA);

// `env` lists the .env names that must all be set. `body` holds what differs between them:
// how to switch thinking off, and how to ask for JSON. Models that can't take a schema
// get it in the prompt (`schemaInPrompt`).
const PROVIDERS = {
  groq: {
    env: ['GROQ_API_KEY'],
    model: 'qwen/qwen3.8-27b',
    url: () => 'https://api.groq.com/openai/v1/chat/completions',
    body: {
      reasoning_effort: 'none',
      // Groq's advice for this model without thinking. At a low temperature it repeated
      // one ingredient until the answer was cut off.
      temperature: 0.7,
      top_p: 0.8,
      presence_penalty: 1.5,
      // The free plan refuses requests that may write more than 1,000 tokens a minute.
      max_completion_tokens: 950,
      response_format: { type: 'json_schema', json_schema: { name: 'food_scan', schema: JSON_SCHEMA } },
    },
  },
  cloudflare: {
    env: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
    // Chosen over Qwen 3.8 here: by list price a photo uses about a seventh of the free allowance.
    model: '@cf/google/gemma-4-26b-a4b-it',
    url: (env) => `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/ai/v1/chat/completions`,
    body: { chat_template_kwargs: { enable_thinking: false } },
    schemaInPrompt: true,
  },
  openrouter: {
    env: ['OPENROUTER_API_KEY'],
    model: 'google/gemma-4-31b-it:free',
    url: () => 'https://openrouter.ai/api/v1/chat/completions',
    body: { reasoning: { enabled: false }, response_format: { type: 'json_object' } },
    schemaInPrompt: true,
  },
};

const isSetUp = (name, env) => PROVIDERS[name].env.every((key) => env[key]);

/** The .env `setting` "groq,openrouter" → the providers to use, in that order. Problems go to `warn`. */
function backupProviders(env, { setting = 'SCAN_BACKUP', warn = console.warn } = {}) {
  const names = [...new Set(String(env[setting] || '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean))];
  return names.filter((name) => {
    if (!Object.hasOwn(PROVIDERS, name)) {
      warn(`${setting}: unknown provider "${name}" (use ${Object.keys(PROVIDERS).join(', ')})`);
      return false;
    }
    if (!isSetUp(name, env)) {
      warn(`${setting}: ${name} is skipped, it needs ${PROVIDERS[name].env.join(' and ')}`);
      return false;
    }
    return true;
  });
}

/** Asks one provider. Errors carry `status` and `retryAfterSeconds` when known. */
async function requestScan(name, { env, prompt, base64, mimeType, timeoutMs = TIMEOUT_MS, fetchImpl }) {
  const provider = PROVIDERS[name];
  const instructions = provider.schemaInPrompt
    ? `${prompt}\n\nตอบเป็น JSON อย่างเดียว ไม่มีข้อความอื่น ตาม JSON Schema นี้:\n${JSON.stringify(JSON_SCHEMA)}`
    : prompt;
  const response = await (fetchImpl || fetch)(provider.url(env), {
    method: 'POST',
    // The first name in `env` is always the secret key.
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env[provider.env[0]]}` },
    body: JSON.stringify({
      model: provider.model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: instructions },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      }],
      temperature: 0.2,
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      ...provider.body,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => null);
  // OpenRouter can report a provider's failure inside a 200 answer.
  const problem = data?.error || data?.errors?.[0] || data?.choices?.[0]?.error;
  if (!response.ok || problem) {
    const error = new Error(problem?.message || `${name} HTTP ${response.status}`);
    error.status = response.ok ? Number(problem.code) || 502 : response.status;
    error.retryAfterSeconds = Number(response.headers.get('retry-after')) || null;
    throw error;
  }
  const choice = data?.choices?.[0];
  if (!choice?.message?.content) throw new Error(`${name}: empty answer`);
  if (choice.finish_reason === 'length') throw new Error(`${name}: answer was cut off`);
  return {
    candidates: [{ content: { parts: [{ text: choice.message.content }] } }],
    usageMetadata: { totalTokenCount: data.usage?.total_tokens },
  };
}

/** False for a photo Gemini refused: another model won't fix the photo. */
function canBackupHelp(geminiError) {
  return ![400, 413].includes(Number(geminiError?.status));
}

/**
 * Tries each provider until one answers or `deadline` (ms timestamp) is near.
 * Returns { data, model } with model as "groq/qwen/…", or null when none answered.
 */
async function scanWithBackups(names, { deadline, onError = () => {}, ...request }) {
  for (const name of names) {
    const left = deadline - Date.now();
    if (left < 2000) break;
    try {
      const data = await requestScan(name, { ...request, timeoutMs: Math.min(TIMEOUT_MS, left) });
      return { data, model: `${name}/${PROVIDERS[name].model}` };
    } catch (error) {
      onError(name, error);
    }
  }
  return null;
}

module.exports = { PROVIDERS, backupProviders, canBackupHelp, isSetUp, requestScan, scanWithBackups, toJsonSchema };
