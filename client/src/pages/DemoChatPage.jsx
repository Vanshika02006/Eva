// Public, serverless chat: Eva runs entirely in the visitor's browser (WebLLM + WebGPU).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowDown, Cpu, Download, Lock, Menu, MessageSquarePlus, Trash2, X } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import Orb from '../components/Orb.jsx';
import Message, { TypingIndicator } from '../components/Message.jsx';
import Composer from '../components/Composer.jsx';
import ModePicker from '../components/ModePicker.jsx';
import { Button, IconButton, Input } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import { useSpeechOutput } from '../hooks/useSpeech.js';
import { MODE_META } from '../lib/emotions.js';
import { REPO_URL } from '../lib/site.js';
import { checkSupport, isModelCached, loadEngine, streamReply, MODEL_LABEL, MODEL_SIZE } from '../demo/engine.js';
import { analyzeTurn, chooseMode, buildPrompt, URGENT_SAFETY_REPLY } from '../demo/brain.js';
import { loadState, saveState, newChat, titleFrom } from '../demo/store.js';

const STARTERS = ['I just need to vent for a bit', 'Help me think through a decision', "I'm feeling overwhelmed with everything", "Explain something to me like I'm new to it"];

function partOfDay(h) {
  if (h < 5 || h >= 22) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Model download / start screen. */
function EngineGate({ status, progress, error, onStart, name, setName }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10 text-center">
      <Orb className="-my-4 h-56 w-56" mood={status === 'error' ? 'disappointment' : 'calm'} state={status === 'loading' ? 'thinking' : 'idle'} />
      <h2 className="relative font-display text-3xl tracking-tight sm:text-4xl">{status === 'loading' ? 'Waking Eva up…' : 'Talk to Eva, right here'}</h2>
      {status === 'unsupported' || status === 'error' ? (
        <div className="mt-5 max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100" role="alert">
          <p className="flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>
          <p className="mt-2 opacity-80">You can also <a className="underline underline-offset-2" href={REPO_URL} target="_blank" rel="noreferrer">run the full Eva app</a> on your own computer.</p>
          {status === 'error' && <Button size="sm" className="mt-3" onClick={onStart}>Try again</Button>}
        </div>
      ) : status === 'loading' ? (
        <div className="mt-6 w-full max-w-sm" aria-live="polite">
          <div className="h-2 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full bg-gradient-to-r from-accent-400 to-accent-700 transition-[width] duration-300" style={{ width: `${Math.max(3, Math.round(progress.progress * 100))}%` }} /></div>
          <p className="mt-2 text-xs tabular-nums text-muted">{Math.round(progress.progress * 100)}%</p>
          <p className="mt-1 line-clamp-2 text-xs text-faint">{progress.text}</p>
          <p className="mt-4 text-xs text-faint">The first time takes a few minutes. After that, Eva starts in seconds.</p>
        </div>
      ) : (
        <>
          <p className="mx-auto mt-3 max-w-md text-muted">Eva runs <strong className="font-medium text-[var(--text)]">entirely in your browser</strong>. No account, no server, and your messages never leave this device.</p>
          <div className="mt-6 w-full max-w-sm space-y-3 text-left">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">What should Eva call you? <span className="font-normal text-faint">(optional)</span></span>
              <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="Your first name" onKeyDown={(e) => e.key === 'Enter' && onStart()} />
            </label>
            <Button size="lg" className="w-full" onClick={onStart}><Download size={17} /> Start Eva</Button>
            <ul className="space-y-1.5 pt-1 text-xs text-muted">
              <li className="flex items-center gap-2"><Download size={13} className="shrink-0" /> One-time download of {MODEL_LABEL} ({MODEL_SIZE}), cached afterwards</li>
              <li className="flex items-center gap-2"><Cpu size={13} className="shrink-0" /> Needs a WebGPU browser: Chrome or Edge on a computer works best</li>
              <li className="flex items-center gap-2"><Lock size={13} className="shrink-0" /> Chats are saved only in this browser. Clear them anytime.</li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default function DemoChatPage() {
  const toast = useToast();
  const speech = useSpeechOutput();
  const [state, setState] = useState(loadState);
  const [status, setStatus] = useState('checking'); // checking | idle | loading | ready | unsupported | error
  const [progress, setProgress] = useState({ progress: 0, text: '' });
  const [engineError, setEngineError] = useState('');
  const [busy, setBusy] = useState(false);
  const [liveMode, setLiveMode] = useState(null);
  const [listening, setListening] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const [draftMode, setDraftMode] = useState('auto');
  const [speakEnabled, setSpeakEnabled] = useState(false);
  const engineRef = useRef(null);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const stick = useRef(true);

  useEffect(() => { saveState(state); }, [state]);

  const chat = useMemo(() => state.chats.find((c) => c.id === state.activeId) || null, [state]);
  const messages = chat?.messages || [];

  const start = useCallback(async () => {
    setStatus('loading');
    setEngineError('');
    try {
      engineRef.current = await loadEngine(setProgress);
      setStatus('ready');
    } catch (e) {
      setEngineError(e?.message || 'Eva could not start on this device.');
      setStatus('error');
    }
  }, []);

  // On arrival: check support, and auto-start if the model is already cached.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const support = await checkSupport();
      if (cancelled) return;
      if (!support.ok) { setEngineError(support.reason); setStatus('unsupported'); return; }
      if (await isModelCached()) start();
      else if (!cancelled) setStatus('idle');
    })();
    return () => { cancelled = true; };
  }, [start]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const updateChat = useCallback((id, fn) => setState((s) => ({ ...s, chats: s.chats.map((c) => (c.id === id ? { ...fn(c), updatedAt: Date.now() } : c)) })), []);
  const setMessages = useCallback((id, fn) => updateChat(id, (c) => ({ ...c, messages: fn(c.messages) })), [updateChat]);

  async function respond(chatObj, history, userMsg) {
    const mode = chooseMode(chatObj.mode, userMsg.emotion, userMsg.safety);
    setLiveMode(mode);
    const assistantId = Date.now() + 1;
    setMessages(chatObj.id, (m) => [...m, { id: 'tmp-a', role: 'assistant', content: '', safety: userMsg.safety.flagged ? userMsg.safety : null }]);
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    stick.current = true;
    let text = '';
    let buf = '';
    let raf = 0;
    const flush = () => { raf = 0; const chunk = buf; buf = ''; if (chunk) setMessages(chatObj.id, (m) => m.map((x) => (x.id === 'tmp-a' ? { ...x, content: x.content + chunk } : x))); };
    try {
      if (userMsg.safety.flagged && userMsg.safety.level === 'urgent') {
        await new Promise((r) => setTimeout(r, 600));
        text = URGENT_SAFETY_REPLY;
      } else {
      const prompt = buildPrompt({ name: state.name, mode, emotion: userMsg.emotion, safety: userMsg.safety, history: [...history, userMsg], voice: userMsg.voice });
      text = await streamReply(engineRef.current, prompt, { signal: controller.signal, onToken: (t) => { buf += t; if (!raf) raf = requestAnimationFrame(flush); } });
      }
    } catch (e) {
      cancelAnimationFrame(raf);
      setMessages(chatObj.id, (m) => m.filter((x) => x.id !== 'tmp-a'));
      setBusy(false);
      abortRef.current = null;
      toast(`Eva couldn't reply: ${e?.message || 'unknown error'}`, { tone: 'error' });
      return;
    }
    cancelAnimationFrame(raf);
    const stopped = controller.signal.aborted;
    const final = { id: assistantId, role: 'assistant', content: text.trim() || (stopped ? '' : '…'), mode: mode.id, safety: userMsg.safety.flagged ? userMsg.safety : null, stopped };
    setMessages(chatObj.id, (m) => m.flatMap((x) => (x.id === 'tmp-a' ? (final.content ? [final] : []) : [x])));
    setBusy(false);
    abortRef.current = null;
    if (final.content && speakEnabled) speech.speak(final.id, final.content);
  }

  async function send({ content, attachment, voice }) {
    if (status !== 'ready' || busy) return;
    let chatObj = chat;
    if (!chatObj) {
      chatObj = newChat(draftMode);
      setState((s) => ({ ...s, chats: [chatObj, ...s.chats], activeId: chatObj.id }));
    }
    const full = attachment ? `${content}\n\n---\n📎 ${attachment.name}\n\`\`\`\n${attachment.text.slice(0, 6000)}\n\`\`\`` : content;
    const history = chatObj.messages.filter((m) => typeof m.id === 'number');
    const { emotion, safety } = analyzeTurn(full, history, voice);
    const userMsg = { id: Date.now(), role: 'user', content: full, emotion, safety, voice: voice || null };
    setState((s) => ({
      ...s,
      chats: s.chats.map((c) => (c.id === chatObj.id ? { ...c, title: c.messages.length ? c.title : titleFrom(content), messages: [...c.messages, userMsg], updatedAt: Date.now() } : c)),
    }));
    await respond(chatObj, history, userMsg);
  }

  async function regenerate() {
    if (!chat || busy) return;
    const msgs = chat.messages[chat.messages.length - 1]?.role === 'assistant' ? chat.messages.slice(0, -1) : chat.messages;
    const userMsg = [...msgs].reverse().find((m) => m.role === 'user');
    if (!userMsg) return;
    setMessages(chat.id, () => msgs);
    await respond(chat, msgs.slice(0, msgs.indexOf(userMsg)), userMsg);
  }

  function correctEmotion(id, body) {
    let updated;
    setMessages(chat.id, (m) => m.map((x) => {
      if (x.id !== id) return x;
      const e = { ...x.emotion };
      if (body.correct) { e.confidence = Math.max(e.confidence, 0.9); delete e.userCorrection; }
      else { e.primary = body.emotion; e.userCorrection = body.emotion; e.confidence = 0.95; }
      updated = e;
      return { ...x, emotion: e };
    }));
    return Promise.resolve(updated);
  }

  function changeMode(mode) {
    if (!chat) setDraftMode(mode);
    else updateChat(chat.id, (c) => ({ ...c, mode }));
  }

  function deleteChat(id) {
    setState((s) => ({ ...s, chats: s.chats.filter((c) => c.id !== id), activeId: s.activeId === id ? null : s.activeId }));
  }

  function exportChat() {
    if (!chat) return;
    const lines = [`# ${chat.title}`, ''];
    for (const m of chat.messages) lines.push(`**${m.role === 'user' ? 'You' : 'Eva'}**${m.mode ? ` · ${MODE_META[m.mode]?.label}` : ''}`, '', m.content, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown' }));
    a.download = 'eva-conversation.md';
    a.click();
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') abortRef.current?.abort();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setState((s) => ({ ...s, activeId: null })); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const headerMood = lastUser?.emotion && lastUser.emotion.primary !== 'neutral' ? lastUser.emotion.primary : 'calm';
  const streamingText = busy && messages.at(-1)?.id === 'tmp-a' && messages.at(-1).content;
  const orbState = listening ? 'listening' : busy ? (streamingText ? 'speaking' : 'thinking') : speech.speakingId ? 'speaking' : 'idle';
  const lastAssistantIdx = messages.findLastIndex((m) => m.role === 'assistant');
  const sorted = [...state.chats].sort((a, b) => b.updatedAt - a.updatedAt);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link to="/" aria-label="Eva home"><Logo size={28} /></Link>
        <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-muted hover:bg-sunk lg:hidden" aria-label="Close menu"><X size={18} /></button>
      </div>
      <div className="px-3 py-2">
        <button onClick={() => { setState((s) => ({ ...s, activeId: null })); setDrawer(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium hover:bg-sunk">
          <MessageSquarePlus size={17} className="text-accent-600 dark:text-accent-400" /> New conversation
        </button>
      </div>
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-3" aria-label="Conversations">
        {sorted.length === 0 && <p className="px-3 py-6 text-center text-sm text-faint">Your conversations will appear here</p>}
        {sorted.map((c) => (
          <div key={c.id} className="group relative">
            <button onClick={() => { setState((s) => ({ ...s, activeId: c.id })); setDrawer(false); }}
              className={`block w-full truncate rounded-xl py-2 pl-3 pr-9 text-left text-sm transition-colors ${c.id === state.activeId ? 'bg-sunk font-medium' : 'text-muted hover:bg-sunk hover:text-[var(--text)]'}`}>{c.title}</button>
            <button onClick={() => deleteChat(c.id)} aria-label={`Delete ${c.title}`} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-faint hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100"><Trash2 size={14} /></button>
          </div>
        ))}
      </nav>
      <div className="space-y-2 border-t border-line p-4 text-xs text-muted">
        <label className="flex cursor-pointer items-center justify-between gap-2"><span>Read replies aloud</span>
          <input type="checkbox" checked={speakEnabled} onChange={(e) => setSpeakEnabled(e.target.checked)} className="accent-[var(--color-accent-600)]" /></label>
        <p className="flex items-start gap-1.5"><Lock size={12} className="mt-0.5 shrink-0" /> Running on your device. Chats stay in this browser.</p>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="block text-accent-600 hover:underline dark:text-accent-400">Get the full app, with memory and insights →</a>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-72 shrink-0 border-r border-line bg-sunk/40 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[85%] max-w-xs bg-app shadow-2xl animate-fade-up">{sidebar}</aside>
        </div>
      )}
      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button onClick={() => setDrawer(true)} className="rounded-xl p-2 text-muted hover:bg-sunk lg:hidden" aria-label="Open menu"><Menu size={20} /></button>
            {status === 'ready' && messages.length > 0 && <Orb className="-my-2 h-11 w-11 shrink-0" mood={headerMood} state={orbState} interactive={false} label={`Eva is ${orbState === 'idle' ? 'here' : orbState}`} />}
            <h1 className="min-w-0 truncate text-sm font-medium text-muted">{chat?.title !== 'New conversation' ? chat?.title : ''}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {chat && messages.length > 0 && <IconButton label="Export conversation (Markdown)" onClick={exportChat}><Download size={16} /></IconButton>}
            <ModePicker value={chat?.mode ?? draftMode} activeMode={liveMode} onChange={changeMode} />
          </div>
        </header>

        <div ref={scrollRef} onScroll={() => { const el = scrollRef.current; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; setShowJump(!stick.current); }} className="scrollbar-thin flex-1 overflow-y-auto">
          <div className="mx-auto h-full w-full max-w-3xl px-4 pb-6 sm:px-6">
            {status !== 'ready' ? (
              status === 'checking' ? null : <EngineGate status={status} progress={progress} error={engineError} onStart={start} name={state.name} setName={(n) => setState((s) => ({ ...s, name: n }))} />
            ) : messages.length === 0 ? (
              <div className="flex min-h-full flex-col items-center justify-center py-10 text-center animate-fade-in">
                <Orb className="-my-6 h-56 w-56 sm:h-64 sm:w-64" state={listening ? 'listening' : 'idle'} />
                <h2 className="relative font-display text-3xl tracking-tight sm:text-4xl">{partOfDay(new Date().getHours())}{state.name ? `, ${state.name}` : ''}.</h2>
                <p className="mt-3 text-muted">What's on your mind?</p>
                <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                  {STARTERS.map((s) => <button key={s} onClick={() => send({ content: s })} className="rounded-2xl surface px-4 py-3 text-left text-sm text-muted transition hover:-translate-y-0.5 hover:bg-sunk hover:text-[var(--text)] hover:shadow-md">{s}</button>)}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pt-2">
                {messages.map((m, i) => ((m.id === 'tmp-a' && !m.content && !m.safety) ? null : (
                  <Message key={m.id} message={m} demo showEmotion isLast={i === lastAssistantIdx && !busy} streaming={busy && m.id === 'tmp-a'}
                    onRegenerate={regenerate} onEmotionChange={() => {}} onCorrectEmotion={correctEmotion} speech={speech} />
                )))}
                {busy && messages.at(-1)?.id === 'tmp-a' && !messages.at(-1).content && <TypingIndicator label={liveMode?.auto && liveMode.id !== 'listening' ? liveMode.reason : null} />}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-1 sm:px-6">
          <div className="relative mx-auto w-full max-w-3xl">
            {showJump && <button onClick={() => { const el = scrollRef.current; stick.current = true; setShowJump(false); el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }} className="absolute -top-12 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full surface shadow-md" aria-label="Jump to latest message"><ArrowDown size={16} /></button>}
            <Composer onSend={send} onStop={() => abortRef.current?.abort()} busy={busy} disabled={status !== 'ready'} autoFocus={status === 'ready'} onListening={setListening} />
            <p className="mt-2 text-center text-[11px] text-faint">Eva is an AI running on your device. It can misread feelings and make mistakes, and it isn't a substitute for professional care.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
