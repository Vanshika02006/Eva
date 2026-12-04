// Demo conversations live only in this browser (localStorage).
const KEY = 'eva-demo-v1';

export function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.chats)) return s;
  } catch { /* ignore */ }
  return { name: '', chats: [], activeId: null };
}

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or disabled */ }
}

export const newChat = (mode = 'auto') => ({ id: `c${Date.now().toString(36)}`, title: 'New conversation', mode, messages: [], createdAt: Date.now(), updatedAt: Date.now() });

export function titleFrom(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 42 ? `${t.slice(0, 40).trim()}…` : t || 'Conversation';
}
