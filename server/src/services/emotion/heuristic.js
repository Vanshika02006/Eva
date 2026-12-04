// Fast, local, explainable emotion analysis. Runs on every message, even without an LLM.
import { EMOTIONS, LEXICON, NEGATIONS, SARCASM_CUES, INTENT_CUES } from './lexicon.js';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CUE_PATTERNS = Object.fromEntries(
  Object.entries(LEXICON).map(([emotion, cues]) => [
    emotion,
    Object.entries(cues).map(([phrase, weight]) => ({ phrase, weight, re: new RegExp(`\\b${escape(phrase)}\\b`, 'gi') })),
  ]),
);

function isNegated(text, index) {
  const before = text.slice(Math.max(0, index - 18), index).toLowerCase();
  return NEGATIONS.some((n) => new RegExp(`\\b${escape(n)}\\s+(\\w+\\s+)?$`).test(before));
}

/** Style features of a single message. */
export function styleFeatures(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const letters = text.replace(/[^a-zA-Z]/g, '');
  const upper = text.replace(/[^A-Z]/g, '');
  return {
    wordCount: words.length,
    exclamations: (text.match(/!/g) || []).length,
    questions: (text.match(/\?/g) || []).length,
    ellipses: (text.match(/\.\.\.|…/g) || []).length,
    capsRatio: letters.length > 8 ? upper.length / letters.length : 0,
    elongated: /(\w)\1{3,}/.test(text),
    firstPersonRatio: words.length ? words.filter((w) => /^(i|me|my|myself|i'm|im|i've)$/i.test(w)).length / words.length : 0,
    endsAbruptly: words.length <= 3 && !/[.!?]$/.test(text.trim()),
  };
}

/**
 * Analyse text. `history` is the user's recent messages (oldest first) for style-shift detection.
 * Returns { scores, primary, secondary, intensity, confidence, signals, intent, sarcasm }.
 */
export function analyzeHeuristic(text, history = [], voice = null) {
  const scores = Object.fromEntries(EMOTIONS.map((e) => [e, 0]));
  const signals = [];

  for (const [emotion, cues] of Object.entries(CUE_PATTERNS)) {
    for (const { phrase, weight, re } of cues) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) {
        if (isNegated(text, m.index)) {
          // "not happy" leans toward sadness/disappointment rather than simply cancelling out.
          if (emotion === 'happiness' || emotion === 'excitement') scores.disappointment += weight * 0.5;
          signals.push(`negated "${phrase}"`);
        } else {
          scores[emotion] += weight;
          signals.push(`"${phrase}"`);
        }
      }
    }
  }

  const style = styleFeatures(text);
  let arousal = 0;
  if (style.exclamations >= 2) { arousal += 0.3; signals.push('multiple exclamation marks'); }
  if (style.capsRatio > 0.5) { arousal += 0.4; signals.push('mostly capitals'); }
  if (style.elongated) { arousal += 0.2; signals.push('stretched words'); }
  if (style.ellipses) { scores.sadness += 0.2 * style.ellipses; scores.exhaustion += 0.1 * style.ellipses; signals.push('trailing ellipses'); }
  if (style.questions >= 3) { scores.confusion += 0.5; scores.anxiety += 0.3; signals.push('many questions'); }

  // Exclamations amplify whichever valence already dominates.
  if (arousal) {
    const pos = scores.happiness + scores.excitement;
    const neg = scores.anger + scores.frustration;
    if (pos > neg) scores.excitement += arousal * 2;
    else if (neg > 0) { scores.anger += arousal; scores.frustration += arousal; }
  }

  const sarcasm = SARCASM_CUES.some((re) => re.test(text));
  if (sarcasm) {
    signals.push('possible sarcasm');
    // Sarcastic positivity usually masks frustration.
    scores.frustration += scores.happiness + scores.excitement + 0.8;
    scores.happiness *= 0.2;
    scores.excitement *= 0.2;
  }

  // Style shift relative to this user's recent messages.
  const recent = history.slice(-6);
  let shift = null;
  if (recent.length >= 3) {
    const avgLen = recent.reduce((s, t) => s + styleFeatures(t).wordCount, 0) / recent.length;
    if (avgLen > 15 && style.wordCount < avgLen * 0.3) {
      shift = 'much shorter than usual';
      scores.exhaustion += 0.4; scores.frustration += 0.3; scores.sadness += 0.2;
    } else if (avgLen > 3 && style.wordCount > avgLen * 3 && style.wordCount > 60) {
      shift = 'much longer than usual';
    }
    if (shift) signals.push(`message ${shift}`);
  }

  // Voice features (pace/pauses), only present when the user opted in.
  if (voice && voice.wordsPerMinute) {
    if (voice.wordsPerMinute > 175) { scores.anxiety += 0.5; scores.excitement += 0.3; signals.push('fast speech'); }
    if (voice.wordsPerMinute < 95) { scores.sadness += 0.4; scores.exhaustion += 0.4; signals.push('slow speech'); }
    if (voice.longPauses >= 3) { scores.sadness += 0.3; scores.anxiety += 0.2; signals.push('frequent long pauses'); }
  }

  const ranked = Object.entries(scores).filter(([e]) => e !== 'neutral').sort((a, b) => b[1] - a[1]);
  const [top, topScore] = ranked[0];
  const total = ranked.reduce((s, [, v]) => s + v, 0);

  let primary = 'neutral';
  let secondary = null;
  if (topScore >= 0.8) {
    primary = top;
    if (ranked[1][1] >= 0.6 && ranked[1][1] >= topScore * 0.5) secondary = ranked[1][0];
  }
  const intensity = primary === 'neutral' ? 0.1 : Math.min(1, 0.25 + topScore / 4 + arousal * 0.5);
  // Confidence: how much the top emotion dominates, scaled by evidence amount.
  const dominance = total ? topScore / total : 0;
  const evidence = Math.min(1, topScore / 2.5);
  const confidence = primary === 'neutral'
    ? (total < 0.5 ? 0.6 : 0.35)
    : Math.round(Math.min(0.85, 0.2 + dominance * 0.35 + evidence * 0.35) * 100) / 100;

  const intent = detectIntent(text);
  return { scores, primary, secondary, intensity: Math.round(intensity * 100) / 100, confidence, signals: [...new Set(signals)].slice(0, 8), intent, sarcasm, styleShift: shift, style };
}

export function detectIntent(text) {
  const hits = Object.entries(INTENT_CUES)
    .map(([intent, res]) => [intent, res.filter((re) => re.test(text)).length])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  // Explicit "just listen" beats everything else.
  if (hits.some(([i]) => i === 'listen')) return 'listen';
  return hits[0]?.[0] || 'unclear';
}
