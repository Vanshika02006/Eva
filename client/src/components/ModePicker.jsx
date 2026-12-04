import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import { MODE_META } from '../lib/emotions.js';

export default function ModePicker({ value, activeMode, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const label = value === 'auto' ? (activeMode ? `Auto · ${MODE_META[activeMode.id]?.label}` : 'Auto') : MODE_META[value]?.label;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="inline-flex h-8 items-center gap-1.5 rounded-full surface px-3 text-xs font-medium hover:bg-sunk" aria-haspopup="listbox" aria-expanded={open}
        title={activeMode?.reason ? `Why: ${activeMode.reason}` : 'Response mode'}>
        <Sparkles size={13} className="text-accent-500" />
        <span className="max-w-[11rem] truncate">{label}</span>
        <ChevronDown size={13} className="text-faint" />
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 top-full z-20 mt-1.5 w-72 animate-fade-up rounded-2xl surface p-1.5 shadow-lg">
          {Object.entries(MODE_META).map(([id, m]) => (
            <li key={id}>
              <button role="option" aria-selected={value === id} onClick={() => { onChange(id); setOpen(false); }} className="flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left hover:bg-sunk">
                <span className="flex-1">
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-xs text-muted">{m.hint}</span>
                </span>
                {value === id && <Check size={15} className="mt-0.5 text-accent-600" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
