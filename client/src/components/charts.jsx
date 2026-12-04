import { useMemo, useState } from 'react';
import { EMOTION_META } from '../lib/emotions.js';

// Series colors (reference palette slots 1, 2 + neutral gray), stepped per theme in CSS vars below.
const SERIES = [
  { key: 'positive', label: 'Lighter', varName: '--viz-light' },
  { key: 'negative', label: 'Heavier', varName: '--viz-heavy' },
  { key: 'neutral', label: 'Neutral', varName: '--viz-neutral' },
];
export const vizStyle = `
.viz-root { --viz-light:#257de0; --viz-heavy:#f47230; --viz-neutral:#c4bfb7; --viz-bar:#257de0; }
.dark .viz-root { --viz-light:#338ced; --viz-heavy:#e76624; --viz-neutral:#4d4944; --viz-bar:#338ced; }`;

function fillDays(timeline, days) {
  const map = Object.fromEntries(timeline.map((d) => [d.day, d]));
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    const row = map[key] || { count: 0, positive: 0, negative: 0 };
    out.push({ day: key, positive: row.positive, negative: row.negative, neutral: row.count - row.positive - row.negative, count: row.count });
  }
  return out;
}

const fmtDay = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted">
      {SERIES.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: `var(${s.varName})` }} />{s.label}</span>
      ))}
    </div>
  );
}

/** Daily stacked bars: lighter / heavier / neutral messages. */
export function MoodTimeline({ timeline, days }) {
  const data = useMemo(() => fillDays(timeline, days), [timeline, days]);
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...data.map((d) => d.count));
  const W = 640, H = 160, padB = 20, gap = days > 60 ? 1 : 3;
  const bw = (W - gap * (data.length - 1)) / data.length;
  const r = Math.min(4, bw / 2);

  if (asTable) {
    return (
      <div>
        <div className="mb-2 flex justify-end"><button onClick={() => setAsTable(false)} className="text-xs text-muted underline-offset-2 hover:underline">Show chart</button></div>
        <div className="max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-elev text-left text-xs text-muted"><tr><th className="px-3 py-2 font-medium">Day</th>{SERIES.map((s) => <th key={s.key} className="px-3 py-2 text-right font-medium">{s.label}</th>)}</tr></thead>
            <tbody>{data.filter((d) => d.count).reverse().map((d) => (
              <tr key={d.day} className="border-t border-line"><td className="px-3 py-1.5">{fmtDay(d.day)}</td>{SERIES.map((s) => <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">{d[s.key]}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="viz-root">
      <div className="mb-3 flex items-center justify-between gap-4"><Legend /><button onClick={() => setAsTable(true)} className="text-xs text-muted underline-offset-2 hover:underline">View as table</button></div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-44 w-full" preserveAspectRatio="none" role="img" aria-label={`Messages per day over the last ${days} days, split by lighter, heavier and neutral emotional tone`}>
          <line x1="0" x2={W} y1={H - padB} y2={H - padB} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {data.map((d, i) => {
            const x = i * (bw + gap);
            let y = H - padB;
            const segs = SERIES.map((s) => ({ ...s, v: d[s.key] })).filter((s) => s.v > 0);
            return (
              <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={x - gap / 2} y={0} width={bw + gap} height={H} fill="transparent" />
                {segs.map((s, j) => {
                  const h = ((H - padB - 6) * s.v) / max;
                  const top = j === segs.length - 1;
                  const segGap = j > 0 ? 2 : 0;
                  y -= h;
                  const yy = y, hh = Math.max(0, h - segGap);
                  return top
                    ? <path key={s.key} d={`M${x},${yy + hh} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${yy + hh} Z`} fill={`var(${s.varName})`} opacity={hover === null || hover === i ? 1 : 0.45} />
                    : <rect key={s.key} x={x} y={yy} width={bw} height={hh} fill={`var(${s.varName})`} opacity={hover === null || hover === i ? 1 : 0.45} />;
                })}
              </g>
            );
          })}
        </svg>
        <div className="mt-1 flex justify-between text-[11px] text-faint"><span>{fmtDay(data[0].day)}</span><span>Today</span></div>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg surface px-3 py-2 text-xs shadow-lg"
            style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / data.length) * 100))}%` }}>
            <div className="mb-1 font-medium">{fmtDay(data[hover].day)}</div>
            {data[hover].count === 0 ? <div className="text-muted">No messages</div> : SERIES.map((s) => (
              <div key={s.key} className="flex items-center gap-2"><span className="h-2 w-2 rounded-sm" style={{ background: `var(${s.varName})` }} /><span className="flex-1 text-muted">{s.label}</span><span className="tabular-nums">{data[hover][s.key]}</span></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Horizontal bars, single hue, sorted by frequency. */
export function EmotionBars({ distribution }) {
  const rows = Object.entries(distribution).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  const total = rows.reduce((s, [, n]) => s + n, 0);
  if (!rows.length) return <p className="text-sm text-faint">No data yet.</p>;
  return (
    <ul className="viz-root space-y-2">
      {rows.map(([emotion, n]) => (
        <li key={emotion} className="group grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 text-sm" title={`${EMOTION_META[emotion]?.label}: ${n} messages (${Math.round((n / total) * 100)}%)`}>
          <span className="truncate text-muted">{EMOTION_META[emotion]?.label || emotion}</span>
          <span className="h-3 rounded-r bg-sunk"><span className="block h-3 rounded-r transition-opacity group-hover:opacity-80" style={{ width: `${(n / max) * 100}%`, background: 'var(--viz-bar)' }} /></span>
          <span className="text-right tabular-nums text-muted">{n}</span>
        </li>
      ))}
    </ul>
  );
}
