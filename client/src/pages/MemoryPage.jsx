import { useEffect, useState } from 'react';
import { Check, Download, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Card, IconButton, Input, Modal, PageHeader, Spinner, Toggle } from '../components/ui.jsx';
import { downloadJSON } from '../lib/download.js';
import Reveal from '../components/Reveal.jsx';

const CAT_LABEL = { preference: 'Preferences', goal: 'Goals', project: 'Projects', person: 'People', event: 'Events', interest: 'Interests', fact: 'About you', emotional: 'Emotional context' };

export default function MemoryPage() {
  const { settings, update } = useSettings();
  const toast = useToast();
  const [memories, setMemories] = useState(null);
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ content: '', category: 'fact' });
  const [confirmAll, setConfirmAll] = useState(false);

  const load = () => api('/memories').then((d) => { setMemories(d.memories); setCategories(d.categories); }).catch((e) => toast(e.message, { tone: 'error' }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); await load(); } catch (e) { toast(e.message, { tone: 'error' }); } };

  const pending = memories?.filter((m) => m.status === 'pending') || [];
  const active = memories?.filter((m) => m.status === 'active') || [];
  const grouped = categories.map((c) => [c, active.filter((m) => m.category === c)]).filter(([, l]) => l.length);

  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-14 sm:px-6 lg:pt-10">
        <PageHeader
          title="Memory"
          subtitle="What Eva remembers about you between conversations. You're in control of all of it."
          actions={<>
            <Button variant="secondary" size="sm" onClick={() => downloadJSON('/api/memories/export', 'eva-export.json').catch((e) => toast(e.message, { tone: 'error' }))}><Download size={15} /> Export all data</Button>
            <Button size="sm" onClick={() => setAdding(true)}><Plus size={15} /> Add</Button>
          </>}
        />

        <Card className="mb-6">
          <Toggle id="mem" checked={settings.memoryEnabled} onChange={(v) => update({ memoryEnabled: v }).catch((e) => toast(e.message, { tone: 'error' }))}
            label="Remember things across conversations"
            description={settings.memoryEnabled ? 'Eva saves useful details (goals, preferences, people) and recalls them when relevant. Anything personal or sensitive is only saved if you approve it.' : 'Memory is off. Eva won\'t save or use memories. Existing ones are kept until you delete them.'} />
        </Card>

        {memories === null ? <div className="flex justify-center py-10"><Spinner /></div> : (
          <>
            {pending.length > 0 && (
              <section className="mb-8">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-accent-600" /> Waiting for your OK</h2>
                <p className="mb-3 text-sm text-muted">These seem personal or sensitive, so Eva won't use them unless you say yes.</p>
                <div className="space-y-2">
                  {pending.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-3 dark:border-accent-700/40 dark:bg-accent-700/10">
                      <span className="min-w-0 flex-1 text-sm">{m.content}</span>
                      <Button size="sm" onClick={() => act(() => api(`/memories/${m.id}/approve`, { method: 'POST' }), 'Saved.')}><Check size={14} /> Remember</Button>
                      <Button size="sm" variant="ghost" onClick={() => act(() => api(`/memories/${m.id}`, { method: 'DELETE' }), 'Discarded.')}>Discard</Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {active.length === 0 && pending.length === 0 && (
              <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
                <p className="font-medium">Nothing remembered yet</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">As you talk, Eva will pick up things worth remembering, like your goals or how you like feedback. You can also add them yourself.</p>
              </div>
            )}

            {active.length > 0 && <p className="mb-4 text-sm text-muted">{active.length} {active.length === 1 ? 'memory' : 'memories'} across {grouped.length} {grouped.length === 1 ? 'category' : 'categories'}</p>}
            {grouped.map(([cat, list], gi) => (
              <Reveal as="section" key={cat} delay={Math.min(gi, 4) * 60} className="mb-7">
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">{CAT_LABEL[cat] || cat}</h2>
                <ul className="divide-y divide-[var(--line)] rounded-2xl surface">
                  {list.map((m) => (
                    <li key={m.id} className="group flex items-center gap-3 px-4 py-3">
                      {editing?.id === m.id ? (
                        <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); act(() => api(`/memories/${m.id}`, { method: 'PATCH', body: { content: editing.content } }), 'Updated.'); setEditing(null); }}>
                          <Input autoFocus value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} maxLength={300} />
                          <IconButton label="Save" type="submit"><Check size={16} /></IconButton>
                          <IconButton label="Cancel" type="button" onClick={() => setEditing(null)}><X size={16} /></IconButton>
                        </form>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 text-sm">{m.content}{m.sensitive ? <span className="ml-2 rounded-full bg-sunk px-2 py-0.5 text-[10px] text-faint">sensitive</span> : null}</span>
                          <span className="flex opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                            <IconButton label="Edit" onClick={() => setEditing({ id: m.id, content: m.content })}><Pencil size={14} /></IconButton>
                            <IconButton label="Forget" onClick={() => act(() => api(`/memories/${m.id}`, { method: 'DELETE' }), 'Forgotten.')}><Trash2 size={14} /></IconButton>
                          </span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </Reveal>
            ))}

            {(active.length > 0 || pending.length > 0) && (
              <div className="mt-10 border-t border-line pt-6">
                <Button variant="ghost" size="sm" className="text-red-600" onClick={() => setConfirmAll(true)}><Trash2 size={14} /> Forget everything</Button>
              </div>
            )}
          </>
        )}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add a memory">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => api('/memories', { method: 'POST', body: draft }), 'Saved.'); setAdding(false); setDraft({ content: '', category: 'fact' }); }}>
          <Input placeholder="e.g. Prefers honest feedback over reassurance" value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} maxLength={300} required minLength={2} />
          <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="h-10 w-full rounded-xl border border-line bg-elev px-3 text-sm">
            {categories.map((c) => <option key={c} value={c}>{CAT_LABEL[c] || c}</option>)}
          </select>
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>
      <Modal open={confirmAll} onClose={() => setConfirmAll(false)} title="Forget everything?">
        <p className="text-sm text-muted">All {memories?.length} memories will be permanently deleted. Your conversations stay.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirmAll(false)}>Cancel</Button>
          <Button variant="danger" onClick={() => { act(() => api('/memories', { method: 'DELETE' }), 'All memories deleted.'); setConfirmAll(false); }}>Delete all</Button></div>
      </Modal>
    </div>
  );
}
