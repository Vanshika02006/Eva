import { useEffect, useState } from 'react';
import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useToast } from '../components/Toast.jsx';
import { Button, Card, IconButton, Input, PageHeader, Spinner, Textarea } from '../components/ui.jsx';
import { EmotionBars, MoodTimeline, vizStyle } from '../components/charts.jsx';
import Markdown from '../components/Markdown.jsx';
import { EMOTION_META } from '../lib/emotions.js';
import Reveal from '../components/Reveal.jsx';

const MOODS = ['😊 good', '😌 calm', '😐 okay', '😔 low', '😣 stressed', '😴 tired'];

function lastNDays(n) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)).toISOString().slice(0, 10));
  return out;
}

function Patterns() {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [reflection, setReflection] = useState(null);
  const [reflecting, setReflecting] = useState(false);

  useEffect(() => { setStats(null); api(`/insights?days=${days}`).then(setStats).catch((e) => toast(e.message, { tone: 'error' })); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reflect() {
    setReflecting(true);
    try { setReflection(await api('/insights/reflect', { method: 'POST' })); } catch (e) { toast(e.message, { tone: 'error' }); } finally { setReflecting(false); }
  }

  return (
    <section className="mb-10">
      <style>{vizStyle}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Emotional patterns</h2>
        <div className="inline-flex rounded-xl bg-sunk p-1 text-xs" role="tablist" aria-label="Time range">
          {[7, 30, 90].map((d) => (
            <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)} className={`rounded-lg px-3 py-1.5 font-medium ${days === d ? 'bg-elev shadow-sm' : 'text-muted'}`}>{d} days</button>
          ))}
        </div>
      </div>
      {!stats ? <div className="flex justify-center py-10"><Spinner /></div> : stats.total === 0 ? (
        <Card><p className="text-sm text-muted">No conversations in this period yet. Patterns appear here as you talk with Eva.</p></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          <StatTiles stats={stats} days={days} />
          <Card className="lg:col-span-3">
            <h3 className="mb-1 text-sm font-medium">Emotional tone by day</h3>
            <p className="mb-4 text-xs text-faint">{stats.total} {stats.total === 1 ? 'message' : 'messages'} read over {days} days</p>
            <MoodTimeline timeline={stats.timeline} days={days} />
          </Card>
          <Card className="lg:col-span-2">
            <h3 className="mb-4 text-sm font-medium">Most frequent feelings</h3>
            <EmotionBars distribution={stats.distribution} />
          </Card>
          {(stats.recurringTopics.length > 0 || stats.observations.length > 0) && (
            <Card className="lg:col-span-5">
              <h3 className="mb-3 text-sm font-medium">What keeps coming up</h3>
              {stats.observations.length > 0 && <ul className="mb-4 space-y-1.5 text-sm">{stats.observations.map((o) => <li key={o} className="flex gap-2"><span className="text-accent-500">•</span>{o}</li>)}</ul>}
              <div className="flex flex-wrap gap-2">
                {stats.recurringTopics.map((t) => (
                  <span key={t.topic} className="inline-flex items-center gap-2 rounded-full bg-sunk px-3 py-1 text-xs">
                    <span className="font-medium">{t.topic}</span><span className="text-faint">{t.count}× · mostly {EMOTION_META[t.dominant]?.label.toLowerCase()}</span>
                  </span>
                ))}
              </div>
            </Card>
          )}
          <Card className="lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium">Reflection</h3>
                <p className="text-xs text-faint">Eva looks at your last 30 days and offers observations. It's not an assessment or a diagnosis.</p>
              </div>
              <Button size="sm" variant="secondary" onClick={reflect} loading={reflecting}><Sparkles size={15} /> {reflection ? 'Reflect again' : 'Reflect with Eva'}</Button>
            </div>
            {reflection && (
              <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm animate-fade-in">
                <Markdown>{reflection.summary}</Markdown>
                {reflection.questions.length > 0 && <div><p className="mb-1 font-medium">Worth sitting with</p><ul className="list-disc space-y-1 pl-5 text-muted">{reflection.questions.map((q) => <li key={q}>{q}</li>)}</ul></div>}
                {reflection.suggestion && <p><span className="font-medium">One small thing: </span><span className="text-muted">{reflection.suggestion}</span></p>}
              </div>
            )}
          </Card>
        </div>
      )}
      <p className="mt-3 text-xs text-faint">Readings are rough guesses from text, and you can correct any of them in a conversation. Corrected readings replace the guess here.</p>
    </section>
  );
}

function StatTiles({ stats }) {
  const heavy = new Set(['sadness', 'anger', 'anxiety', 'fear', 'loneliness', 'frustration', 'disappointment', 'exhaustion']);
  const top = Object.entries(stats.distribution).sort((a, b) => b[1] - a[1])[0];
  const lighter = stats.timeline.reduce((s, d) => s + d.positive, 0);
  const heavier = Object.entries(stats.distribution).filter(([e]) => heavy.has(e)).reduce((s, [, n]) => s + n, 0);
  const tiles = [
    ['Messages read', stats.total],
    ['Days you checked in', stats.timeline.length],
    ['Most frequent', top ? EMOTION_META[top[0]]?.label : '–'],
    ['Lighter vs heavier', `${lighter} : ${heavier}`],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-5">
      {tiles.map(([label, value], i) => (
        <Reveal key={label} delay={60 * i} className="rounded-2xl surface p-4">
          <p className="text-xs text-muted">{label}</p>
          <p className="mt-1 font-display text-2xl tabular-nums">{value}</p>
        </Reveal>
      ))}
    </div>
  );
}

function Goals() {
  const toast = useToast();
  const [goals, setGoals] = useState(null);
  const [title, setTitle] = useState('');
  const load = () => api('/growth/goals').then((d) => setGoals(d.goals)).catch((e) => toast(e.message, { tone: 'error' }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn) => { try { await fn(); await load(); } catch (e) { toast(e.message, { tone: 'error' }); } };

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">Goals</h2>
      <p className="mb-4 text-xs text-faint">Eva can see your active goals and may check in on them.</p>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; act(() => api('/growth/goals', { method: 'POST', body: { title } })); setTitle(''); }}>
        <Input placeholder="Add a goal…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <Button type="submit" aria-label="Add goal"><Plus size={16} /></Button>
      </form>
      {goals === null ? <Spinner /> : goals.length === 0 ? <p className="text-sm text-faint">No goals yet.</p> : (
        <ul className="space-y-4">
          {goals.map((g) => (
            <li key={g.id} className={`group ${g.status === 'done' ? 'opacity-60' : ''}`}>
              <div className="mb-1.5 flex items-center gap-2">
                <span className={`flex-1 text-sm font-medium ${g.status === 'done' ? 'line-through' : ''}`}>{g.title}</span>
                <span className="text-xs tabular-nums text-muted">{g.progress}%</span>
                <IconButton label="Delete goal" className="h-7 w-7 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => act(() => api(`/growth/goals/${g.id}`, { method: 'DELETE' }))}><Trash2 size={13} /></IconButton>
              </div>
              <input type="range" min="0" max="100" step="5" defaultValue={g.progress} aria-label={`Progress for ${g.title}`}
                onMouseUp={(e) => act(() => api(`/growth/goals/${g.id}`, { method: 'PATCH', body: { progress: Number(e.target.value) } }))}
                onTouchEnd={(e) => act(() => api(`/growth/goals/${g.id}`, { method: 'PATCH', body: { progress: Number(e.target.value) } }))}
                onKeyUp={(e) => act(() => api(`/growth/goals/${g.id}`, { method: 'PATCH', body: { progress: Number(e.target.value) } }))}
                className="w-full accent-[var(--color-accent-600)]" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Habits() {
  const toast = useToast();
  const [habits, setHabits] = useState(null);
  const [title, setTitle] = useState('');
  const week = lastNDays(7);
  const load = () => api('/growth/habits').then((d) => setHabits(d.habits)).catch((e) => toast(e.message, { tone: 'error' }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(h, day) {
    try {
      const { habit } = await api(`/growth/habits/${h.id}/toggle`, { method: 'POST', body: { day } });
      setHabits((list) => list.map((x) => (x.id === h.id ? habit : x)));
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">Habits</h2>
      <p className="mb-4 text-xs text-faint">Tap a day to check it off.</p>
      <form className="mb-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; try { await api('/growth/habits', { method: 'POST', body: { title } }); setTitle(''); load(); } catch (err) { toast(err.message, { tone: 'error' }); } }}>
        <Input placeholder="Add a habit…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        <Button type="submit" aria-label="Add habit"><Plus size={16} /></Button>
      </form>
      {habits === null ? <Spinner /> : habits.length === 0 ? <p className="text-sm text-faint">No habits yet.</p> : (
        <ul className="space-y-3">
          {habits.map((h) => (
            <li key={h.id} className="group">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="flex-1 truncate text-sm font-medium">{h.title}</span>
                {h.streak > 0 && <span className="text-xs text-muted">{h.streak}-day streak</span>}
                <IconButton label="Delete habit" className="h-7 w-7 sm:opacity-0 sm:group-hover:opacity-100" onClick={async () => { await api(`/growth/habits/${h.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, { tone: 'error' })); load(); }}><Trash2 size={13} /></IconButton>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {week.map((d) => {
                  const done = h.days.includes(d);
                  const label = new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' });
                  return (
                    <button key={d} onClick={() => toggle(h, d)} aria-pressed={done} aria-label={`${h.title} on ${d}`}
                      className={`flex h-9 flex-col items-center justify-center rounded-lg text-[10px] transition-colors ${done ? 'bg-accent-600 text-white' : 'bg-sunk text-faint hover:bg-[var(--line)]'}`}>
                      {done ? <Check size={14} /> : label}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Journal() {
  const toast = useToast();
  const [entries, setEntries] = useState(null);
  const [content, setContent] = useState('');
  const [mood, setMood] = useState(null);
  const load = () => api('/growth/reflections').then((d) => setEntries(d.reflections)).catch((e) => toast(e.message, { tone: 'error' }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    if (!content.trim()) return;
    try { await api('/growth/reflections', { method: 'POST', body: { content, mood: mood || undefined } }); setContent(''); setMood(null); load(); }
    catch (err) { toast(err.message, { tone: 'error' }); }
  }

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">Journal</h2>
      <p className="mb-4 text-xs text-faint">Private notes for yourself. Eva only reads recent entries when you ask for a reflection.</p>
      <form onSubmit={save} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {MOODS.map((m) => (
            <button type="button" key={m} onClick={() => setMood(mood === m ? null : m)} aria-pressed={mood === m}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${mood === m ? 'bg-accent-600 text-white' : 'bg-sunk text-muted hover:text-[var(--text)]'}`}>{m}</button>
          ))}
        </div>
        <Textarea rows={3} placeholder="How was today? What did you notice?" value={content} onChange={(e) => setContent(e.target.value)} maxLength={5000} />
        <div className="flex justify-end"><Button type="submit" size="sm" disabled={!content.trim()}>Save entry</Button></div>
      </form>
      {entries?.length > 0 && (
        <ul className="mt-5 space-y-3 border-t border-line pt-5">
          {entries.map((r) => (
            <li key={r.id} className="group rounded-xl bg-sunk p-3">
              <div className="mb-1 flex items-center gap-2 text-xs text-faint">
                <span>{new Date(`${r.created_at.replace(' ', 'T')}Z`).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                {r.mood && <span>· {r.mood}</span>}
                <IconButton label="Delete entry" className="ml-auto h-6 w-6 sm:opacity-0 sm:group-hover:opacity-100" onClick={async () => { await api(`/growth/reflections/${r.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, { tone: 'error' })); load(); }}><Trash2 size={12} /></IconButton>
              </div>
              <p className="whitespace-pre-wrap text-sm">{r.content}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function GrowthPage() {
  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-14 sm:px-6 lg:pt-10">
        <PageHeader title="Growth" subtitle="Your patterns, goals and habits over time, so you can see how far you've come." />
        <Patterns />
        <div className="grid gap-4 lg:grid-cols-2">
          <Reveal><Goals /></Reveal>
          <Reveal delay={100}><Habits /></Reveal>
          <Reveal className="lg:col-span-2"><Journal /></Reveal>
        </div>
      </div>
    </div>
  );
}
