import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, LifeBuoy, Pause, Play, RotateCcw } from 'lucide-react';
import Orb from '../components/Orb.jsx';
import Reveal from '../components/Reveal.jsx';
import { Button, Card, PageHeader } from '../components/ui.jsx';
import { MOOD_COLORS } from '../lib/orbMoods.js';
import { api } from '../api/client.js';
import { useToast } from '../components/Toast.jsx';

const PATTERNS = {
  box: { name: 'Box breathing', desc: 'Steady and balancing. Used to stay calm under pressure.', phases: [['Breathe in', 4, 'in'], ['Hold', 4, 'hold'], ['Breathe out', 4, 'out'], ['Hold', 4, 'hold']] },
  relax: { name: '4-7-8', desc: 'A long exhale to wind down, good before sleep.', phases: [['Breathe in', 4, 'in'], ['Hold', 7, 'hold'], ['Breathe out', 8, 'out']] },
  coherent: { name: 'Coherent', desc: 'Slow, even breaths, about six a minute.', phases: [['Breathe in', 5, 'in'], ['Breathe out', 5, 'out']] },
};
const LENGTHS = [1, 3, 5];
const MOODS = ['😊 good', '😌 calm', '😐 okay', '😔 low', '😣 stressed', '😴 tired'];

function Breathing() {
  const toast = useToast();
  const orb = useRef(null);
  const [pattern, setPattern] = useState('box');
  const [minutes, setMinutes] = useState(3);
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const p = PATTERNS[pattern];
  const total = minutes * 60;

  const applyPhase = useCallback((idx) => {
    const [, secs, kind] = p.phases[idx];
    const h = orb.current;
    if (!h) return;
    const ease = 3 / secs; // reach ~95% of the target by the end of the phase
    const [a, b] = kind === 'out' ? MOOD_COLORS.loneliness : MOOD_COLORS.calm;
    if (kind === 'in') h.setTarget({ scale: 0.95, amp: 0.1, glow: 1.2, colorA: '#9fd3ff', colorB: '#5a6bff', ease, speed: 0.6 });
    if (kind === 'out') h.setTarget({ scale: 0.6, amp: 0.06, glow: 0.6, colorA: a, colorB: b, ease, speed: 0.4 });
    if (kind === 'hold') h.setTarget({ amp: 0.04, speed: 0.25, ease: 1 });
  }, [p]);

  const tick = useRef({ phase: 0, left: 0 });
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const st = tick.current;
      st.left -= 1;
      if (st.left <= 0) {
        st.phase = (st.phase + 1) % p.phases.length;
        st.left = p.phases[st.phase][1];
        applyPhase(st.phase);
      }
      setPhaseIdx(st.phase);
      setLeft(st.left);
      setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [running, p, applyPhase]);

  useEffect(() => {
    if (running && elapsed >= total) {
      setRunning(false);
      setFinished(true);
      orb.current?.setTarget({ scale: 0.85, amp: 0.12, speed: 0.8, glow: 0.9, colorA: MOOD_COLORS.happiness[0], colorB: MOOD_COLORS.calm[1], ease: 1 });
    }
  }, [elapsed, total, running]);

  function start() {
    if (finished || elapsed >= total) { setElapsed(0); setFinished(false); }
    if (!running && (elapsed === 0 || finished || elapsed >= total)) { tick.current = { phase: 0, left: p.phases[0][1] }; setPhaseIdx(0); setLeft(p.phases[0][1]); applyPhase(0); }
    setRunning(true);
  }
  function reset() {
    setRunning(false); setElapsed(0); setPhaseIdx(0); setLeft(0); setFinished(false); tick.current = { phase: 0, left: 0 };
    orb.current?.setTarget({ scale: 0.8, amp: 0.12, speed: 0.7, glow: 0.8, colorA: MOOD_COLORS.calm[0], colorB: MOOD_COLORS.calm[1], ease: 1.5 });
  }
  async function logMood(mood) {
    try {
      await api('/growth/reflections', { method: 'POST', body: { content: `Breathing session: ${p.name}, ${minutes} min.`, mood } });
      toast('Saved to your journal.');
      setFinished(false); setElapsed(0);
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  const started = running || elapsed > 0;
  const [label, , kind] = p.phases[phaseIdx];
  const remaining = Math.max(0, total - elapsed);

  return (
    <Card className="overflow-hidden p-0">
      <div className="grid lg:grid-cols-[1fr_320px]">
        <div className="relative flex min-h-[520px] flex-col items-center justify-end bg-[#0f0d1a] p-6 pb-8 text-white sm:min-h-[580px]">
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_40%,#3a2f8a55,transparent)]" />
          <Orb className="absolute inset-0" particles interactive={false} onReady={(h) => { orb.current = h; h.snap({ scale: 0.75, y: 0.42, colorA: MOOD_COLORS.calm[0], colorB: MOOD_COLORS.calm[1], amp: 0.12, speed: 0.7 }); }} label="Breathing guide" />
          <div className="relative text-center" aria-live="polite">
            {finished ? (
              <>
                <p className="font-display text-3xl">Nicely done.</p>
                <p className="mt-1 text-sm text-white/60">How do you feel now?</p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {MOODS.map((m) => <button key={m} onClick={() => logMood(m)} className="rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20">{m}</button>)}
                </div>
              </>
            ) : started ? (
              <>
                <p className="font-display text-4xl transition-all">{label}</p>
                <p className="mt-1 text-5xl font-light tabular-nums text-white/80">{left}</p>
                <p className="mt-3 text-xs text-white/50">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} left</p>
              </>
            ) : (
              <p className="max-w-xs text-sm text-white/70">Follow the orb: it grows as you breathe in and softens as you breathe out.</p>
            )}
          </div>
          <div className="relative mt-6 flex gap-2">
            <button onClick={running ? () => setRunning(false) : start} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-[#1d1b19] hover:bg-white/90">
              {running ? <><Pause size={16} /> Pause</> : <><Play size={16} /> {started && !finished ? 'Resume' : 'Begin'}</>}
            </button>
            {started && <button onClick={reset} className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Reset"><RotateCcw size={16} /></button>}
          </div>
          <span className="sr-only">{kind === 'in' ? 'Inhale' : kind === 'out' ? 'Exhale' : 'Hold'}</span>
        </div>
        <div className="space-y-5 p-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Pattern</p>
            <div className="space-y-2">
              {Object.entries(PATTERNS).map(([id, pt]) => (
                <button key={id} disabled={running} onClick={() => { setPattern(id); reset(); }} aria-pressed={pattern === id}
                  className={`w-full rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${pattern === id ? 'border-accent-500 bg-accent-50 dark:bg-accent-700/15' : 'border-line hover:bg-sunk'}`}>
                  <span className="flex items-center justify-between text-sm font-medium">{pt.name}<span className="text-xs font-normal text-faint">{pt.phases.map((x) => x[1]).join('·')}</span></span>
                  <span className="mt-0.5 block text-xs text-muted">{pt.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Length</p>
            <div className="inline-flex rounded-xl bg-sunk p-1 text-sm">
              {LENGTHS.map((m) => <button key={m} disabled={running} onClick={() => { setMinutes(m); reset(); }} className={`rounded-lg px-4 py-1.5 ${minutes === m ? 'bg-elev font-medium shadow-sm' : 'text-muted'}`}>{m} min</button>)}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

const SENSES = [
  [5, 'things you can see', 'Look around slowly. Notice colours, shapes, light.'],
  [4, 'things you can touch', 'The chair under you, fabric, the temperature of the air.'],
  [3, 'things you can hear', 'Near and far. Traffic, a fan, your own breathing.'],
  [2, 'things you can smell', 'Or two smells you like, if nothing comes.'],
  [1, 'thing you can taste', 'Or one kind thing you can say to yourself.'],
];

function Grounding() {
  const [step, setStep] = useState(0);
  const [entries, setEntries] = useState(() => SENSES.map(([n]) => Array(n).fill('')));
  const done = step >= SENSES.length;
  const [n, what, hint] = SENSES[Math.min(step, SENSES.length - 1)];

  return (
    <Card className="flex h-full flex-col">
      <h2 className="text-lg font-semibold">5-4-3-2-1 grounding</h2>
      <p className="mt-1 text-sm text-muted">Brings you back to the present when your thoughts are racing.</p>
      <div className="my-5 flex gap-1.5">{SENSES.map((s, i) => <span key={s[1]} className={`h-1.5 flex-1 rounded-full transition-colors ${i < step ? 'bg-accent-600' : i === step ? 'bg-accent-300' : 'bg-[var(--line)]'}`} />)}</div>
      {done ? (
        <div className="flex flex-1 flex-col items-start justify-center animate-fade-up">
          <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"><Check size={20} /></span>
          <p className="font-medium">You're here, right now.</p>
          <p className="mt-1 text-sm text-muted">Take one more slow breath. If it helps to talk it through, Eva's here.</p>
          <div className="mt-4 flex gap-2"><Link to="/" className="inline-flex h-9 items-center rounded-xl bg-accent-600 px-4 text-sm font-medium text-white hover:bg-accent-700">Talk to Eva</Link>
            <Button size="sm" variant="ghost" onClick={() => { setStep(0); setEntries(SENSES.map(([k]) => Array(k).fill(''))); }}>Start over</Button></div>
        </div>
      ) : (
        <div key={step} className="flex flex-1 flex-col animate-fade-up">
          <p className="font-display text-2xl"><span className="text-accent-600 dark:text-accent-400">{n}</span> {what}</p>
          <p className="mt-1 text-sm text-muted">{hint}</p>
          <div className="mt-4 grid gap-2">
            {entries[step].map((v, i) => (
              <input key={i} value={v} placeholder={`${i + 1}.`} aria-label={`${what} ${i + 1}`}
                onChange={(e) => setEntries((all) => all.map((row, r) => (r === step ? row.map((x, c) => (c === i ? e.target.value : x)) : row)))}
                className="h-9 rounded-lg border border-line bg-elev px-3 text-sm outline-none focus:border-accent-400" />
            ))}
          </div>
          <p className="mt-2 text-xs text-faint">Typing is optional. Just noticing is enough. Nothing here is saved.</p>
          <div className="mt-auto flex justify-between pt-4">
            <Button size="sm" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
            <Button size="sm" onClick={() => setStep((s) => s + 1)}>{step === SENSES.length - 1 ? 'Finish' : 'Next'}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function CalmPage() {
  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-14 sm:px-6 lg:pt-10">
        <PageHeader title="Calm" subtitle="A few minutes to slow down. Breathe with the orb, or ground yourself in the present." />
        <Reveal><Breathing /></Reveal>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Reveal delay={80}><Grounding /></Reveal>
          <Reveal delay={160}>
            <Card className="h-full">
              <div className="mb-2 flex items-center gap-2 font-semibold"><LifeBuoy size={18} className="text-rose-500" /> If it's more than a rough moment</div>
              <p className="text-sm text-muted">If you're thinking about hurting yourself, or you're not safe, please reach a person now:</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li><span className="font-medium">Emergency:</span> <span className="text-muted">your local emergency number (911, 999, 112, 000)</span></li>
                <li><span className="font-medium">US:</span> <span className="text-muted">call or text 988</span></li>
                <li><span className="font-medium">UK & Ireland:</span> <span className="text-muted">Samaritans, 116 123</span></li>
                <li><span className="font-medium">Anywhere:</span> <a className="text-accent-600 underline-offset-2 hover:underline dark:text-accent-400" href="https://findahelpline.com" target="_blank" rel="noreferrer">findahelpline.com</a></li>
              </ul>
            </Card>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
