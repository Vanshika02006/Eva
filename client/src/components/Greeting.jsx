import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EMOTION_META } from '../lib/emotions.js';
import Orb from './Orb.jsx';

const STARTERS = [
  'I just need to vent for a bit',
  'Help me think through a decision',
  "I'm feeling overwhelmed with everything",
  'Explain something to me like I\'m new to it',
];

function partOfDay(h) {
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Still up';
}

export default function Greeting({ onPick, thinking = false }) {
  const { user } = useAuth();
  const [ctx, setCtx] = useState(null);
  useEffect(() => { api('/insights/greeting').then(setCtx).catch(() => setCtx({})); }, []);

  const hour = new Date().getHours();
  const first = user?.name?.split(' ')[0];
  let sub = 'What\'s on your mind?';
  if (ctx?.lastEmotion) {
    const ageDays = (Date.now() - new Date(`${ctx.lastEmotion.created_at.replace(' ', 'T')}Z`).getTime()) / 864e5;
    const tone = EMOTION_META[ctx.lastEmotion.primary_emotion]?.tone;
    if (ageDays < 3 && tone === 'heavy') sub = 'Last time things felt a bit heavy. How are you doing today?';
    else if (ctx.goal) sub = `How's “${ctx.goal.title}” going? Or is something else on your mind?`;
    else if (ctx.returning) sub = 'Good to see you again. What\'s on your mind?';
  } else if (ctx?.goal) {
    sub = `How's “${ctx.goal.title}” going?`;
  }

  let orbMood = 'calm';
  if (ctx?.lastEmotion) {
    const ageDays = (Date.now() - new Date(`${ctx.lastEmotion.created_at.replace(' ', 'T')}Z`).getTime()) / 864e5;
    if (ageDays < 3) orbMood = ctx.lastEmotion.primary_emotion;
  }

  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center py-10 text-center animate-fade-in">
      <Orb className="-my-6 h-56 w-56 sm:h-64 sm:w-64" mood={orbMood} state={thinking ? 'thinking' : 'idle'} />
      <h2 className="relative font-display text-3xl tracking-tight sm:text-4xl">{partOfDay(hour)}{hour < 5 || hour >= 22 ? `, ${first}?` : `, ${first}.`}</h2>
      <p className="mt-3 max-w-md text-muted">{ctx ? sub : ' '}</p>
      <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
        {STARTERS.map((s) => (
          <button key={s} onClick={() => onPick(s)} className="rounded-2xl surface px-4 py-3 transition hover:-translate-y-0.5 hover:shadow-md text-left text-sm text-muted transition-colors hover:bg-sunk hover:text-[var(--text)]">{s}</button>
        ))}
      </div>
    </div>
  );
}
