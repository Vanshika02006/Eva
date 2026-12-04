// LLM-based classifier, run as a separate call from the conversational model.
// Its output is treated as one more signal, never as fact.
import { completeJSON, llmConfigured } from '../llm.js';
import { EMOTIONS } from './lexicon.js';

const SYSTEM = `You are an emotion-signal classifier inside a support chat app. You do NOT reply to the user.
Read the latest user message in the context of recent turns and estimate what the user may be feeling.
Be calibrated: text is ambiguous. Prefer "neutral" and low confidence when evidence is weak. Detect sarcasm and indirect expression.

Return ONLY a JSON object:
{
  "primary": one of ${JSON.stringify(EMOTIONS)},
  "secondary": one of the same list or null,
  "intensity": number 0-1,
  "confidence": number 0-1 (how sure you are; rarely above 0.8),
  "intent": "support" | "advice" | "listen" | "learn" | "honesty" | "motivation" | "chat",
  "sarcasm": boolean,
  "underlying_concern": short phrase describing what may really be bothering them, or null,
  "topics": array of 1-3 short lowercase topic labels (e.g. "work", "relationship", "exams"),
  "rationale": one short sentence citing cues in the text
}`;

export async function classifyWithLLM(text, recentTurns = [], signal) {
  if (!llmConfigured()) return null;
  const context = recentTurns.slice(-6).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 500)}`).join('\n');
  const user = `${context ? `Recent conversation:\n${context}\n\n` : ''}Latest user message:\n"""${text.slice(0, 4000)}"""`;
  try {
    const out = await completeJSON({ system: SYSTEM, user, signal });
    return sanitize(out);
  } catch (err) {
    console.warn('[emotion] LLM classifier unavailable, using heuristic only:', err.message);
    return null;
  }
}

const clamp01 = (n, d = 0) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(1, Number(n))) : d);

export function sanitize(out) {
  if (!out || typeof out !== 'object') return null;
  const pick = (e) => (EMOTIONS.includes(String(e).toLowerCase()) ? String(e).toLowerCase() : null);
  return {
    primary: pick(out.primary) || 'neutral',
    secondary: pick(out.secondary),
    intensity: clamp01(out.intensity, 0.3),
    confidence: clamp01(out.confidence, 0.4),
    intent: ['support', 'advice', 'listen', 'learn', 'honesty', 'motivation', 'chat'].includes(out.intent) ? out.intent : 'chat',
    sarcasm: Boolean(out.sarcasm),
    underlyingConcern: typeof out.underlying_concern === 'string' ? out.underlying_concern.slice(0, 200) : null,
    topics: Array.isArray(out.topics) ? out.topics.filter((t) => typeof t === 'string').map((t) => t.toLowerCase().slice(0, 40)).slice(0, 3) : [],
    rationale: typeof out.rationale === 'string' ? out.rationale.slice(0, 300) : '',
  };
}
