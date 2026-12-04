import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Paperclip, Square, X, FileText } from 'lucide-react';
import { useSpeechInput } from '../hooks/useSpeech.js';
import { useToast } from './Toast.jsx';

const TEXT_TYPES = /\.(txt|md|markdown|csv|json|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rs|rb|php|html|css|sql|yaml|yml|xml|sh|log)$/i;
const MAX_FILE = 200 * 1024;

export default function Composer({ onSend, onStop, busy, disabled, autoFocus, onListening }) {
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState(null);
  const voiceRef = useRef(null);
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const toast = useToast();

  const onVoiceText = useCallback((spoken, features) => {
    setText((t) => (t ? `${t} ${spoken}` : spoken));
    voiceRef.current = features;
    taRef.current?.focus();
  }, []);
  const voice = useSpeechInput({ onText: onVoiceText });

  useEffect(() => { onListening?.(voice.listening); }, [voice.listening, onListening]);
  useEffect(() => { if (voice.error) { toast(voice.error, { tone: 'error' }); voice.clearError(); } }, [voice.error]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 220)}px`;
  }, [text, voice.interim]);

  useEffect(() => { if (autoFocus && window.matchMedia('(min-width: 640px)').matches) taRef.current?.focus(); }, [autoFocus]);

  function submit() {
    const content = text.trim();
    if (!content || busy || disabled) return;
    onSend({ content, attachment, voice: voiceRef.current });
    setText('');
    setAttachment(null);
    voiceRef.current = null;
  }

  async function pickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!TEXT_TYPES.test(file.name) && !file.type.startsWith('text/')) { toast('For now Eva can read text and code files (.txt, .md, .csv, .json, source code).', { tone: 'error' }); return; }
    if (file.size > MAX_FILE) { toast('That file is over 200 KB. Try a smaller excerpt.', { tone: 'error' }); return; }
    setAttachment({ name: file.name, text: await file.text() });
  }

  const display = voice.listening && voice.interim ? `${text}${text ? ' ' : ''}${voice.interim}` : text;

  return (
    <div className="rounded-3xl surface shadow-sm transition-shadow focus-within:shadow-md focus-within:border-accent-300 dark:focus-within:border-accent-700">
      {attachment && (
        <div className="flex px-3 pt-3">
          <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-sunk px-3 py-1.5 text-xs">
            <FileText size={14} className="shrink-0 text-muted" />
            <span className="truncate">{attachment.name}</span>
            <button onClick={() => setAttachment(null)} aria-label="Remove attachment" className="text-faint hover:text-[var(--text)]"><X size={14} /></button>
          </span>
        </div>
      )}
      <textarea
        ref={taRef}
        rows={1}
        value={display}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
        placeholder={voice.listening ? 'Listening…' : 'Talk to Eva…'}
        aria-label="Message"
        maxLength={8000}
        disabled={disabled}
        className="block max-h-[220px] w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-[15px] leading-relaxed outline-none placeholder:text-faint"
      />
      <div className="flex items-center justify-between px-2.5 pb-2.5">
        <div className="flex items-center gap-1">
          <input ref={fileRef} type="file" className="hidden" onChange={pickFile} accept=".txt,.md,.markdown,.csv,.json,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.cs,.go,.rs,.rb,.php,.html,.css,.sql,.yaml,.yml,.xml,.sh,.log,text/*" />
          <button onClick={() => fileRef.current?.click()} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-sunk hover:text-[var(--text)]" aria-label="Attach a text file" title="Attach a text file"><Paperclip size={18} /></button>
          {voice.supported && (
            <button
              onClick={voice.listening ? voice.stop : voice.start}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm transition-colors ${voice.listening ? 'bg-rose-500 text-white' : 'text-muted hover:bg-sunk hover:text-[var(--text)]'}`}
              aria-label={voice.listening ? 'Stop voice input' : 'Speak'}
              title={voice.listening ? 'Stop' : 'Speak'}
            >
              <Mic size={18} />
              {voice.listening && <span className="flex items-center gap-1 text-xs"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />Listening</span>}
            </button>
          )}
        </div>
        {busy ? (
          <button onClick={onStop} className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)]" aria-label="Stop generating" title="Stop"><Square size={14} fill="currentColor" /></button>
        ) : (
          <button onClick={submit} disabled={!text.trim() || disabled} className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-600 text-white transition-opacity disabled:opacity-30" aria-label="Send"><ArrowUp size={18} /></button>
        )}
      </div>
    </div>
  );
}
