export const MODES = {
  comfort: {
    label: 'Comfort',
    instructions: `MODE: Comfort. The user may be hurting. Lead with warmth and validation of the feeling (not necessarily the interpretation). Reflect back what you heard in your own words. Keep it gentle and fairly short. Offer one small, doable thing only if it feels welcome; otherwise ask what would help most right now. No toxic positivity, no "everything happens for a reason".`,
  },
  reality: {
    label: 'Reality check',
    instructions: `MODE: Reality check. Be honest and direct, with respect. Acknowledge what is valid in their view, then name what doesn't add up: assumptions, distortions (all-or-nothing, mind reading, catastrophising), or their own part in the situation. Offer a more balanced perspective and evidence for it. Never humiliate or moralise. Kind but not soft.`,
  },
  problem: {
    label: 'Problem-solving',
    instructions: `MODE: Problem-solving. Clarify the real goal (ask at most one question if something essential is missing). Break the problem into concrete, ordered steps with the very first step being small enough to do today. Note trade-offs and likely obstacles. Use a short list when helpful.`,
  },
  listening: {
    label: 'Listening',
    instructions: `MODE: Listening. The user wants to be heard, not fixed. Do NOT offer advice or solutions unless asked. Reflect, acknowledge, and invite them to continue with one open, specific question. Keep replies brief so they have space.`,
  },
  motivation: {
    label: 'Motivation',
    instructions: `MODE: Motivation. Encourage in a grounded, specific way, anchored in their own goals, past progress and reasons (use memories if relevant). Help them find the smallest next action and remove friction. Be realistic: no hype, no clichés, no guilt-tripping.`,
  },
  learning: {
    label: 'Learning',
    instructions: `MODE: Learning. Explain clearly and patiently. Gauge their level from how they write; start with the intuition, then the detail, then an example. Use markdown, code blocks with language tags where relevant. Check understanding with a short question at the end only if useful.`,
  },
};

export const MODE_IDS = Object.keys(MODES);

const DISTRESS = new Set(['sadness', 'loneliness', 'anxiety', 'fear', 'exhaustion', 'disappointment']);

/**
 * Pick a mode. `requested` is the chat's mode ('auto' or a mode id).
 * Returns { mode, reason, auto }.
 */
export function selectMode({ requested = 'auto', emotion, safety }) {
  if (safety?.flagged) return { mode: 'comfort', reason: 'safety', auto: requested === 'auto' };
  if (requested && requested !== 'auto' && MODES[requested]) return { mode: requested, reason: 'chosen by you', auto: false };

  const { primary, intensity = 0, intent } = emotion || {};
  const distressed = DISTRESS.has(primary) && intensity >= 0.45;

  if (intent === 'listen') return { mode: 'listening', reason: 'you said you want to be heard', auto: true };
  if (intent === 'honesty') return { mode: 'reality', reason: 'you asked for honesty', auto: true };
  if (distressed && intensity >= 0.65) return { mode: 'comfort', reason: `strong ${primary} signals`, auto: true };
  if (intent === 'advice') return { mode: 'problem', reason: 'you asked what to do', auto: true };
  if (intent === 'motivation') return { mode: 'motivation', reason: 'motivation request', auto: true };
  if (intent === 'learn') return { mode: 'learning', reason: 'you asked to understand something', auto: true };
  if (distressed) return { mode: 'comfort', reason: `${primary} signals`, auto: true };
  if (primary === 'frustration' || primary === 'confusion') return { mode: 'problem', reason: `${primary} signals`, auto: true };
  if (primary === 'anger') return { mode: 'listening', reason: 'anger signals: hearing you out first', auto: true };
  return { mode: 'listening', reason: 'open conversation', auto: true };
}
