import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, Input } from '../components/ui.jsx';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-10 text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-accent-400 to-accent-700 shadow-lg shadow-accent-500/20">
            <div className="h-4 w-4 rounded-full bg-white/90" />
          </div>
          <h1 className="font-display text-4xl tracking-tight">Eva</h1>
          <p className="mt-2 text-muted">Someone to think things through with.</p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">What should Eva call you?</span>
              <Input value={form.name} onChange={set('name')} autoComplete="given-name" required maxLength={60} />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Email</span>
            <Input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Password</span>
            <Input type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : undefined} />
            {mode === 'register' && <span className="mt-1 block text-xs text-faint">At least 8 characters.</span>}
          </label>
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200" role="alert">{error}</p>}
          <Button type="submit" size="lg" loading={loading} className="w-full">{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
          <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }} className="font-medium text-accent-600 hover:underline dark:text-accent-400">
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
        <p className="mt-10 text-center text-xs leading-relaxed text-faint">
          Eva is an AI companion, not a therapist or crisis service. If you're in danger, contact your local emergency number.
        </p>
      </div>
    </div>
  );
}
