import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { EMOTION_META, EMOTION_IDS } from '../lib/emotions.js';
import { api } from '../api/client.js';
import { useToast } from './Toast.jsx';

/**
 * A subtle indicator of how Eva read a message. Click it to confirm or correct the reading.
 * Predictions are presented as guesses ("seems…"), never facts.
 */
export default function EmotionChip({ messageId, emotion, onChange, onCorrect }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const ref = useRef(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) { setOpen(false); setPicking(false); } };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!emotion) return null;
  const meta = EMOTION_META[emotion.primary] || EMOTION_META.neutral;
  const confirmed = emotion.confidence >= 0.9 || emotion.userCorrection;
  if (emotion.primary === 'neutral' && !confirmed) return null;

  async function send(body) {
    try {
      const d = onCorrect ? { emotion: await onCorrect(body) } : await api(`/messages/${messageId}/emotion`, { method: 'POST', body });
      onChange?.(d.emotion);
      setOpen(false);
      setPicking(false);
      toast('Thanks. Eva will take that into account.');
    } catch (e) {
      toast(e.message, { tone: 'error' });
    }
  }

  const certainty = confirmed ? '' : emotion.confidence < 0.55 ? 'maybe ' : 'seems ';

  return (
    <div ref={ref} className="relative inline-block">
      <button
        onClick={() => setOpen((o) => !o)}
        className="group inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs text-faint transition-colors hover:bg-sunk hover:text-muted"
        aria-label={`Emotion reading: ${certainty}${meta.label}. Click to confirm or correct.`}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
        {certainty}{meta.label.toLowerCase()}
        {emotion.secondary && !confirmed && <span className="opacity-70">· {EMOTION_META[emotion.secondary]?.label.toLowerCase()}</span>}
        {confirmed && <Check size={11} />}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-64 animate-fade-up rounded-xl surface p-3 text-left text-sm shadow-lg">
          {!picking ? (
            <>
              <p className="font-medium">Did I read that right?</p>
              <p className="mt-1 text-xs text-muted">
                This is a guess ({Math.round(emotion.confidence * 100)}% confidence){emotion.signals?.length ? `, based on ${emotion.signals.slice(0, 3).join(', ')}` : ''}.
              </p>
              <div className="mt-3 flex gap-2">
                <button className="flex-1 rounded-lg bg-accent-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-accent-700" onClick={() => send({ correct: true })}>Yes, that's right</button>
                <button className="flex-1 rounded-lg surface px-2 py-1.5 text-xs font-medium hover:bg-sunk" onClick={() => setPicking(true)}>Not quite</button>
              </div>
            </>
          ) : (
            <>
              <p className="mb-2 font-medium">What fits better?</p>
              <div className="flex flex-wrap gap-1.5">
                {EMOTION_IDS.map((id) => (
                  <button key={id} onClick={() => send({ correct: false, emotion: id })} className="inline-flex items-center gap-1.5 rounded-full surface px-2.5 py-1 text-xs hover:bg-sunk">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: EMOTION_META[id].color }} />
                    {EMOTION_META[id].label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
