// Emotion engine: fuses the local heuristic with the (optional) LLM classifier.
// The result is passed to the conversational model as a *hypothesis*, with confidence.
import { analyzeHeuristic } from './heuristic.js';
import { classifyWithLLM } from './classifier.js';
import { keywords } from '../../utils/vector.js';

export { EMOTIONS } from './lexicon.js';

const INTENT_MAP = { advice: 'advice', listen: 'listen', learn: 'learn', honesty: 'honesty', motivation: 'motivation', unclear: 'chat' };

export function fuse(heur, llm) {
  if (!llm) {
    return {
      primary: heur.primary,
      secondary: heur.secondary,
      intensity: heur.intensity,
      confidence: heur.confidence,
      intent: INTENT_MAP[heur.intent] || 'chat',
      sarcasm: heur.sarcasm,
      underlyingConcern: null,
      topics: keywords(heur._text || '').slice(0, 3),
      signals: heur.signals,
      styleShift: heur.styleShift,
      source: 'heuristic',
    };
  }
  const agree = llm.primary === heur.primary || llm.primary === heur.secondary;
  // LLM reads context better; heuristic is a sanity check. Agreement raises confidence, disagreement lowers it.
  let confidence = llm.confidence * 0.75 + heur.confidence * 0.25;
  if (agree && llm.primary !== 'neutral') confidence = Math.min(0.9, confidence + 0.1);
  if (!agree && heur.primary !== 'neutral' && llm.primary !== 'neutral') confidence *= 0.8;

  // Explicit "just listen" always wins; otherwise a specific heuristic intent beats a vague LLM one.
  const heurIntent = INTENT_MAP[heur.intent];
  const intent = heur.intent === 'listen' ? 'listen' : (llm.intent === 'chat' && heurIntent !== 'chat' ? heurIntent : llm.intent);
  return {
    primary: llm.primary,
    secondary: llm.secondary || (!agree && heur.primary !== 'neutral' ? heur.primary : null),
    intensity: Math.round((llm.intensity * 0.7 + heur.intensity * 0.3) * 100) / 100,
    confidence: Math.round(confidence * 100) / 100,
    intent,
    sarcasm: llm.sarcasm || heur.sarcasm,
    underlyingConcern: llm.underlyingConcern,
    topics: llm.topics.length ? llm.topics : keywords(heur._text || '').slice(0, 3),
    signals: [...heur.signals, ...(llm.rationale ? [llm.rationale] : [])].slice(0, 8),
    styleShift: heur.styleShift,
    source: 'heuristic+llm',
  };
}

export async function analyzeEmotion({ text, userHistory = [], recentTurns = [], voice = null, useLLM = true, signal }) {
  const heur = { ...analyzeHeuristic(text, userHistory, voice), _text: text };
  const llm = useLLM ? await classifyWithLLM(text, recentTurns, signal) : null;
  return fuse(heur, llm);
}
