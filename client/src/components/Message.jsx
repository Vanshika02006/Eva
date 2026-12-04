import { memo, useState } from 'react';
import { Check, Copy, RefreshCw, ThumbsDown, ThumbsUp, Volume2, Square } from 'lucide-react';
import Markdown from './Markdown.jsx';
import { LogoMark } from './Logo.jsx';
import EmotionChip from './EmotionChip.jsx';
import SafetyCard from './SafetyCard.jsx';
import { IconButton } from './ui.jsx';
import { MODE_META } from '../lib/emotions.js';
import { api } from '../api/client.js';
import { useToast } from './Toast.jsx';

export function TypingIndicator({ label }) {
  return (
    <div className="flex items-center gap-3 animate-fade-in" aria-live="polite" aria-label="Eva is typing">
      <Avatar />
      <div className="flex items-center gap-1 rounded-2xl bg-sunk px-4 py-3">
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--text-2)]" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--text-2)]" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[var(--text-2)]" />
      </div>
      {label && <span className="text-xs text-faint">{label}</span>}
    </div>
  );
}

export function Avatar() {
  return (
    <LogoMark size={28} className="mt-0.5 shrink-0" />
  );
}

function Message({ message, showEmotion, isLast, streaming, onRegenerate, onEmotionChange, speech, onCorrectEmotion, demo = false }) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState(message.feedback ?? null);
  const toast = useToast();

  if (message.role === 'user') {
    return (
      <div className="flex flex-col items-end gap-1 animate-fade-up">
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-accent-600 px-4 py-2.5 text-[15px] leading-relaxed text-white sm:max-w-[75%]">
          {message.content}
        </div>
        {showEmotion && message.emotion && typeof message.id === 'number' && (
          <EmotionChip messageId={message.id} emotion={message.emotion} onChange={(e) => onEmotionChange(message.id, e)} onCorrect={onCorrectEmotion ? (body) => onCorrectEmotion(message.id, body) : undefined} />
        )}
      </div>
    );
  }

  async function giveFeedback(value) {
    const next = feedback === value ? 0 : value;
    setFeedback(next || null);
    try {
      await api(`/messages/${message.id}/feedback`, { method: 'POST', body: { value: next } });
      if (next) toast(next === 1 ? 'Glad that helped.' : 'Thanks. Try regenerating or tell Eva what missed the mark.');
    } catch (e) { toast(e.message, { tone: 'error' }); }
  }

  const done = !streaming && typeof message.id === 'number';
  const speaking = speech?.speakingId === message.id;
  return (
    <div className="group flex gap-3 animate-fade-up">
      <Avatar />
      <div className="min-w-0 flex-1">
        {message.content ? <Markdown>{message.content}</Markdown> : null}
        {message.stopped && <p className="mt-1 text-xs text-faint">Stopped</p>}
        <SafetyCard safety={message.safety} />
        {done && (
          <div className={`mt-1.5 flex items-center gap-0.5 transition-opacity ${isLast ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'}`}>
            <IconButton label={copied ? 'Copied' : 'Copy'} onClick={() => { navigator.clipboard.writeText(message.content); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </IconButton>
            {speech?.supported && (
              <IconButton label={speaking ? 'Stop reading' : 'Read aloud'} onClick={() => (speaking ? speech.stop() : speech.speak(message.id, message.content))}>
                {speaking ? <Square size={14} /> : <Volume2 size={15} />}
              </IconButton>
            )}
            {!demo && <IconButton label="Helpful" onClick={() => giveFeedback(1)} className={feedback === 1 ? 'text-accent-600 dark:text-accent-400' : ''}><ThumbsUp size={15} /></IconButton>}
            {!demo && <IconButton label="Not helpful" onClick={() => giveFeedback(-1)} className={feedback === -1 ? 'text-accent-600 dark:text-accent-400' : ''}><ThumbsDown size={15} /></IconButton>}
            {isLast && <IconButton label="Regenerate" onClick={onRegenerate}><RefreshCw size={15} /></IconButton>}
            {message.mode && <span className="ml-2 text-xs text-faint">{MODE_META[message.mode]?.label}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(Message);
