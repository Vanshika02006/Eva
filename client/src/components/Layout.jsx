import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar.jsx';

export default function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => setOpen(false), [location.pathname]);

  // Shortcuts: ⌘/Ctrl+K new chat, ⌘/Ctrl+Shift+F search conversations.
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); navigate('/'); setTimeout(() => document.querySelector('textarea[aria-label="Message"]')?.focus(), 50); }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setOpen(true); setTimeout(() => document.getElementById('chat-search')?.focus(), 50); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-72 shrink-0 border-r border-line bg-sunk/40 lg:block">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[85%] max-w-xs bg-app shadow-2xl animate-fade-up">
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <main className="relative flex min-w-0 flex-1 flex-col">
        <button onClick={() => setOpen(true)} className="absolute left-3 top-3 z-10 rounded-xl p-2 text-muted hover:bg-sunk lg:hidden" aria-label="Open menu">
          <Menu size={20} />
        </button>
        <Outlet context={{ openMenu: () => setOpen(true) }} />
      </main>
    </div>
  );
}
