import { Router } from 'express';
import { notFound, badRequest } from '../middleware/errors.js';
import { str, int, oneOf } from '../utils/validate.js';

const today = () => new Date().toISOString().slice(0, 10);

export default function growthRoutes(db) {
  const r = Router();
  const own = (table, req, param = 'id') => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`).get(int(req.params[param], 'id'), req.user.id);
    if (!row) throw notFound(table === 'goals' ? 'Goal' : table === 'habits' ? 'Habit' : 'Reflection');
    return row;
  };

  // ---- Goals
  r.get('/goals', (req, res) => res.json({ goals: db.prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY status, updated_at DESC').all(req.user.id) }));
  r.post('/goals', (req, res) => {
    const title = str(req.body?.title, 'Goal', { min: 1, max: 120 });
    const description = str(req.body?.description, 'Description', { max: 1000, optional: true }) ?? '';
    res.status(201).json({ goal: db.prepare('INSERT INTO goals (user_id, title, description) VALUES (?, ?, ?) RETURNING *').get(req.user.id, title, description) });
  });
  r.patch('/goals/:id', (req, res) => {
    const g = own('goals', req);
    const title = str(req.body?.title, 'Goal', { min: 1, max: 120, optional: true }) ?? g.title;
    const description = str(req.body?.description, 'Description', { max: 1000, optional: true }) ?? g.description;
    let progress = g.progress;
    if (req.body?.progress !== undefined) {
      progress = Number(req.body.progress);
      if (!Number.isFinite(progress)) throw badRequest('Progress must be a number.');
      progress = Math.max(0, Math.min(100, Math.round(progress)));
    }
    let status = oneOf(req.body?.status, 'status', ['active', 'done', 'archived'], { optional: true }) ?? g.status;
    if (progress === 100 && req.body?.status === undefined) status = 'done';
    res.json({ goal: db.prepare(`UPDATE goals SET title = ?, description = ?, progress = ?, status = ?, updated_at = datetime('now') WHERE id = ? RETURNING *`).get(title, description, progress, status, g.id) });
  });
  r.delete('/goals/:id', (req, res) => { db.prepare('DELETE FROM goals WHERE id = ?').run(own('goals', req).id); res.json({ ok: true }); });

  // ---- Habits
  r.get('/habits', (req, res) => {
    const habits = db.prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY id').all(req.user.id).map((h) => {
      const days = db.prepare(`SELECT day FROM habit_checkins WHERE habit_id = ? AND day >= date('now', '-60 days') ORDER BY day DESC`).all(h.id).map((d) => d.day);
      return { ...h, days, streak: streak(days) };
    });
    res.json({ habits, today: today() });
  });
  r.post('/habits', (req, res) => {
    const title = str(req.body?.title, 'Habit', { min: 1, max: 80 });
    res.status(201).json({ habit: { ...db.prepare('INSERT INTO habits (user_id, title) VALUES (?, ?) RETURNING *').get(req.user.id, title), days: [], streak: 0 } });
  });
  r.post('/habits/:id/toggle', (req, res) => {
    const h = own('habits', req);
    const day = typeof req.body?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.day) ? req.body.day : today();
    const exists = db.prepare('SELECT 1 FROM habit_checkins WHERE habit_id = ? AND day = ?').get(h.id, day);
    if (exists) db.prepare('DELETE FROM habit_checkins WHERE habit_id = ? AND day = ?').run(h.id, day);
    else db.prepare('INSERT INTO habit_checkins (habit_id, day) VALUES (?, ?)').run(h.id, day);
    const days = db.prepare('SELECT day FROM habit_checkins WHERE habit_id = ? ORDER BY day DESC LIMIT 60').all(h.id).map((d) => d.day);
    res.json({ habit: { ...h, days, streak: streak(days) } });
  });
  r.delete('/habits/:id', (req, res) => { db.prepare('DELETE FROM habits WHERE id = ?').run(own('habits', req).id); res.json({ ok: true }); });

  // ---- Reflections (journal)
  r.get('/reflections', (req, res) => res.json({ reflections: db.prepare('SELECT * FROM reflections WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(req.user.id) }));
  r.post('/reflections', (req, res) => {
    const content = str(req.body?.content, 'Reflection', { min: 1, max: 5000 });
    const mood = str(req.body?.mood, 'Mood', { max: 30, optional: true }) ?? null;
    res.status(201).json({ reflection: db.prepare('INSERT INTO reflections (user_id, content, mood) VALUES (?, ?, ?) RETURNING *').get(req.user.id, content, mood) });
  });
  r.delete('/reflections/:id', (req, res) => { db.prepare('DELETE FROM reflections WHERE id = ?').run(own('reflections', req).id); res.json({ ok: true }); });

  return r;
}

/** Consecutive days ending today (or yesterday, so a streak isn't "lost" before today's check-in). */
export function streak(daysDesc, now = new Date()) {
  const set = new Set(daysDesc);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const key = () => d.toISOString().slice(0, 10);
  if (!set.has(key())) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (set.has(key())) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
