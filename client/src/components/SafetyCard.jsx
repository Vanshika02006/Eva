import { LifeBuoy } from 'lucide-react';

export default function SafetyCard({ safety }) {
  if (!safety?.resources?.length) return null;
  return (
    <aside className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100" aria-label="Support resources">
      <div className="mb-2 flex items-center gap-2 font-medium">
        <LifeBuoy size={16} /> You don't have to handle this alone
      </div>
      <p className="mb-3 opacity-80">Eva is an AI and can't help in an emergency. These people can, right now, for free and in confidence:</p>
      <ul className="space-y-2">
        {safety.resources.map((r) => (
          <li key={r.name}>
            <span className="font-medium">{r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{r.name}</a> : r.name}</span>
            <span className="opacity-80">: {r.detail}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
