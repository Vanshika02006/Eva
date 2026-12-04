import { Router } from 'express';
import { emotionStats } from '../services/patterns.js';
import { completeJSON } from '../services/llm.js';
import { badRequest } from '../middleware/errors.js';

export default function insightRoutes(db) {
  const r = Router();

  r.get('/', (req, res) => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    res.json({ days, ...emotionStats(db, req.user.id, days) });
  });

  // An LLM-written reflection on patterns. Non-diagnostic, framed as observations + questions.
  r.post('/reflect', async (req, res) => {
    const stats = emotionStats(db, req.user.id, 30);
    if (stats.total < 5) throw badRequest('Have a few more conversations first. Reflections need at least 5 messages from the last 30 days.');
    const goals = db.prepare(`SELECT title, progress FROM goals WHERE user_id = ? AND status = 'active'`).all(req.user.id);
    const reflections = db.prepare('SELECT content, mood, created_at FROM reflections WHERE user_id = ? ORDER BY id DESC LIMIT 5').all(req.user.id);
    const out = await completeJSON({
      system: `You write a short, warm, honest reflection for a user about patterns in their own conversations with a support companion.
Rules: describe, don't diagnose. No clinical terms or labels. Frame patterns as observations with uncertainty, then offer 1-2 open reflection questions and 1 small, practical suggestion. If difficult emotions dominate, gently mention that talking to people they trust or a professional can help. Address the user as "you". Under 170 words.
Return JSON: {"summary": string (markdown allowed), "questions": string[], "suggestion": string}`,
      user: JSON.stringify({ name: req.user.name, emotionCounts: stats.distribution, recurringTopics: stats.recurringTopics.map((t) => ({ topic: t.topic, count: t.count, dominant: t.dominant })), observations: stats.observations, recentTimeline: stats.timeline.slice(-14), goals, recentJournal: reflections.map((r) => ({ mood: r.mood, excerpt: r.content.slice(0, 200) })) }),
      temperature: 0.6,
    });
    res.json({
      summary: String(out.summary || ''),
      questions: Array.isArray(out.questions) ? out.questions.map(String).slice(0, 3) : [],
      suggestion: String(out.suggestion || ''),
    });
  });

  // Data for the personalised greeting.
  r.get('/greeting', (req, res) => {
    const lastEmotion = db.prepare('SELECT primary_emotion, created_at FROM emotion_log WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(req.user.id);
    const goal = db.prepare(`SELECT title, progress FROM goals WHERE user_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1`).get(req.user.id);
    const chats = db.prepare('SELECT COUNT(*) AS n FROM chats WHERE user_id = ?').get(req.user.id).n;
    res.json({ name: req.user.name, lastEmotion: lastEmotion || null, goal: goal || null, returning: chats > 0 });
  });

  return r;
}
