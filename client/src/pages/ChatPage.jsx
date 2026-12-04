import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowDown, Brain, Download, RefreshCw, Wind } from 'lucide-react';
import Orb from '../components/Orb.jsx';
import { MODE_META } from '../lib/emotions.js';
import { api, stream } from '../api/client.js';
import { useChats } from '../context/ChatsContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useToast } from '../components/Toast.jsx';
import Message, { TypingIndicator } from '../components/Message.jsx';
import Composer from '../components/Composer.jsx';
import ModePicker from '../components/ModePicker.jsx';
import Greeting from '../components/Greeting.jsx';
import { IconButton, Spinner } from '../components/ui.jsx';
import { useSpeechOutput } from '../hooks/useSpeech.js';

export default function ChatPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { upsert, patchLocal, touch } = useChats();
  const { settings } = useSettings();
  const toast = useToast();
  const speech = useSpeechOutput();

  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [liveMode, setLiveMode] = useState(null);
  const [draftMode, setDraftMode] = useState('auto');
  const [pendingMemories, setPendingMemories] = useState([]);
  const [showJump, setShowJump] = useState(false);
  const [listening, setListening] = useState(false);

  const createdRef = useRef(null);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const stickRef = useRef(true);
  const tokenBuf = useRef('');
  const rafRef = useRef(0);

  // Load conversation when the route changes (but not for the one we just created mid-stream).
  useEffect(() => {
    setError(null);
    setPendingMemories([]);
    if (!chatId) {
      abortRef.current?.abort();
      setChat(null); setMessages([]); setLiveMode(null); setNotFound(false);
      return;
    }
    if (String(createdRef.current) === chatId) { createdRef.current = null; return; }
    abortRef.current?.abort();
    let cancelled = false;
    setLoading(true); setNotFound(false); setLiveMode(null);
    api(`/chats/${chatId}`)
      .then((d) => { if (!cancelled) { setChat(d.chat); setMessages(d.messages); stickRef.current = true; } })
      .catch((e) => { if (!cancelled) { if (e.status === 404) setNotFound(true); else setError(e.message); } })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [chatId]);

  // Auto-scroll while the user is at the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);
  const onScroll = () => {
    const el = scrollRef.current;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setShowJump(!stickRef.current);
  };
  const jumpToLatest = () => { const el = scrollRef.current; stickRef.current = true; setShowJump(false); el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); };

  // Esc stops generation.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && abortRef.current) abortRef.current.abort(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function exportChat() {
    const lines = [`# ${chat?.title || 'Conversation with Eva'}`, '', `_Exported ${new Date().toLocaleString()}_`, ''];
    for (const m of messages) {
      if (typeof m.id !== 'number') continue;
      lines.push(`**${m.role === 'user' ? 'You' : 'Eva'}**${m.role === 'assistant' && m.mode ? ` · ${MODE_META[m.mode]?.label}` : ''}`, '', m.content, '');
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown' }));
    a.download = `${(chat?.title || 'eva-conversation').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'eva-conversation'}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  useEffect(() => () => abortRef.current?.abort(), []);

  const flushTokens = useCallback(() => {
    rafRef.current = 0;
    const chunk = tokenBuf.current;
    tokenBuf.current = '';
    if (chunk) setMessages((m) => m.map((x) => (x.id === 'tmp-a' ? { ...x, content: x.content + chunk } : x)));
  }, []);

  const runStream = useCallback(async (path, body, activeChat) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    stickRef.current = true;
    let finished = false;
    try {
      await stream(path, { ...body, localHour: new Date().getHours() }, {
        meta: (d) => {
          setLiveMode(d.mode);
          setMessages((m) => m.map((x) => {
            if (x.id === 'tmp-u' || x.id === d.userMessageId) return { ...x, id: d.userMessageId, emotion: d.emotion ?? x.emotion };
            if (x.id === 'tmp-a') return { ...x, safety: d.safety };
            return x;
          }));
        },
        token: (d) => {
          tokenBuf.current += d.t;
          if (!rafRef.current) rafRef.current = requestAnimationFrame(flushTokens);
        },
        done: (d) => {
          cancelAnimationFrame(rafRef.current); rafRef.current = 0; tokenBuf.current = '';
          finished = true;
          setMessages((m) => m.map((x) => (x.id === 'tmp-a' ? { ...d.assistantMessage, safety: d.assistantMessage.safety ?? x.safety } : x)));
          setBusy(false);
          touch(activeChat.id);
          if (settings.speakResponses) speech.speak(d.assistantMessage.id, d.assistantMessage.content);
        },
        title: (d) => { patchLocal(activeChat.id, { title: d.title }); setChat((c) => (c ? { ...c, title: d.title } : c)); },
        memory: (d) => {
          if (d.added?.length) toast(`Eva will remember: ${d.added.map((m) => m.content).join('; ')}`);
          if (d.pending?.length) setPendingMemories((p) => [...p, ...d.pending]);
        },
      }, controller.signal);
    } catch (e) {
      cancelAnimationFrame(rafRef.current); rafRef.current = 0;
      if (e.name === 'AbortError') {
        // Keep whatever streamed so far; the server saved it too.
        const partial = tokenBuf.current; tokenBuf.current = '';
        setMessages((m) => m.flatMap((x) => (x.id === 'tmp-a' ? (x.content + partial ? [{ ...x, content: x.content + partial, id: 'stopped', stopped: true }] : []) : [x])));
      } else {
        setMessages((m) => m.filter((x) => x.id !== 'tmp-a'));
        setError(e.message);
      }
    } finally {
      if (!finished) setBusy(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [flushTokens, patchLocal, touch, toast, settings.speakResponses, speech]);

  async function send({ content, attachment, voice }) {
    let activeChat = chat;
    if (!activeChat) {
      try {
        const { chat: created } = await api('/chats', { method: 'POST', body: { mode: draftMode } });
        activeChat = created;
        createdRef.current = created.id;
        setChat(created);
        upsert(created);
        navigate(`/c/${created.id}`, { replace: true });
      } catch (e) { toast(e.message, { tone: 'error' }); return; }
    }
    const display = attachment ? `${content}\n\n📎 ${attachment.name}` : content;
    setMessages((m) => [...m.filter((x) => x.id !== 'stopped' || x.content), { id: 'tmp-u', role: 'user', content: display }, { id: 'tmp-a', role: 'assistant', content: '' }]);
    await runStream(`/chats/${activeChat.id}/messages`, { content, attachment: attachment || undefined, voice: voice || undefined }, activeChat);
    if (attachment) {
      // Re-sync so the stored message (with file contents) replaces the local preview.
      api(`/chats/${activeChat.id}`).then((d) => setMessages(d.messages)).catch(() => {});
    }
  }

  async function regenerate() {
    if (!chat || busy) return;
    speech.stop();
    setMessages((m) => {
      const lastIdx = m.length - 1;
      const trimmed = m[lastIdx]?.role === 'assistant' ? m.slice(0, lastIdx) : m;
      return [...trimmed, { id: 'tmp-a', role: 'assistant', content: '' }];
    });
    await runStream(`/chats/${chat.id}/regenerate`, {}, chat);
    // Pick up server-side ids for anything that was stopped mid-way.
    api(`/chats/${chat.id}`).then((d) => setMessages(d.messages)).catch(() => {});
  }

  async function changeMode(mode) {
    if (!chat) { setDraftMode(mode); return; }
    setChat((c) => ({ ...c, mode }));
    try { await api(`/chats/${chat.id}`, { method: 'PATCH', body: { mode } }); patchLocal(chat.id, { mode }); }
    catch (e) { toast(e.message, { tone: 'error' }); }
  }

  async function resolveMemory(mem, keep) {
    setPendingMemories((p) => p.filter((x) => x.id !== mem.id));
    try {
      if (keep) await api(`/memories/${mem.id}/approve`, { method: 'POST' });
      else await api(`/memories/${mem.id}`, { method: 'DELETE' });
      toast(keep ? 'Saved to memory.' : 'Okay, not saved.');
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  const onEmotionChange = useCallback((id, emotion) => setMessages((m) => m.map((x) => (x.id === id ? { ...x, emotion } : x))), []);

  const lastAssistantIdx = messages.findLastIndex((m) => m.role === 'assistant');
  const showTyping = busy && messages.at(-1)?.id === 'tmp-a' && !messages.at(-1).content;
  const empty = !chatId && messages.length === 0;
  const lastUser = messages.findLast((m) => m.role === 'user');
  const lastEmotion = lastUser?.emotion;
  const headerMood = lastEmotion && lastEmotion.primary !== 'neutral' ? lastEmotion.primary : 'calm';
  const streamingText = busy && messages.at(-1)?.id === 'tmp-a' && messages.at(-1).content;
  const orbState = listening ? 'listening' : busy ? (streamingText ? 'speaking' : 'thinking') : speech.speakingId ? 'speaking' : 'idle';
  const suggestCalm = !busy && lastEmotion && ['anxiety', 'fear', 'exhaustion', 'anger', 'frustration'].includes(lastEmotion.primary) && lastEmotion.intensity >= 0.5 && messages.at(-1)?.role === 'assistant';

  if (notFound) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted">That conversation doesn't exist or was deleted.</p>
        <button onClick={() => navigate('/')} className="text-sm font-medium text-accent-600 hover:underline">Start a new one</button>
      </div>
    );
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 pl-14 pr-3 lg:pl-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {!empty && <Orb className="-my-2 h-11 w-11 shrink-0" mood={headerMood} state={orbState} interactive={false} label={`Eva is ${orbState === 'idle' ? 'here' : orbState}`} />}
          <h1 className="min-w-0 truncate text-sm font-medium text-muted">{chat?.title && chat.title !== 'New conversation' ? chat.title : ''}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {chat && messages.length > 0 && <IconButton label="Export conversation (Markdown)" onClick={exportChat}><Download size={16} /></IconButton>}
          <ModePicker value={chat?.mode ?? draftMode} activeMode={liveMode} onChange={changeMode} />
        </div>
      </header>

      <div ref={scrollRef} onScroll={onScroll} className="scrollbar-thin flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6">
          {loading && <div className="flex justify-center py-20"><Spinner /></div>}
          {empty && <Greeting onPick={(text) => send({ content: text })} thinking={listening} />}
          {!loading && (
            <div className="space-y-6 pt-2">
              {messages.map((m, i) => (
                (m.id === 'tmp-a' && !m.content && !m.safety) ? null : (
                  <Message key={m.id} message={m} showEmotion={settings.emotionIndicators} isLast={i === lastAssistantIdx && !busy}
                    streaming={busy && m.id === 'tmp-a'} onRegenerate={regenerate} onEmotionChange={onEmotionChange} speech={speech} />
                )
              ))}
              {suggestCalm && (
                <Link to="/calm" className="ml-10 flex w-fit animate-fade-up items-center gap-3 rounded-2xl border border-line bg-elev px-4 py-3 text-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300"><Wind size={16} /></span>
                  <span><span className="block font-medium">Want to slow down for a minute?</span><span className="block text-xs text-muted">Try a guided breathing exercise</span></span>
                </Link>
              )}
              {showTyping && <TypingIndicator label={liveMode && liveMode.auto && liveMode.id !== 'listening' ? `${liveMode.reason}` : null} />}
              {error && (
                <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100" role="alert">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <p>{error}</p>
                    {chat && messages.some((m) => m.role === 'user') && (
                      <button onClick={regenerate} className="mt-2 inline-flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"><RefreshCw size={14} /> Try again</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-1 sm:px-6">
        <div className="relative mx-auto w-full max-w-3xl">
          {showJump && (
            <button onClick={jumpToLatest} className="absolute -top-12 left-1/2 flex h-9 w-9 -translate-x-1/2 animate-fade-up items-center justify-center rounded-full surface shadow-md hover:bg-sunk" aria-label="Jump to latest message"><ArrowDown size={16} /></button>
          )}
          {pendingMemories.map((mem) => (
            <div key={mem.id} className="mb-2 flex animate-fade-up flex-wrap items-center gap-3 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-2.5 text-sm dark:border-accent-700/40 dark:bg-accent-700/10">
              <Brain size={16} className="shrink-0 text-accent-600 dark:text-accent-400" />
              <span className="min-w-0 flex-1"><span className="text-muted">This seems personal. Remember it? </span>“{mem.content}”</span>
              <span className="flex gap-1.5">
                <button onClick={() => resolveMemory(mem, true)} className="rounded-lg bg-accent-600 px-3 py-1 text-xs font-medium text-white hover:bg-accent-700">Remember</button>
                <button onClick={() => resolveMemory(mem, false)} className="rounded-lg px-3 py-1 text-xs font-medium text-muted hover:bg-sunk">Don't</button>
              </span>
            </div>
          ))}
          <Composer onSend={send} onStop={() => abortRef.current?.abort()} busy={busy} disabled={loading} autoFocus onListening={setListening} />
          <p className="mt-2 text-center text-[11px] text-faint">Eva is an AI. It can misread feelings and make mistakes, and it isn't a substitute for professional care.</p>
        </div>
      </div>
    </>
  );
}
