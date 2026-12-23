// Backup food scan through Groq (Qwen, reads images), for when Gemini is down or out of
// quota. Takes the same instructions and returns Gemini's response shape, so the scan
// route handles both the same way. Limits and test results: docs/groq-scan.md

const { SCAN_RESPONSE_SCHEMA } = require('./scanPrompt');

const GROQ_SCAN_MODEL = 'qwen/qwen3.8-27b';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
// The app waits 90 s and Gemini's attempts can use about 77 s of it.
const TIMEOUT_MS = 10_000;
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

/** False for a photo Gemini refused: another model won't fix the photo. */
function canGroqHelp(geminiError) {
  return ![400, 413].includes(Number(geminiError?.status));
}

async function requestGroqScan({ apiKey, prompt, base64, mimeType, timeoutMs = TIMEOUT_MS, fetchImpl }) {
  const response = await (fetchImpl || fetch)(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: GROQ_SCAN_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      }],
      // Best effort on this model: the scan route still checks every field.
      response_format: { type: 'json_schema', json_schema: { name: 'food_scan', schema: toJsonSchema(SCAN_RESPONSE_SCHEMA) } },
      reasoning_effort: 'none',
      temperature: 0.2,
      max_completion_tokens: MAX_OUTPUT_TOKENS,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error?.message || `Groq HTTP ${response.status}`);
    error.status = response.status;
    error.retryAfterSeconds = Number(response.headers.get('retry-after')) || null;
    throw error;
  }
  const choice = data?.choices?.[0];
  if (!choice?.message?.content) throw new Error('empty Groq response');
  if (choice.finish_reason === 'length') throw new Error('Groq answer was cut off');
  return {
    candidates: [{ content: { parts: [{ text: choice.message.content }] } }],
    usageMetadata: { totalTokenCount: data.usage?.total_tokens },
  };
}

module.exports = { GROQ_SCAN_MODEL, canGroqHelp, requestGroqScan, toJsonSchema };
