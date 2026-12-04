// Display metadata for emotions. Colors are decorative accents; the label always accompanies them.
export const EMOTION_META = {
  happiness: { label: 'Happy', color: '#e0a100', tone: 'light' },
  excitement: { label: 'Excited', color: '#ee7f3a', tone: 'light' },
  sadness: { label: 'Sad', color: '#5b84c9', tone: 'heavy' },
  loneliness: { label: 'Lonely', color: '#7c6fd6', tone: 'heavy' },
  anxiety: { label: 'Anxious', color: '#c98a3c', tone: 'heavy' },
  fear: { label: 'Afraid', color: '#9a6bb8', tone: 'heavy' },
  anger: { label: 'Angry', color: '#d9534f', tone: 'heavy' },
  frustration: { label: 'Frustrated', color: '#d2704a', tone: 'heavy' },
  confusion: { label: 'Confused', color: '#4fa3a5', tone: 'neutral' },
  disappointment: { label: 'Disappointed', color: '#8a8fa8', tone: 'heavy' },
  exhaustion: { label: 'Exhausted', color: '#8f8578', tone: 'heavy' },
  neutral: { label: 'Neutral', color: '#a39d94', tone: 'neutral' },
};
export const EMOTION_IDS = Object.keys(EMOTION_META);

export const MODE_META = {
  auto: { label: 'Auto', hint: 'Eva picks the approach from context' },
  comfort: { label: 'Comfort', hint: 'Warmth and support when things are hard' },
  listening: { label: 'Listening', hint: 'Be heard. No fixing, no advice' },
  problem: { label: 'Problem-solving', hint: 'Break it down into practical steps' },
  reality: { label: 'Reality check', hint: 'Honest, direct, respectful feedback' },
  motivation: { label: 'Motivation', hint: 'Grounded encouragement toward your goals' },
  learning: { label: 'Learning', hint: 'Patient explanations at your level' },
};
