import { Router } from 'express';
import { getSettings } from '../services/chatPipeline.js';
import { oneOf } from '../utils/validate.js';

const BOOLS = ['memory_enabled', 'emotion_indicators', 'voice_analysis', 'speak_responses'];

export default function settingsRoutes(db) {
  const r = Router();
  const view = (s) => ({ memoryEnabled: !!s.memory_enabled, emotionIndicators: !!s.emotion_indicators, voiceAnalysis: !!s.voice_analysis, speakResponses: !!s.speak_responses, theme: s.theme });

  r.get('/', (req, res) => res.json({ settings: view(getSettings(db, req.user.id)) }));

  r.patch('/', (req, res) => {
    const current = getSettings(db, req.user.id);
    const map = { memoryEnabled: 'memory_enabled', emotionIndicators: 'emotion_indicators', voiceAnalysis: 'voice_analysis', speakResponses: 'speak_responses' };
    const next = { ...current };
    for (const [k, col] of Object.entries(map)) if (typeof req.body?.[k] === 'boolean') next[col] = req.body[k] ? 1 : 0;
    if (req.body?.theme !== undefined) next.theme = oneOf(req.body.theme, 'theme', ['system', 'light', 'dark']);
    db.prepare(`UPDATE settings SET ${BOOLS.map((c) => `${c} = ?`).join(', ')}, theme = ? WHERE user_id = ?`)
      .run(...BOOLS.map((c) => next[c]), next.theme, req.user.id);
    res.json({ settings: view(getSettings(db, req.user.id)) });
  });

  return r;
}
