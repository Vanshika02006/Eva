// Long-term memory: consent-aware extraction, semantic retrieval, and CRUD helpers.
import { completeJSON, embed, llmConfigured } from './llm.js';
import { cosine, keywordSimilarity } from '../utils/vector.js';

export const CATEGORIES = ['preference', 'goal', 'project', 'person', 'event', 'interest', 'fact', 'emotional'];

const parseEmb = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

export async function embedOne(text) {
  const out = await embed([text]);
  return out?.[0] || null;
}

/** Retrieve memories relevant to `query`. Returns [{id, content, category, score}]. */
export async function retrieveMemories(db, userId, query, { limit = 6, minScore } = {}) {
  const rows = db.prepare(`SELECT id, content, category, embedding FROM memories WHERE user_id = ? AND status = 'active'`).all(userId);
  if (!rows.length) return [];
  const qEmb = rows.some((r) => r.embedding) ? await embedOne(query) : null;
  const scored = rows.map((r) => {
    const e = parseEmb(r.embedding);
    const semantic = qEmb && e ? cosine(qEmb, e) : null;
    const lexical = keywordSimilarity(query, r.content);
    const score = semantic != null ? semantic * 0.85 + lexical * 0.15 : lexical;
    return { id: r.id, content: r.content, category: r.category, score, semantic: semantic != null };
  });
  const threshold = minScore ?? (qEmb ? 0.3 : 0.08);
  const relevant = scored.filter((m) => m.score >= threshold).sort((a, b) => b.score - a.score).slice(0, limit);
  // Preferences always ride along (they shape *how* to talk), capped.
  const prefs = scored.filter((m) => m.category === 'preference' && !relevant.some((r) => r.id === m.id)).slice(0, 3);
  const result = [...relevant, ...prefs];
  if (result.length) {
    const stmt = db.prepare(`UPDATE memories SET last_used_at = datetime('now') WHERE id = ?`);
    for (const m of result) stmt.run(m.id);
  }
  return result;
}

const EXTRACT_SYSTEM = `You maintain long-term memory for a supportive AI companion. From the latest exchange, extract facts about the USER worth remembering in future conversations: name/preferred name, preferences (incl. how they like to be talked to), goals, ongoing projects, important people (by role/name), significant upcoming or past events, interests, and recurring emotional context (e.g. "Gets anxious before presentations").

Rules:
- Only durable, useful facts stated or clearly implied by the user. No trivia, no assistant opinions, no one-off moods.
- Write each as a short third-person sentence ("Is training for a 10k in March").
- Mark "sensitive": true for health (physical or mental), diagnoses, medication, sexuality, religion, politics, finances/debt, legal issues, trauma, abuse, or emotional patterns. These need the user's consent.
- If a new fact updates an existing memory, return it with "replaces_id" set to that memory's id.
- Return at most 4. Return an empty list if nothing qualifies (that is the common case).

Return ONLY JSON: {"memories":[{"content": string, "category": one of ${JSON.stringify(CATEGORIES)}, "sensitive": boolean, "replaces_id": number|null}]}`;

/**
 * Extract and store memories from one exchange. Non-sensitive → active; sensitive → pending (needs consent).
 * Returns { added: [...], pending: [...] }.
 */
export async function extractAndStore(db, { userId, chatId, userText, assistantText }) {
  if (!llmConfigured()) return { added: [], pending: [] };
  const existing = db.prepare(`SELECT id, content, category FROM memories WHERE user_id = ? ORDER BY updated_at DESC LIMIT 60`).all(userId);
  const user = `Existing memories:\n${existing.map((m) => `#${m.id} [${m.category}] ${m.content}`).join('\n') || '(none)'}\n\nLatest exchange:\nUser: ${userText.slice(0, 3000)}\nAssistant: ${assistantText.slice(0, 1500)}`;
  let out;
  try {
    out = await completeJSON({ system: EXTRACT_SYSTEM, user });
  } catch (err) {
    console.warn('[memory] extraction failed:', err.message);
    return { added: [], pending: [] };
  }
  const candidates = (Array.isArray(out?.memories) ? out.memories : [])
    .filter((m) => typeof m?.content === 'string' && m.content.trim().length > 3)
    .slice(0, 4)
    .map((m) => ({
      content: m.content.trim().slice(0, 300),
      category: CATEGORIES.includes(m.category) ? m.category : 'fact',
      sensitive: Boolean(m.sensitive) || m.category === 'emotional',
      replacesId: Number.isInteger(m.replaces_id) && existing.some((e) => e.id === m.replaces_id) ? m.replaces_id : null,
    }));
  if (!candidates.length) return { added: [], pending: [] };

  const embeddings = await embed(candidates.map((c) => c.content));
  const added = [];
  const pending = [];
  candidates.forEach((c, i) => {
    // Skip near-duplicates of something we already hold.
    if (!c.replacesId && existing.some((e) => keywordSimilarity(e.content, c.content) > 0.75)) return;
    const emb = embeddings?.[i] ? JSON.stringify(embeddings[i]) : null;
    const status = c.sensitive ? 'pending' : 'active';
    let id;
    if (c.replacesId && !c.sensitive) {
      db.prepare(`UPDATE memories SET content = ?, category = ?, embedding = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`)
        .run(c.content, c.category, emb, c.replacesId, userId);
      id = c.replacesId;
    } else {
      id = Number(db.prepare(`INSERT INTO memories (user_id, content, category, sensitive, status, embedding, source_chat_id) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(userId, c.content, c.category, c.sensitive ? 1 : 0, status, emb, chatId).lastInsertRowid);
    }
    (status === 'pending' ? pending : added).push({ id, content: c.content, category: c.category });
  });
  return { added, pending };
}
