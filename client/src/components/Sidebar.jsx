import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { Brain, LogOut, MessageSquarePlus, MoreHorizontal, Pencil, Search, Settings, Sprout, Trash2, Wind, X } from 'lucide-react';
import Logo from './Logo.jsx';
import { useChats } from '../context/ChatsContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from './Toast.jsx';
import { Modal, Button, Input } from './ui.jsx';

function groupByDate(chats) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups = { Today: [], Yesterday: [], 'Previous 7 days': [], Older: [] };
  for (const c of chats) {
    const t = new Date(`${c.updated_at.replace(' ', 'T')}${c.updated_at.endsWith('Z') ? '' : 'Z'}`).getTime();
    if (t >= startOfDay) groups.Today.push(c);
    else if (t >= startOfDay - 864e5) groups.Yesterday.push(c);
    else if (t >= startOfDay - 7 * 864e5) groups['Previous 7 days'].push(c);
    else groups.Older.push(c);
  }
  return Object.entries(groups).filter(([, list]) => list.length);
}

export default function Sidebar({ onNavigate }) {
  const { chats, remove, rename } = useChats();
  const { user, logout } = useAuth();
  const { chatId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const filtered = useMemo(() => (query ? chats.filter((c) => c.title.toLowerCase().includes(query.toLowerCase())) : chats), [chats, query]);
  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  const go = (to) => { navigate(to); onNavigate?.(); };

  async function confirmDelete() {
    try {
      await remove(deleting.id);
      if (String(deleting.id) === chatId) go('/');
      setDeleting(null);
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  async function confirmRename(e) {
    e.preventDefault();
    try { await rename(renaming.id, renaming.title); setRenaming(null); } catch (err) { toast(err.message, { tone: 'error' }); }
  }

  const navCls = ({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${isActive ? 'bg-sunk font-medium' : 'text-muted hover:bg-sunk hover:text-[var(--text)]'}`;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <button onClick={() => go('/')} className="flex items-center gap-2" aria-label="Eva home">
          <Logo size={28} />
        </button>
        {onNavigate && <button onClick={onNavigate} className="rounded-lg p-1.5 text-muted hover:bg-sunk lg:hidden" aria-label="Close menu"><X size={18} /></button>}
      </div>

      <div className="space-y-1 px-3 py-2">
        <button onClick={() => go('/')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-sunk">
          <MessageSquarePlus size={17} className="text-accent-600 dark:text-accent-400" /> <span className="flex-1 text-left">New conversation</span>
          <kbd className="hidden rounded-md border border-line px-1.5 text-[10px] font-normal text-faint lg:inline">{navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <NavLink to="/memory" className={navCls} onClick={onNavigate}><Brain size={17} /> Memory</NavLink>
        <NavLink to="/growth" className={navCls} onClick={onNavigate}><Sprout size={17} /> Growth</NavLink>
        <NavLink to="/calm" className={navCls} onClick={onNavigate}><Wind size={17} /> Calm</NavLink>
      </div>

      <div className="px-3 pb-2 pt-1">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input id="chat-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations"
            className="h-9 w-full rounded-xl bg-sunk pl-9 pr-3 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-accent-500/20" />
        </div>
      </div>

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-3" aria-label="Conversations">
        {groups.length === 0 && <p className="px-3 py-6 text-center text-sm text-faint">{query ? 'No matches' : 'Your conversations will appear here'}</p>}
        {groups.map(([label, list]) => (
          <div key={label} className="mt-3">
            <h3 className="px-3 pb-1 text-xs font-medium text-faint">{label}</h3>
            {list.map((c) => (
              <div key={c.id} className="group relative">
                <NavLink to={`/c/${c.id}`} onClick={onNavigate}
                  className={({ isActive }) => `block truncate rounded-xl py-2 pl-3 pr-9 text-sm transition-colors ${isActive ? 'bg-sunk font-medium' : 'text-muted hover:bg-sunk hover:text-[var(--text)]'}`}>
                  {c.title}
                </NavLink>
                <button onClick={() => setMenuFor(menuFor === c.id ? null : c.id)} aria-label={`Options for ${c.title}`}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-faint hover:text-[var(--text)] ${menuFor === c.id ? 'opacity-100' : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100'}`}>
                  <MoreHorizontal size={16} />
                </button>
                {menuFor === c.id && (
                  <div className="absolute right-1 top-full z-20 w-36 animate-fade-up rounded-xl surface p-1 shadow-lg" onMouseLeave={() => setMenuFor(null)}>
                    <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm hover:bg-sunk" onClick={() => { setRenaming({ id: c.id, title: c.title }); setMenuFor(null); }}><Pencil size={14} /> Rename</button>
                    <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-red-600 hover:bg-sunk" onClick={() => { setDeleting(c); setMenuFor(null); }}><Trash2 size={14} /> Delete</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2">
          <NavLink to="/settings" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-sunk">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-100 text-sm font-semibold text-accent-700 dark:bg-accent-700/30 dark:text-accent-200">{user?.name?.[0]?.toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user?.name}</span>
              <span className="block truncate text-xs text-faint">{user?.email}</span>
            </span>
            <Settings size={16} className="shrink-0 text-faint" />
          </NavLink>
          <button onClick={logout} className="rounded-lg p-2 text-faint hover:bg-sunk hover:text-[var(--text)]" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
        </div>
      </div>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename conversation">
        <form onSubmit={confirmRename} className="space-y-4">
          <Input value={renaming?.title || ''} onChange={(e) => setRenaming((r) => ({ ...r, title: e.target.value }))} maxLength={80} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setRenaming(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete conversation?">
        <p className="text-sm text-muted">“{deleting?.title}” will be permanently deleted. Memories Eva saved from it are kept. You can remove those on the Memory page.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button><Button variant="danger" onClick={confirmDelete}>Delete</Button></div>
      </Modal>
    </div>
  );
}
