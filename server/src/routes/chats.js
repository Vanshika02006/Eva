import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { runTurn, serializeMessage, publicEmotion } from '../services/chatPipeline.js';
import { MODE_IDS } from '../services/modes.js';
import { EMOTIONS } from '../services/emotion/index.js';
import { notFound, badRequest } from '../middleware/errors.js';
import { str, int, oneOf } from '../utils/validate.js';
import { config } from '../config.js';

const MAX_MESSAGE = 8000;
const MAX_ATTACHMENT = 20000;

export default function chatRoutes(db) {
  const r = Router();
  const turnLimiter = rateLimit({ windowMs: 60 * 1000, limit: config.env === 'test' ? 1000 : 20, keyGenerator: (req) => `u${req.user.id}`, message: { error: 'You\'re sending messages very quickly. Take a breath and try again in a moment.', code: 'rate_limited' } });

  const getChat = (req) => {
    const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(int(req.params.id, 'chat id'), req.user.id);
    if (!chat) throw notFound('Conversation');
    return chat;
  };

  r.get('/', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const chats = q
      ? db.prepare(`SELECT DISTINCT c.id, c.title, c.mode, c.created_at, c.updated_at FROM chats c LEFT JOIN messages m ON m.chat_id = c.id
                    WHERE c.user_id = ? AND (c.title LIKE ? OR m.content LIKE ?) ORDER BY c.updated_at DESC LIMIT 100`).all(req.user.id, `%${q}%`, `%${q}%`)
      : db.prepare('SELECT id, title, mode, created_at, updated_at FROM chats WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200').all(req.user.id);
    res.json({ chats });
  });

  r.post('/', (req, res) => {
    const mode = oneOf(req.body?.mode ?? 'auto', 'mode', ['auto', ...MODE_IDS]);
    const chat = db.prepare('INSERT INTO chats (user_id, mode) VALUES (?, ?) RETURNING id, title, mode, created_at, updated_at').get(req.user.id, mode);
    res.status(201).json({ chat });
  });

  r.get('/:id', (req, res) => {
    const chat = getChat(req);
    const messages = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY id').all(chat.id).map(serializeMessage);
    res.json({ chat: { id: chat.id, title: chat.title, mode: chat.mode, created_at: chat.created_at, updated_at: chat.updated_at }, messages });
  });

  r.patch('/:id', (req, res) => {
    const chat = getChat(req);
    const title = str(req.body?.title, 'Title', { min: 1, max: 80, optional: true }) ?? chat.title;
    const mode = oneOf(req.body?.mode, 'mode', ['auto', ...MODE_IDS], { optional: true }) ?? chat.mode;
    const updated = db.prepare('UPDATE chats SET title = ?, mode = ? WHERE id = ? RETURNING id, title, mode, created_at, updated_at').get(title, mode, chat.id);
    res.json({ chat: updated });
  });

  r.delete('/:id', (req, res) => {
    const chat = getChat(req);
    db.prepare('DELETE FROM chats WHERE id = ?').run(chat.id);
    res.json({ ok: true });
  });

  function openStream(req, res) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.flushHeaders();
    const controller = new AbortController();
    res.on('close', () => { if (!res.writableFinished) controller.abort(); });
    const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
    const finish = () => { send('end', {}); res.end(); };
    const fail = (err) => {
      if (err.name !== 'AbortError') console.error('[chat] turn failed:', err.message);
      send('error', { error: err.status && err.status < 500 || err.code?.startsWith('llm') ? err.message : 'Something went wrong generating a reply. Please try again.', code: err.code || 'internal' });
      res.end();
    };
    return { send, finish, fail, signal: controller.signal };
  }

  // Send a message and stream the reply (Server-Sent Events).
  r.post('/:id/messages', turnLimiter, async (req, res) => {
    const chat = getChat(req);
    let content = str(req.body?.content, 'Message', { min: 1, max: MAX_MESSAGE });
    let attachmentName;
    if (req.body?.attachment) {
      attachmentName = str(req.body.attachment.name, 'Attachment name', { max: 120 });
      const text = str(req.body.attachment.text, 'Attachment', { max: 200000 }).slice(0, MAX_ATTACHMENT);
      content = `${content}\n\n---\n📎 ${attachmentName}\n\`\`\`\n${text}\n\`\`\``;
    }
    const voice = parseVoice(req.body?.voice, db, req.user.id);
    const localHour = Number.isInteger(req.body?.localHour) && req.body.localHour >= 0 && req.body.localHour < 24 ? req.body.localHour : null;

    const userMessage = db.prepare(`INSERT INTO messages (chat_id, role, content) VALUES (?, 'user', ?) RETURNING *`).get(chat.id, content);
    db.prepare(`UPDATE chats SET updated_at = datetime('now') WHERE id = ?`).run(chat.id);

    const stream = openStream(req, res);
    try {
      await runTurn(db, { user: req.user, chat, userMessage, voice, localHour, attachmentName, send: stream.send, signal: stream.signal });
      stream.finish();
    } catch (err) {
      stream.fail(err);
    }
  });

  // Regenerate the last assistant reply.
  r.post('/:id/regenerate', turnLimiter, async (req, res) => {
    const chat = getChat(req);
    const last = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1').get(chat.id);
    if (!last) throw badRequest('Nothing to regenerate yet.');
    if (last.role === 'assistant') db.prepare('DELETE FROM messages WHERE id = ?').run(last.id);
    const userMessage = db.prepare(`SELECT * FROM messages WHERE chat_id = ? AND role = 'user' ORDER BY id DESC LIMIT 1`).get(chat.id);
    if (!userMessage) throw badRequest('Nothing to regenerate yet.');
    const localHour = Number.isInteger(req.body?.localHour) ? req.body.localHour : null;
    const stream = openStream(req, res);
    try {
      await runTurn(db, { user: req.user, chat, userMessage, localHour, send: stream.send, signal: stream.signal, reuseEmotion: true });
      stream.finish();
    } catch (err) {
      stream.fail(err);
    }
  });

  return r;
}

function parseVoice(v, db, userId) {
  if (!v || typeof v !== 'object') return null;
  const allowed = db.prepare('SELECT voice_analysis FROM settings WHERE user_id = ?').get(userId)?.voice_analysis;
  if (!allowed) return { spoken: true };
  const num = (x, max) => (Number.isFinite(Number(x)) ? Math.max(0, Math.min(max, Math.round(Number(x)))) : undefined);
  return { spoken: true, wordsPerMinute: num(v.wordsPerMinute, 400), longPauses: num(v.longPauses, 100), durationSec: num(v.durationSec, 3600) };
}

/** Message-level actions: feedback and emotion confirmation/correction. */
export function messageRoutes(db) {
  const r = Router();
  const getMessage = (req) => {
    const m = db.prepare('SELECT m.* FROM messages m JOIN chats c ON c.id = m.chat_id WHERE m.id = ? AND c.user_id = ?').get(int(req.params.id, 'message id'), req.user.id);
    if (!m) throw notFound('Message');
    return m;
  };

  r.post('/:id/feedback', (req, res) => {
    const m = getMessage(req);
    if (m.role !== 'assistant') throw badRequest('Feedback applies to assistant messages.');
    const value = oneOf(req.body?.value, 'value', [1, -1, 0]);
    db.prepare('UPDATE messages SET feedback = ? WHERE id = ?').run(value || null, m.id);
    res.json({ ok: true, feedback: value || null });
  });

  // "Did I read that right?": the user confirms or corrects the emotion reading.
  r.post('/:id/emotion', (req, res) => {
    const m = getMessage(req);
    if (m.role !== 'user' || !m.emotion_json) throw badRequest('No emotion reading on this message.');
    const correct = req.body?.correct === true;
    const emotion = JSON.parse(m.emotion_json);
    if (correct) {
      emotion.confidence = Math.max(emotion.confidence, 0.9);
      delete emotion.userCorrection;
      db.prepare('UPDATE emotion_log SET confirmed = 1 WHERE message_id = ?').run(m.id);
    } else {
      const actual = oneOf(req.body?.emotion, 'emotion', EMOTIONS);
      emotion.userCorrection = actual;
      emotion.primary = actual;
      emotion.confidence = 0.95;
      db.prepare('UPDATE emotion_log SET primary_emotion = ?, confirmed = 1 WHERE message_id = ?').run(actual, m.id);
    }
    db.prepare('UPDATE messages SET emotion_json = ? WHERE id = ?').run(JSON.stringify(emotion), m.id);
    res.json({ emotion: publicEmotion(emotion) });
  });

  return r;
}
