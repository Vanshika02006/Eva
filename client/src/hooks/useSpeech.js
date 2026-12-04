import { useCallback, useEffect, useRef, useState } from 'react';

const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

/**
 * Voice input via the Web Speech API. Also measures speaking pace and long pauses
 * (only sent to the server if the user enabled voice analysis).
 */
export function useSpeechInput({ onText }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);
  const recRef = useRef(null);
  const stats = useRef(null);
  const finalText = useRef('');

  const supported = Boolean(Recognition);

  const start = useCallback(() => {
    if (!Recognition) { setError('Voice input isn\'t supported in this browser. Try Chrome, Edge or Safari.'); return; }
    setError(null);
    const rec = new Recognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || 'en-US';
    finalText.current = '';
    stats.current = { startedAt: performance.now(), lastResultAt: performance.now(), longPauses: 0 };

    rec.onresult = (e) => {
      const now = performance.now();
      if (now - stats.current.lastResultAt > 1500) stats.current.longPauses++;
      stats.current.lastResultAt = now;
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText.current += `${r[0].transcript.trim()} `;
        else interimText += r[0].transcript;
      }
      setInterim(interimText);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('Microphone access was blocked. Allow it in your browser settings.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setError(`Voice input error: ${e.error}`);
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
      const text = finalText.current.trim();
      if (text) {
        const durationSec = Math.max(1, (stats.current.lastResultAt - stats.current.startedAt) / 1000);
        const words = text.split(/\s+/).length;
        onText(text, { wordsPerMinute: Math.round((words / durationSec) * 60), longPauses: stats.current.longPauses, durationSec: Math.round(durationSec) });
      }
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }, [onText]);

  const stop = useCallback(() => recRef.current?.stop(), []);
  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, interim, error, start, stop, clearError: () => setError(null) };
}

/** Text-to-speech for assistant replies. */
export function useSpeechOutput() {
  const [speakingId, setSpeakingId] = useState(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const speak = useCallback((id, markdown) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    const text = markdown
      .replace(/```[\s\S]*?```/g, ' (code block omitted) ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_#>~]+/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const lang = navigator.language?.slice(0, 2) || 'en';
    u.voice = voices.find((v) => v.lang.startsWith(lang) && /natural|premium|enhanced|samantha|google/i.test(v.name)) || voices.find((v) => v.lang.startsWith(lang)) || null;
    u.onend = () => setSpeakingId(null);
    u.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(u);
  }, [supported]);

  const stop = useCallback(() => { if (supported) window.speechSynthesis.cancel(); setSpeakingId(null); }, [supported]);
  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);

  return { supported, speakingId, speak, stop };
}
