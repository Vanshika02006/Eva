import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

export function Button({ variant = 'primary', size = 'md', loading, className = '', children, ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:opacity-50';
  const sizes = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-11 px-5 text-[15px]' };
  const variants = {
    primary: 'bg-accent-600 text-white hover:bg-accent-700',
    secondary: 'surface hover:bg-sunk',
    ghost: 'text-muted hover:bg-sunk hover:text-[var(--text)]',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({ label, className = '', children, ...props }) {
  return (
    <button aria-label={label} title={label} className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sunk hover:text-[var(--text)] ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, description, id }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-6 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-[var(--line)] transition-colors peer-checked:bg-accent-600 peer-focus-visible:ring-2 peer-focus-visible:ring-accent-500" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Input({ className = '', ...props }) {
  return <input className={`h-10 w-full rounded-xl border border-line bg-elev px-3 text-sm outline-none transition-shadow placeholder:text-faint focus:border-accent-400 focus:ring-2 focus:ring-accent-500/20 ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }) {
  return <textarea className={`w-full rounded-xl border border-line bg-elev px-3 py-2 text-sm outline-none transition-shadow placeholder:text-faint focus:border-accent-400 focus:ring-2 focus:ring-accent-500/20 ${className}`} {...props} />;
}

export function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input,button,textarea')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 animate-fade-in sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md animate-fade-up rounded-2xl surface p-6 shadow-xl">
        <h2 className="mb-3 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ className = '' }) {
  return <Loader2 className={`animate-spin text-faint ${className}`} size={20} />;
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className = '', children }) {
  return <section className={`rounded-2xl surface p-5 ${className}`}>{children}</section>;
}
