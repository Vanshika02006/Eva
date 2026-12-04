import { useEffect, useState } from 'react';
import { Download, Monitor, Moon, Sun } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Card, Input, Modal, PageHeader, Toggle } from '../components/ui.jsx';
import { downloadJSON } from '../lib/download.js';
import Reveal from '../components/Reveal.jsx';
import { Keyboard } from 'lucide-react';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { settings, update } = useSettings();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [health, setHealth] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => { api('/health').then(setHealth).catch(() => setHealth({ ok: false })); }, []);
  const set = (patch) => update(patch).catch((e) => toast(e.message, { tone: 'error' }));

  async function saveName(e) {
    e.preventDefault();
    try { setUser((await api('/auth/me', { method: 'PATCH', body: { name } })).user); toast('Saved.'); } catch (err) { toast(err.message, { tone: 'error' }); }
  }

  async function deleteAccount(e) {
    e.preventDefault();
    try { await api('/auth/me', { method: 'DELETE', body: { password } }); setUser(null); } catch (err) { toast(err.message, { tone: 'error' }); }
  }

  const speechSupported = 'speechSynthesis' in window;
  const recognitionSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 px-4 pb-16 pt-14 sm:px-6 lg:pt-10">
        <PageHeader title="Settings" />

        <Reveal><Card>
          <h2 className="mb-3 font-semibold">Profile</h2>
          <form onSubmit={saveName} className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Name" />
            <Button type="submit" variant="secondary" disabled={!name.trim() || name === user.name}>Save</Button>
          </form>
          <p className="mt-2 text-xs text-faint">Signed in as {user.email}</p>
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="mb-3 font-semibold">Appearance</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
            {[['light', Sun, 'Light'], ['dark', Moon, 'Dark'], ['system', Monitor, 'System']].map(([id, Icon, label]) => (
              <button key={id} role="radio" aria-checked={settings.theme === id} onClick={() => set({ theme: id })}
                className={`flex flex-col items-center gap-2 rounded-xl border py-3 text-sm transition-colors ${settings.theme === id ? 'border-accent-500 bg-accent-50 font-medium dark:bg-accent-700/15' : 'border-line hover:bg-sunk'}`}>
                <Icon size={18} /> {label}
              </button>
            ))}
          </div>
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="font-semibold">Conversation</h2>
          <div className="divide-y divide-[var(--line)]">
            <Toggle id="ei" checked={settings.emotionIndicators} onChange={(v) => set({ emotionIndicators: v })}
              label="Show emotion indicators" description="A small label under your messages showing how Eva read the tone. Click it to correct Eva." />
            <Toggle id="speak" checked={settings.speakResponses} onChange={(v) => set({ speakResponses: v })}
              label="Read replies aloud" description={speechSupported ? 'Eva speaks each reply using your device\'s voice.' : 'Not supported in this browser.'} />
          </div>
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="font-semibold">Voice</h2>
          <Toggle id="va" checked={settings.voiceAnalysis} onChange={(v) => set({ voiceAnalysis: v })}
            label="Let Eva notice how I speak"
            description="When you use the microphone, Eva can consider your speaking pace and pauses (not your voice recording) as an extra emotional cue. Only those numbers are sent. Off by default." />
          {!recognitionSupported && <p className="pb-2 text-xs text-amber-700 dark:text-amber-400">Voice input isn't available in this browser. Chrome, Edge and Safari support it.</p>}
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="mb-1 font-semibold">Privacy & data</h2>
          <p className="mb-4 text-sm text-muted">Memory settings live on the Memory page. You can download everything Eva has stored about you, or delete it all.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => downloadJSON('/api/memories/export', 'eva-export.json').catch((e) => toast(e.message, { tone: 'error' }))}><Download size={15} /> Export my data</Button>
            <Button variant="ghost" size="sm" className="text-red-600" onClick={() => setDeleting(true)}>Delete account</Button>
          </div>
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Keyboard size={18} /> Keyboard shortcuts</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {[['⌘/Ctrl K', 'New conversation'], ['⌘/Ctrl ⇧ F', 'Search conversations'], ['Enter', 'Send'], ['⇧ Enter', 'New line'], ['Esc', 'Stop generating']].map(([k, v]) => (
              <div key={k} className="contents"><dt><kbd className="rounded-md border border-line bg-sunk px-1.5 py-0.5 text-xs">{k}</kbd></dt><dd className="text-muted">{v}</dd></div>
            ))}
          </dl>
        </Card></Reveal>

        <Reveal><Card>
          <h2 className="mb-2 font-semibold">About Eva</h2>
          <p className="text-sm leading-relaxed text-muted">
            Eva is an AI companion. It reads emotional cues in what you write to adapt its tone, but those readings are guesses, not diagnoses, and Eva is not a therapist.
            If you're struggling, a trusted person or a professional can offer things Eva can't. In an emergency, contact your local emergency number or find a helpline at{' '}
            <a href="https://findahelpline.com" target="_blank" rel="noreferrer" className="text-accent-600 underline underline-offset-2 dark:text-accent-400">findahelpline.com</a>.
          </p>
          {health && (
            <p className="mt-3 text-xs text-faint">
              AI provider: {health.llmConfigured ? `connected · ${health.model}` : 'not configured (set OPENAI_API_KEY on the server)'}
            </p>
          )}
        </Card></Reveal>
      </div>

      <Modal open={deleting} onClose={() => setDeleting(false)} title="Delete your account?">
        <form onSubmit={deleteAccount} className="space-y-4">
          <p className="text-sm text-muted">This permanently deletes your account, conversations, memories, patterns, goals and journal. It can't be undone.</p>
          <Input type="password" placeholder="Confirm your password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setDeleting(false)}>Cancel</Button><Button type="submit" variant="danger">Delete everything</Button></div>
        </form>
      </Modal>
    </div>
  );
}
