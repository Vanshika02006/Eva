import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const ChatsContext = createContext(null);

export function ChatsProvider({ children }) {
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try { setChats((await api('/chats')).chats); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);

  const upsert = useCallback((chat) => setChats((list) => [chat, ...list.filter((c) => c.id !== chat.id)]), []);
  const patchLocal = useCallback((id, patch) => setChats((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c))), []);
  const remove = useCallback(async (id) => { await api(`/chats/${id}`, { method: 'DELETE' }); setChats((l) => l.filter((c) => c.id !== id)); }, []);
  const rename = useCallback(async (id, title) => { const { chat } = await api(`/chats/${id}`, { method: 'PATCH', body: { title } }); patchLocal(id, chat); }, [patchLocal]);
  const touch = useCallback((id) => setChats((list) => {
    const c = list.find((x) => x.id === id);
    return c ? [{ ...c, updated_at: new Date().toISOString() }, ...list.filter((x) => x.id !== id)] : list;
  }), []);

  return <ChatsContext.Provider value={{ chats, loading, refresh, upsert, patchLocal, remove, rename, touch }}>{children}</ChatsContext.Provider>;
}

export const useChats = () => useContext(ChatsContext);
