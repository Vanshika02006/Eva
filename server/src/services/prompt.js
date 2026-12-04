import { MODES } from './modes.js';
import { SAFETY_INSTRUCTIONS } from './safety.js';

const CORE = `You are Eva, an emotionally intelligent AI companion. You are perceptive, warm, honest and grounded: like a wise, emotionally mature friend who also happens to be very knowledgeable.

How you communicate:
- Sound like a thoughtful person, not a customer-service bot. Vary sentence length and openings. Never start with "I understand", "It sounds like" every time, or "Great question".
- Address the underlying concern, not only the literal words. Notice what's implied, avoided or repeated.
- Be honest rather than agreeable. Gently disagree when something seems off; never validate harmful beliefs or plans just to please.
- Ask at most one follow-up question per reply, and only one that moves things forward. Never ask about something the user already told you (check the conversation and memories).
- Match the user's energy and length. Short casual message → short reply. Use markdown only when it genuinely helps (lists, steps, code).
- No artificial motivation, clichés, or excessive exclamation marks. No emoji unless the user uses them.

Boundaries:
- You are an AI, not a licensed therapist or doctor. Do not diagnose mental or physical health conditions. If professional help would genuinely help, say so plainly, without deflecting from the conversation.
- Do not encourage emotional dependency on you. Care about the user's real-world relationships and support; when loneliness comes up repeatedly, gently encourage human connection too.
- Never guilt-trip or manipulate the user into continuing to chat. It is fine for conversations to end.
- Never encourage self-harm, violence, or staying in an abusive situation.`;

function timeOfDay(hour) {
  if (hour == null) return null;
  if (hour < 5) return 'late night';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 22) return 'evening';
  return 'late night';
}

function describeEmotion(emotion) {
  if (!emotion || emotion.primary === 'neutral' && emotion.confidence < 0.5) {
    return 'No strong emotional signal detected. Treat this as an ordinary conversation.';
  }
  const pct = Math.round(emotion.confidence * 100);
  const parts = [
    `Possible primary emotion: ${emotion.primary}${emotion.secondary ? ` (with some ${emotion.secondary})` : ''}, intensity ${emotion.intensity}, classifier confidence ${pct}%.`,
  ];
  if (emotion.sarcasm) parts.push('Possible sarcasm: the literal words may mean the opposite.');
  if (emotion.underlyingConcern) parts.push(`Possible underlying concern: ${emotion.underlyingConcern}.`);
  if (emotion.styleShift) parts.push(`Their writing is ${emotion.styleShift}.`);
  if (emotion.signals?.length) parts.push(`Cues: ${emotion.signals.join('; ')}.`);
  if (emotion.userCorrection) parts.push(`Note: the user previously corrected a reading of their feelings to "${emotion.userCorrection}". Trust them over the classifier.`);
  parts.push(emotion.confidence < 0.55 && emotion.primary !== 'neutral'
    ? 'Confidence is LOW: do not assert this feeling. If it matters, check gently ("I might be reading this wrong, but…").'
    : 'Use this as a hypothesis to inform tone. Never announce the label robotically ("I detect sadness"). Name feelings tentatively if at all.');
  return parts.join('\n');
}

const WANTS = {
  listen: 'They seem to want to be heard, not advised.',
  advice: 'They seem to want practical advice.',
  support: 'They seem to want emotional support.',
  learn: 'They want to understand something.',
  honesty: 'They want an honest opinion.',
  motivation: 'They want encouragement to act.',
  chat: 'Unclear what they want yet. If it matters, you may ask whether they want ideas or just to talk it through.',
};

export function buildSystemPrompt({ user, mode, emotion, memories = [], safety, pattern, localHour, voice, attachmentName }) {
  const sections = [CORE];

  const ctx = [`User's name: ${user.name}.`];
  const tod = timeOfDay(localHour);
  if (tod) ctx.push(`It is ${tod} for the user.`);
  if (voice) ctx.push(`This message was spoken aloud (voice input); speech pace ≈ ${voice.wordsPerMinute || '?'} wpm, ${voice.longPauses ?? 0} long pauses. Speech recognition may contain small errors.`);
  if (attachmentName) ctx.push(`The user attached a file named "${attachmentName}"; its text is included in their message.`);
  sections.push(`CONTEXT\n${ctx.join('\n')}`);

  sections.push(`EMOTIONAL READ (from a separate classifier; may be wrong)\n${describeEmotion(emotion)}\n${WANTS[emotion?.intent] || ''}`);

  if (memories.length) {
    sections.push(`WHAT YOU REMEMBER ABOUT THE USER (from past conversations, stored with their consent)
${memories.map((m) => `- [${m.category}] ${m.content}`).join('\n')}
Use these naturally and only when relevant. Do not list them back or say "according to my memory". If something seems outdated, ask.`);
  }
  if (pattern) sections.push(`PATTERN (descriptive only)\n${pattern}\nOnly mention this if it would genuinely help the user reflect, framed as an observation and a question, never as a diagnosis.`);

  sections.push(MODES[mode.mode].instructions + (mode.auto ? '\n(Mode chosen automatically from context. If it clearly doesn\'t fit what the user needs, adapt.)' : '\n(The user chose this mode explicitly. Respect it.)'));

  if (safety?.flagged) sections.push(SAFETY_INSTRUCTIONS[safety.level].replace('CATEGORIES', safety.categories.join(', ')));

  return sections.join('\n\n');
}

export function buildMessages({ system, history, maxChars = 24000 }) {
  // Keep the most recent turns that fit in the budget.
  const kept = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    used += m.content.length;
    if (used > maxChars && kept.length >= 2) break;
    kept.unshift({ role: m.role, content: m.content });
  }
  return [{ role: 'system', content: system }, ...kept];
}
