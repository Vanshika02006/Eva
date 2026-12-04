// Emotional pattern recognition over the emotion log. Descriptive, never diagnostic.
const NEGATIVE = new Set(['sadness', 'anger', 'anxiety', 'fear', 'loneliness', 'frustration', 'disappointment', 'exhaustion']);

export function emotionStats(db, userId, days = 30) {
  const rows = db.prepare(`
    SELECT primary_emotion AS emotion, intensity, confidence, topics, confirmed, created_at
    FROM emotion_log WHERE user_id = ? AND created_at >= datetime('now', ?) AND (confirmed IS NULL OR confirmed = 1)
    ORDER BY created_at`).all(userId, `-${Number(days)} days`);

  const distribution = {};
  const byDay = {};
  const byHour = Array.from({ length: 24 }, () => ({ total: 0, negative: 0 }));
  const topicEmotions = {};

  for (const r of rows) {
    distribution[r.emotion] = (distribution[r.emotion] || 0) + 1;
    const day = r.created_at.slice(0, 10);
    byDay[day] ||= { day, count: 0, negative: 0, positive: 0, intensitySum: 0 };
    byDay[day].count++;
    byDay[day].intensitySum += r.intensity;
    if (NEGATIVE.has(r.emotion)) byDay[day].negative++;
    else if (r.emotion !== 'neutral') byDay[day].positive++;
    const hour = Number(r.created_at.slice(11, 13));
    byHour[hour].total++;
    if (NEGATIVE.has(r.emotion)) byHour[hour].negative++;
    let topics = [];
    try { topics = JSON.parse(r.topics || '[]'); } catch { /* ignore */ }
    for (const t of topics) {
      topicEmotions[t] ||= { topic: t, count: 0, emotions: {} };
      topicEmotions[t].count++;
      topicEmotions[t].emotions[r.emotion] = (topicEmotions[t].emotions[r.emotion] || 0) + 1;
    }
  }

  const recurringTopics = Object.values(topicEmotions)
    .filter((t) => t.count >= 2)
    .map((t) => ({ ...t, dominant: Object.entries(t.emotions).sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    total: rows.length,
    distribution,
    timeline: Object.values(byDay).map((d) => ({ day: d.day, count: d.count, negative: d.negative, positive: d.positive, avgIntensity: Math.round((d.intensitySum / d.count) * 100) / 100 })),
    byHour,
    recurringTopics,
    observations: observations(rows, recurringTopics, byHour),
  };
}

function observations(rows, recurringTopics, byHour) {
  const out = [];
  if (rows.length < 5) return out;
  for (const t of recurringTopics.slice(0, 3)) {
    if (NEGATIVE.has(t.dominant) && t.emotions[t.dominant] >= 2) {
      out.push(`When you talk about ${t.topic}, ${t.dominant} has come up ${t.emotions[t.dominant]} times.`);
    }
  }
  const late = byHour.slice(0, 5).reduce((s, h) => s + h.negative, 0) + byHour[23].negative;
  const lateTotal = byHour.slice(0, 5).reduce((s, h) => s + h.total, 0) + byHour[23].total;
  if (lateTotal >= 4 && late / lateTotal > 0.6) out.push('Late-night conversations (11pm–5am UTC) tend to carry heavier emotions.');
  const recent = rows.slice(-10);
  const prev = rows.slice(-20, -10);
  if (prev.length >= 6) {
    const neg = (arr) => arr.filter((r) => NEGATIVE.has(r.emotion)).length / arr.length;
    const delta = neg(recent) - neg(prev);
    if (delta <= -0.3) out.push('Your recent conversations have felt lighter than the ones before.');
    if (delta >= 0.3) out.push('Recent conversations have carried more difficult feelings than earlier ones.');
  }
  return out;
}

/** One-line hint for the system prompt about recurring patterns (last 14 days). */
export function patternHint(db, userId, currentTopics = []) {
  const stats = emotionStats(db, userId, 14);
  if (stats.total < 6) return null;
  const relevant = stats.recurringTopics.find((t) => currentTopics.includes(t.topic) && NEGATIVE.has(t.dominant));
  if (relevant) return `Over the last two weeks, "${relevant.topic}" has come up ${relevant.count} times, often with ${relevant.dominant}.`;
  const [top, n] = Object.entries(stats.distribution).sort((a, b) => b[1] - a[1])[0] || [];
  if (top && NEGATIVE.has(top) && n / stats.total > 0.4) return `${top} has been the most frequent signal in recent conversations (${n} of ${stats.total} messages).`;
  return null;
}
