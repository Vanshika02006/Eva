import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, Input } from '../components/ui.jsx';
import Orb from '../components/Orb.jsx';
import Logo from '../components/Logo.jsx';

export default function AuthPage({ mode = 'login' }) {
  const { login, register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const isLogin = mode === 'login';

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Visual panel */}
      <aside className="relative hidden overflow-hidden bg-[#0f0d1a] text-white lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_30%_20%,#4b3a9e55,transparent),radial-gradient(50%_40%_at_80%_90%,#2b4fbf44,transparent)]" />
        <Orb className="absolute inset-0" particles mood={error ? 'disappointment' : focused ? 'happiness' : 'calm'} state={loading ? 'thinking' : focused ? 'listening' : 'idle'} />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Link to="/" className="inline-flex w-fit items-center gap-2 text-white"><Logo size={30} /></Link>
          <div className="max-w-sm">
            <p className="font-display text-3xl leading-snug">“It sounds small, but it noticed when I wasn't really okay.”</p>
            <p className="mt-3 text-sm text-white/60">Eva reads tone, adapts how it talks, and remembers only what you allow.</p>
          </div>
        </div>
      </aside>

      {/* Form */}
      <main className="relative flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-[var(--text)]"><ArrowLeft size={16} /> Home</Link>
          <span className="lg:hidden"><Logo size={26} /></span>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10 animate-fade-up">
          <h1 className="font-display text-4xl tracking-tight">{isLogin ? 'Welcome back' : 'Nice to meet you'}</h1>
          <p className="mt-2 text-muted">{isLogin ? 'Pick up where you left off.' : 'Create an account to start talking with Eva.'}</p>

          <form onSubmit={submit} className="mt-8 space-y-4" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
            {!isLogin && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">What should Eva call you?</span>
                <Input value={form.name} onChange={set('name')} autoComplete="given-name" required maxLength={60} placeholder="Your first name" />
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Email</span>
              <Input type="email" value={form.email} onChange={set('email')} autoComplete="email" required placeholder="you@example.com" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Password</span>
              <Input type="password" value={form.password} onChange={set('password')} autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? undefined : 8} />
              {!isLogin && <span className="mt-1 block text-xs text-faint">At least 8 characters.</span>}
            </label>
            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200" role="alert">{error}</p>}
            <Button type="submit" size="lg" loading={loading} className="w-full">{isLogin ? 'Sign in' : 'Create account'}</Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {isLogin ? 'New here?' : 'Already have an account?'}{' '}
            <Link to={isLogin ? '/signup' : '/login'} className="font-medium text-accent-600 hover:underline dark:text-accent-400">{isLogin ? 'Create an account' : 'Sign in'}</Link>
          </p>
        </div>
        <p className="text-center text-xs leading-relaxed text-faint">Eva is an AI companion, not a therapist or crisis service. If you're in danger, contact your local emergency number.</p>
      </main>
    </div>
  );
}
