const { test } = require('node:test');
const assert = require('node:assert/strict');
const { geminiScanBody } = require('../server/scanPrompt');

test('only 3.6 Flash is told to think less; other models keep their default', () => {
  const config = (...args) => geminiScanBody(...args).generationConfig;
  assert.deepEqual(config('gemini-3.6-flash', 'p', 'aGk=', 'image/png').thinkingConfig, { thinkingLevel: 'low' });
  assert.ok(!('thinkingConfig' in config('gemini-3.5-flash-lite', 'p', 'aGk=', 'image/png')));
  assert.deepEqual(config('gemini-3.8-flash', 'p', 'aGk=', 'image/png', 'low').thinkingConfig, { thinkingLevel: 'low' });
});

test('the request carries the prompt and the photo', () => {
  const [{ parts: [text, image] }] = geminiScanBody('m', 'คำสั่ง', 'aGk=', 'image/png').contents;
  assert.equal(text.text, 'คำสั่ง');
  assert.deepEqual(image.inline_data, { mime_type: 'image/png', data: 'aGk=' });
});
