// Orb appearance per emotion and per activity state.
export const MOOD_COLORS = {
  calm: ['#a08bff', '#4f6bff'],
  neutral: ['#a08bff', '#4f6bff'],
  happiness: ['#ffd36b', '#ff8a5c'],
  excitement: ['#ffb057', '#ff5fa2'],
  sadness: ['#7aa7ff', '#5a4fcf'],
  loneliness: ['#9b8cff', '#3f63c9'],
  anxiety: ['#ffc46b', '#c96b9a'],
  fear: ['#b28cf0', '#3f4aa8'],
  anger: ['#ff7b66', '#b93a6b'],
  frustration: ['#ff9a6b', '#b8584f'],
  confusion: ['#66d9d4', '#5d74dd'],
  disappointment: ['#c3c9e6', '#7b82b8'],
  exhaustion: ['#f3dfcb', '#9eabd0'],
};

export const STATE_MOTION = {
  idle: { amp: 0.11, speed: 0.7, glow: 0.75, freq: 1.05 },
  thinking: { amp: 0.2, speed: 2.2, glow: 1.15, freq: 1.45 },
  listening: { amp: 0.16, speed: 1.4, glow: 1, freq: 1.25 },
  speaking: { amp: 0.18, speed: 1.7, glow: 1.05, freq: 1.3 },
};

export function orbTarget(mood = 'calm', state = 'idle') {
  const [colorA, colorB] = MOOD_COLORS[mood] || MOOD_COLORS.calm;
  return { colorA, colorB, ...(STATE_MOTION[state] || STATE_MOTION.idle) };
}
