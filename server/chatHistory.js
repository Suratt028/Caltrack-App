// Keeps chat conversations per account, so phone and web show the same history.
//
// GET    /api/chat/conversations                     -> { conversations: [{ id, title, updatedAt }] }, newest first
// GET    /api/chat/conversations/:id                 -> { conversation: { id, title, updatedAt, turns } }
// PUT    /api/chat/conversations/:id/turns/:turnId   { turn } -> { success } (adds the turn, or replaces it)
// DELETE /api/chat/conversations/:id                 -> { success }
// DELETE /api/chat/conversations                     -> { success }
//
// This is only a store: what the AI gets is still what POST /api/chat is sent. Every query
// holds the account from the token, so somebody else's conversation is simply not found.
const mongoose = require('mongoose');
const { isChatProvider } = require('./chat');

const MAX_CONVERSATIONS = 50;
const MAX_TURNS = 100;
const TITLE_LENGTH = 60;
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const CARDS = ['summary', 'charts'];
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];

const conversationSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  id: { type: String, required: true },
  title: String,
  updatedAt: Date,
  turns: [Object],
});
conversationSchema.index({ userId: 1, id: 1 }, { unique: true });
conversationSchema.index({ userId: 1, updatedAt: -1 });
const Conversation = mongoose.model('ChatConversation', conversationSchema, 'chatConversations');

const text = (value, max) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);
const amount = (value, max) => (typeof value === 'number' && value >= 0 && value <= max ? value : undefined);
const present = (fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

/** The known fields of one turn, or null when it has no question. Anything else is dropped. */
function readTurn(id, turn, isValidDateKey) {
  const day = (value) => (isValidDateKey(value) ? value : undefined);
  const question = text(turn?.question, 1000);
  if (!question) return null;
  const { add } = turn;
  const saved = add?.saved;
  return present({
    id,
    question,
    day: day(turn.day),
    cards: CARDS.filter((card) => Array.isArray(turn.cards) && turn.cards.includes(card)),
    reply: text(turn.reply, 4000),
    source: isChatProvider(turn.source) ? turn.source : undefined,
    usedDay: day(turn.usedDay),
    options: Array.isArray(turn.options) ? turn.options.slice(0, 6).map((option) => present({
      kind: option?.kind === 'dish' ? 'dish' : 'ask', text: text(option?.text, 80), note: text(option?.note, 80),
    })).filter((option) => option.text) : undefined,
    // A food the user asked to add; `saved` once it is in the log.
    add: add && typeof add === 'object' ? present({
      name: text(add.name, 200),
      guess: add.guess === true || undefined,
      quantity: amount(add.quantity, 5000),
      unit: text(add.unit, 20),
      meal: oneOf(add.meal, MEALS),
      saved: saved && typeof saved === 'object' ? present({
        logId: text(saved.logId, 64), name: text(saved.name, 200), amount: text(saved.amount, 60),
        kcal: amount(saved.kcal, 20000), meal: oneOf(saved.meal, MEALS), day: day(saved.day),
      }) : undefined,
    }) : undefined,
  });
}

function createChatHistory({ isValidDateKey, sendServerError }) {
  const guarded = (handler) => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!req.user) return res.status(403).json({ error: 'บัญชีผู้ดูแลระบบไม่มีประวัติแชต', code: 'NO_DIARY' });
    try {
      return await handler(req, res, req.user.id);
    } catch (error) {
      // Only the kind of failure: the error itself could quote the conversation.
      return sendServerError(req, res, new Error(`chat history ${error.name} ${error.code || ''}`));
    }
  };
  const notFound = (res) => res.status(404).json({ error: 'ไม่พบบทสนทนานี้' });

  const list = guarded(async (req, res, userId) => {
    const conversations = await Conversation.find({ userId }, { _id: 0, id: 1, title: 1, updatedAt: 1 })
      .sort({ updatedAt: -1 }).limit(MAX_CONVERSATIONS).lean();
    return res.json({ conversations });
  });

  const open = guarded(async (req, res, userId) => {
    const conversation = await Conversation.findOne({ userId, id: req.params.id }, { _id: 0, userId: 0, __v: 0 }).lean();
    return conversation ? res.json({ conversation }) : notFound(res);
  });

  const saveTurn = guarded(async (req, res, userId) => {
    const { id, turnId } = req.params;
    const turn = ID.test(id) && ID.test(turnId) && readTurn(turnId, req.body?.turn, isValidDateKey);
    if (!turn) return res.status(400).json({ error: 'ข้อมูลบทสนทนาไม่ถูกต้อง' });
    const updatedAt = new Date();
    const replace = () => Conversation.updateOne({ userId, id, 'turns.id': turnId }, { $set: { 'turns.$': turn, updatedAt } });
    if ((await replace()).matchedCount) return res.json({ success: true });
    try {
      const { upsertedCount } = await Conversation.updateOne({ userId, id, 'turns.id': { $ne: turnId } }, {
        $push: { turns: { $each: [turn], $slice: -MAX_TURNS } },
        $set: { updatedAt },
        $setOnInsert: { title: turn.question.slice(0, TITLE_LENGTH) },
      }, { upsert: true });
      if (upsertedCount) {
        const old = await Conversation.find({ userId }, { _id: 1 }).sort({ updatedAt: -1 }).skip(MAX_CONVERSATIONS).lean();
        if (old.length) await Conversation.deleteMany({ _id: { $in: old.map((row) => row._id) }, userId });
      }
    } catch (error) {
      // The same turn arrived twice at once and the other one was first.
      if (error?.code !== 11000) throw error;
      await replace();
    }
    return res.json({ success: true });
  });

  const remove = guarded(async (req, res, userId) => {
    const { deletedCount } = await Conversation.deleteOne({ userId, id: req.params.id });
    return deletedCount ? res.json({ success: true }) : notFound(res);
  });

  const removeAll = guarded(async (req, res, userId) => {
    await Conversation.deleteMany({ userId });
    return res.json({ success: true });
  });

  return { Conversation, list, open, saveTurn, remove, removeAll };
}

module.exports = { createChatHistory, MAX_CONVERSATIONS, MAX_TURNS };
