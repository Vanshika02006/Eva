// The full turn: safety → emotion → memory retrieval → mode → prompt → stream → persist → memory extraction.
import { analyzeEmotion } from './emotion/index.js';
import { screenMessage } from './safety.js';
import { selectMode, MODES } from './modes.js';
import { retrieveMemories, extractAndStore } from './memory.js';
import { patternHint } from './patterns.js';
import { buildSystemPrompt, buildMessages } from './prompt.js';
import { streamChat, completeJSON, llmConfigured } from './llm.js';

const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

/** Public view of an emotion reading (what the UI may show). */
export const publicEmotion = (e) => e && ({
  primary: e.primary, secondary: e.secondary, intensity: e.intensity, confidence: e.confidence,
  intent: e.intent, sarcasm: e.sarcasm, signals: e.signals, source: e.source, userCorrection: e.userCorrection || null,
});

export function getSettings(db, userId) {
  db.prepare('INSERT OR IGNORE INTO settings (user_id) VALUES (?)').run(userId);
  return db.prepare('SELECT * FROM settings WHERE user_id = ?').get(userId);
}

/**
 * Run one assistant turn for an already-saved user message.
 * `send(event, data)` pushes SSE events. Returns the saved assistant message.
 */
export async function runTurn(db, { user, chat, userMessage, voice, localHour, attachmentName, send, signal, reuseEmotion = false }) {
  const settings = getSettings(db, user.id);
  const history = db.prepare('SELECT id, role, content FROM messages WHERE chat_id = ? AND id <= ? ORDER BY id').all(chat.id, userMessage.id);
  const userHistory = db.prepare(`
    SELECT m.content FROM messages m JOIN chats c ON c.id = m.chat_id
    WHERE c.user_id = ? AND m.role = 'user' AND m.id < ? ORDER BY m.id DESC LIMIT 8`).all(user.id, userMessage.id).map((r) => r.content).reverse();

  const safety = screenMessage(userMessage.content);

  // Emotion + memory retrieval run in parallel.
  const emotionPromise = reuseEmotion && userMessage.emotion_json
    ? Promise.resolve(parse(userMessage.emotion_json))
    : analyzeEmotion({ text: userMessage.content, userHistory, recentTurns: history.slice(0, -1), voice, signal });
  const memoryPromise = settings.memory_enabled
    ? retrieveMemories(db, user.id, userMessage.content).catch((err) => { console.warn('[memory] retrieval failed:', err.message); return []; })
    : Promise.resolve([]);
  const [emotion, memories] = await Promise.all([emotionPromise, memoryPromise]);

  if (!reuseEmotion) {
    db.prepare('UPDATE messages SET emotion_json = ? WHERE id = ?').run(JSON.stringify(emotion), userMessage.id);
    db.prepare('INSERT INTO emotion_log (user_id, message_id, primary_emotion, intensity, confidence, topics) VALUES (?, ?, ?, ?, ?, ?)')
      .run(user.id, userMessage.id, emotion.primary, emotion.intensity, emotion.confidence, JSON.stringify(emotion.topics || []));
  }

  // If the user recently corrected a reading, carry that forward.
  const lastCorrection = db.prepare(`SELECT emotion_json FROM messages WHERE chat_id = ? AND role = 'user' AND emotion_json LIKE '%userCorrection%' ORDER BY id DESC LIMIT 1`).get(chat.id);
  if (lastCorrection) {
    const corr = parse(lastCorrection.emotion_json)?.userCorrection;
    if (corr && !emotion.userCorrection) emotion.userCorrection = corr;
  }

  const mode = selectMode({ requested: chat.mode, emotion, safety });
  const pattern = settings.memory_enabled ? patternHint(db, user.id, emotion.topics || []) : null;

  send('meta', {
    userMessageId: userMessage.id,
    emotion: settings.emotion_indicators ? publicEmotion(emotion) : null,
    mode: { id: mode.mode, label: MODES[mode.mode].label, reason: mode.reason, auto: mode.auto },
    safety: safety.flagged ? safety : null,
    memoriesUsed: memories.length,
  });

  const system = buildSystemPrompt({ user, mode, emotion, memories, safety, pattern, localHour, voice, attachmentName });
  let text = '';
  let aborted = false;
  try {
    text = await streamChat({ messages: buildMessages({ system, history }), signal, onToken: (t) => send('token', { t }) });
  } catch (err) {
    if (err.name === 'AbortError' || signal?.aborted) aborted = true;
    else throw err;
  }
  if (aborted && !text) return null;

  const content = text.trim() || '…';
  const saved = db.prepare(`INSERT INTO messages (chat_id, role, content, mode, safety_json) VALUES (?, 'assistant', ?, ?, ?) RETURNING *`)
    .get(chat.id, content, mode.mode, safety.flagged ? JSON.stringify(safety) : null);
  db.prepare(`UPDATE chats SET updated_at = datetime('now') WHERE id = ?`).run(chat.id);
  if (aborted) return saved;

  send('done', { assistantMessage: serializeMessage(saved) });

  // Post-turn work (the client keeps the stream open briefly for these).
  if (history.filter((m) => m.role === 'user').length === 1 && chat.title === 'New conversation') {
    const title = await generateTitle(userMessage.content, content);
    db.prepare('UPDATE chats SET title = ? WHERE id = ?').run(title, chat.id);
    send('title', { title });
  }
  if (settings.memory_enabled && !safety.flagged) {
    const result = await extractAndStore(db, { userId: user.id, chatId: chat.id, userText: userMessage.content, assistantText: content });
    if (result.added.length || result.pending.length) send('memory', result);
  }
  return saved;
}

async function generateTitle(userText, assistantText) {
  const fallback = userText.replace(/\s+/g, ' ').trim().split(' ').slice(0, 6).join(' ').slice(0, 60) || 'Conversation';
  if (!llmConfigured()) return fallback;
  try {
    const out = await completeJSON({
      system: 'Write a short, neutral title (max 6 words, no quotes, no emoji) for a conversation. Return JSON: {"title": string}',
      user: `User: ${userText.slice(0, 600)}\nAssistant: ${assistantText.slice(0, 300)}`,
    });
    return String(out.title || '').trim().slice(0, 60) || fallback;
  } catch {
    return fallback;
  }
}

export function serializeMessage(m) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    emotion: m.role === 'user' ? publicEmotion(parse(m.emotion_json)) : null,
    mode: m.mode,
    safety: parse(m.safety_json),
    feedback: m.feedback,
    createdAt: m.created_at,
  };
}
