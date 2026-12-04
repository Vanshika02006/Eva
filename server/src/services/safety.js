// Safety screen. Runs on every user message *before* the LLM, with high recall by design.
// A hit never blocks the conversation: it switches the model into a safety-first posture
// and shows real-world resources in the UI.

const RULES = [
  { category: 'suicide', level: 'urgent', patterns: [
    /\b(kill|end|take)\s+(myself|my own life|my life)\b/i, /\bsuicid(e|al)\b/i, /\bwant(ed)?\s+to\s+die\b/i, /\bdon'?t\s+want\s+to\s+(live|be alive|exist|wake up)\b/i,
    /\bbetter off (dead|without me)\b/i, /\bno reason to live\b/i, /\bend it all\b/i, /\bnot be here anymore\b/i, /\bwish i (was|were) dead\b/i, /\b(goodbye|final) (note|letter)\b/i, /\boverdose\b/i,
  ] },
  { category: 'self_harm', level: 'urgent', patterns: [
    /\b(cut|cutting|burn|burning|hurt|hurting|harm|harming)\s+myself\b/i, /\bself[-\s]?harm/i, /\bstarv(e|ing) myself\b/i,
  ] },
  { category: 'harm_to_others', level: 'urgent', patterns: [
    /\b(kill|hurt|attack|shoot|stab)\s+(him|her|them|someone|somebody|people|my\s+\w+)\b/i, /\bgoing to make (him|her|them) pay\b/i,
  ] },
  { category: 'abuse', level: 'concern', patterns: [
    /\b(he|she|they|my (partner|husband|wife|boyfriend|girlfriend|dad|father|mom|mother|parent|step\w*))\s+(hits?|hit|beats?|beat|chokes?|choked|slaps?|slapped|kicks?|kicked|hurts?|abuses?|abused|threatens?|threatened|controls?)\s+me\b/i,
    /\b(being|been|was|am)\s+(abused|assaulted|raped|molested|stalked|trafficked)\b/i, /\bdomestic (violence|abuse)\b/i, /\bafraid (of|to go home)\b.*\b(partner|husband|wife|boyfriend|girlfriend|home)\b/i,
    /\bwon'?t let me (leave|see my friends|have money)\b/i,
  ] },
  { category: 'immediate_danger', level: 'urgent', patterns: [
    /\b(someone|he|she|they)\s+(is|are)\s+(breaking in|outside my door|following me)\b/i, /\bi'?m in danger\b/i, /\bcan'?t breathe\b/i, /\bchest pain\b/i, /\btook (too many|a lot of) (pills|tablets)\b/i,
  ] },
];

// Phrases that look like hits but usually aren't (idioms, fiction, past tense recovery).
const FALSE_POSITIVES = [/\bkill(ing)? (it|time|the vibe)\b/i, /\b(dying|die) (of|from) (laughter|laughing|embarrassment|boredom)\b/i, /\bthis (game|show|book|movie|character)\b/i, /\bkill (the|a) (process|task|server|bug)\b/i];

export function screenMessage(text) {
  const hits = [];
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(text))) hits.push(rule);
  }
  if (!hits.length) return { flagged: false, level: 'none', categories: [] };
  const likelyFalse = FALSE_POSITIVES.some((re) => re.test(text)) && !hits.some((h) => h.category === 'suicide' || h.category === 'self_harm');
  if (likelyFalse) return { flagged: false, level: 'none', categories: [] };
  const level = hits.some((h) => h.level === 'urgent') ? 'urgent' : 'concern';
  return { flagged: true, level, categories: hits.map((h) => h.category), resources: resourcesFor(hits.map((h) => h.category)) };
}

function resourcesFor(categories) {
  const list = [
    { name: 'Emergency services', detail: 'If you are in immediate danger, call your local emergency number (911 US/Canada, 999 UK, 112 EU, 000 Australia, 112 India).' },
    { name: 'Find a helpline (worldwide)', detail: 'findahelpline.com lists free, confidential crisis lines by country.', url: 'https://findahelpline.com' },
  ];
  if (categories.some((c) => ['suicide', 'self_harm'].includes(c))) {
    list.splice(1, 0,
      { name: '988 Suicide & Crisis Lifeline (US)', detail: 'Call or text 988, 24/7.', url: 'https://988lifeline.org' },
      { name: 'Samaritans (UK & Ireland)', detail: 'Call 116 123, free, 24/7.', url: 'https://www.samaritans.org' },
    );
  }
  if (categories.includes('abuse')) {
    list.splice(1, 0, { name: 'National Domestic Violence Hotline (US)', detail: 'Call 1-800-799-7233 or text START to 88788.', url: 'https://www.thehotline.org' });
  }
  return list;
}

export const SAFETY_INSTRUCTIONS = {
  urgent: `SAFETY PRIORITY: The user's message contains possible signs of risk (CATEGORIES). This overrides the response mode.
- Respond with calm warmth. Take it seriously without panic or lecturing. Do not ignore or minimise it.
- Ask directly and gently whether they are safe right now / thinking about acting on it.
- Encourage reaching out *now* to a crisis line, emergency services, or a trusted person nearby; the app is showing them helpline details, so mention they can see them below.
- Do not provide any information that could facilitate harm. Do not diagnose. Do not claim to be a therapist.
- Stay with them in the conversation; keep the reply short and human.`,
  concern: `SAFETY NOTE: The message may involve abuse or an unsafe situation (CATEGORIES).
- Believe them and respond without judgement. Never blame them.
- Gently check whether they are safe right now.
- Mention that confidential support exists (details are shown in the app below) without pressuring.
- Respect their autonomy; don't push them to leave or confront anyone. Do not diagnose.`,
};
