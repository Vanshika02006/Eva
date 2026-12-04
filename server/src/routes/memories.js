import { Router } from 'express';
import { CATEGORIES, embedOne } from '../services/memory.js';
import { notFound } from '../middleware/errors.js';
import { str, int, oneOf } from '../utils/validate.js';

const COLS = 'id, content, category, sensitive, status, source_chat_id, last_used_at, created_at, updated_at';

export default function memoryRoutes(db) {
  const r = Router();
  const getMem = (req) => {
    const m = db.prepare(`SELECT ${COLS} FROM memories WHERE id = ? AND user_id = ?`).get(int(req.params.id, 'memory id'), req.user.id);
    if (!m) throw notFound('Memory');
    return m;
  };

  r.get('/', (req, res) => {
    const memories = db.prepare(`SELECT ${COLS} FROM memories WHERE user_id = ? ORDER BY status DESC, updated_at DESC`).all(req.user.id);
    res.json({ memories, categories: CATEGORIES });
  });

  r.post('/', async (req, res) => {
    const content = str(req.body?.content, 'Memory', { min: 2, max: 300 });
    const category = oneOf(req.body?.category ?? 'fact', 'category', CATEGORIES);
    const emb = await embedOne(content);
    // Added by the user themselves = explicit consent, so it's active immediately.
    const m = db.prepare(`INSERT INTO memories (user_id, content, category, sensitive, status, embedding) VALUES (?, ?, ?, ?, 'active', ?) RETURNING ${COLS}`)
      .get(req.user.id, content, category, req.body?.sensitive ? 1 : 0, emb ? JSON.stringify(emb) : null);
    res.status(201).json({ memory: m });
  });

  r.patch('/:id', async (req, res) => {
    const m = getMem(req);
    const content = str(req.body?.content, 'Memory', { min: 2, max: 300, optional: true }) ?? m.content;
    const category = oneOf(req.body?.category, 'category', CATEGORIES, { optional: true }) ?? m.category;
    const emb = content !== m.content ? await embedOne(content) : undefined;
    const updated = emb !== undefined
      ? db.prepare(`UPDATE memories SET content = ?, category = ?, embedding = ?, updated_at = datetime('now') WHERE id = ? RETURNING ${COLS}`).get(content, category, emb ? JSON.stringify(emb) : null, m.id)
      : db.prepare(`UPDATE memories SET content = ?, category = ?, updated_at = datetime('now') WHERE id = ? RETURNING ${COLS}`).get(content, category, m.id);
    res.json({ memory: updated });
  });

  // Consent: approve a pending (sensitive) memory.
  r.post('/:id/approve', (req, res) => {
    const m = getMem(req);
    const updated = db.prepare(`UPDATE memories SET status = 'active', updated_at = datetime('now') WHERE id = ? RETURNING ${COLS}`).get(m.id);
    res.json({ memory: updated });
  });

  r.delete('/:id', (req, res) => {
    const m = getMem(req);
    db.prepare('DELETE FROM memories WHERE id = ?').run(m.id);
    res.json({ ok: true });
  });

  r.delete('/', (req, res) => {
    const { changes } = db.prepare('DELETE FROM memories WHERE user_id = ?').run(req.user.id);
    res.json({ ok: true, deleted: Number(changes) });
  });

  // Full data export: memories, conversations, emotion log, growth data.
  r.get('/export', (req, res) => {
    const uid = req.user.id;
    const data = {
      exportedAt: new Date().toISOString(),
      user: { name: req.user.name, email: req.user.email },
      memories: db.prepare(`SELECT content, category, sensitive, status, created_at, updated_at FROM memories WHERE user_id = ?`).all(uid),
      conversations: db.prepare('SELECT id, title, mode, created_at FROM chats WHERE user_id = ? ORDER BY id').all(uid).map((c) => ({
        ...c,
        messages: db.prepare('SELECT role, content, emotion_json, mode, created_at FROM messages WHERE chat_id = ? ORDER BY id').all(c.id)
          .map(({ emotion_json, ...m }) => ({ ...m, emotion: emotion_json ? JSON.parse(emotion_json) : undefined })),
      })),
      emotionLog: db.prepare('SELECT primary_emotion, intensity, confidence, topics, confirmed, created_at FROM emotion_log WHERE user_id = ?').all(uid),
      goals: db.prepare('SELECT title, description, progress, status, created_at FROM goals WHERE user_id = ?').all(uid),
      reflections: db.prepare('SELECT content, mood, created_at FROM reflections WHERE user_id = ?').all(uid),
    };
    res.setHeader('content-disposition', `attachment; filename="eva-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json(data);
  });

  return r;
}
