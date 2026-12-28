const instructions = [
  'คุณคือผู้ช่วย CalTrack AI ตอบภาษาของผู้ใช้ เริ่มต้นด้วยภาษาไทย ใช้ข้อความธรรมดา กระชับ เป็นมิตร',
  'ช่วยเรื่องอาหาร เมนู และการใช้งาน CalTrackApp ระบุปริมาณและสมมติฐานเมื่อประมาณสารอาหาร',
  'คุณเห็นแค่บทสนทนา ไม่มีสิทธิ์อ่านโปรไฟล์หรือบันทึกอาหาร ห้ามอ้างว่าทำรายการในแอปได้',
  'ไม่วินิจฉัยโรค ไม่แนะนำการอดอาหารหรือการลดน้ำหนักที่เสี่ยง แนะนำให้ปรึกษาผู้เชี่ยวชาญเมื่อจำเป็น',
].join(' ');

function createChatHandler({ apiKey = process.env.GEMINI_API_KEY, fetchImpl = fetch,
  model = process.env.GEMINI_CHAT_MODEL?.trim() || 'gemini-3.5-flash-lite' } = {}) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const messages = req.body?.messages;
    if (!Array.isArray(messages) || messages.length > 11 || messages.length % 2 !== 1 ||
        !messages.every((m, i) => m?.role === (i % 2 ? 'assistant' : 'user') &&
          typeof m.content === 'string' && m.content.trim() && m.content.length <= (i % 2 ? 4000 : 1000))) {
      return res.status(400).json({ error: 'ตรวจสอบข้อความอีกครั้ง พิมพ์ได้ไม่เกิน 1,000 ตัวอักษร' });
    }
    const unavailable = () => res.status(503).json({ error: 'แชท AI ยังไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง' });
    if (!apiKey?.trim()) return unavailable();
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey.trim(), 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instructions }] },
          generationConfig: { maxOutputTokens: 2048 },
          contents: messages.map(({ role, content }) => ({
            role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content.trim() }],
          })),
        }),
      });
      if (!response.ok) {
        console.warn('Chat provider HTTP status', response.status);
        return unavailable();
      }
      const candidate = (await response.json())?.candidates?.[0];
      if (!Array.isArray(candidate?.content?.parts) ||
          (candidate.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))) return unavailable();
      const answer = candidate.content.parts.filter(p => !p?.thought && typeof p?.text === 'string')
        .map(p => p.text).join('');
      if (!answer.trim()) return unavailable();
      return res.json({ reply: answer.trim().slice(0, 4000) });
    } catch (error) {
      console.warn('Chat provider unavailable', error.name);
      return unavailable();
    }
  };
}

module.exports = { createChatHandler };
