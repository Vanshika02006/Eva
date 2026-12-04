import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Brain, Check, ChevronDown, Heart, LifeBuoy, Lock, MessageCircle, Mic, ShieldCheck, Sparkles, Sprout, Wind } from 'lucide-react';
import Orb from '../components/Orb.jsx';
import Logo, { LogoMark } from '../components/Logo.jsx';
import Reveal from '../components/Reveal.jsx';
import { orbTarget } from '../lib/orbMoods.js';
import { EMOTION_META } from '../lib/emotions.js';
import { REPO_URL, STATIC_SITE } from '../lib/site.js';

/** In the static showcase there's no server, so app links go to the GitHub repo. */
function AppLink({ to, children, repo = false, ...props }) {
  if (STATIC_SITE && repo) return <a href={REPO_URL} target="_blank" rel="noreferrer" {...props}>{children}</a>;
  return <Link to={STATIC_SITE ? '/chat' : to} {...props}>{children}</Link>;
}

const DEMO = [
  { text: "Honestly I'm fine. Just a lot going on.", emotion: 'exhaustion', conf: 'maybe', reply: "\"Fine\" with a lot going on can still be heavy. What's taking up the most space right now?" },
  { text: 'I GOT THE INTERNSHIP!!!', emotion: 'excitement', conf: 'seems', reply: "That's huge, congratulations! You worked hard for this. How are you celebrating?" },
  { text: "Oh great, my laptop died right before the deadline. Just what I needed.", emotion: 'frustration', conf: 'seems', reply: 'Brutal timing. Let\'s triage: what has to be submitted first, and is any of it saved in the cloud?' },
  { text: 'everyone has plans this weekend except me', emotion: 'loneliness', conf: 'seems', reply: "That's a lonely feeling, especially when it looks like everyone else is busy. Is this a weekend thing, or has it been building for a while?" },
];

const MODES = [
  { id: 'comfort', title: 'Comfort', body: 'When things are hard: warmth first, no rushing to fix.', mood: 'loneliness' },
  { id: 'listening', title: 'Listening', body: "Just want to vent? Eva reflects, doesn't advise.", mood: 'calm' },
  { id: 'problem', title: 'Problem-solving', body: 'Breaks it down into a first step you can take today.', mood: 'confusion' },
  { id: 'reality', title: 'Reality check', body: 'Honest, respectful pushback when you ask for it.', mood: 'frustration' },
  { id: 'motivation', title: 'Motivation', body: 'Grounded encouragement tied to your own goals.', mood: 'excitement' },
  { id: 'learning', title: 'Learning', body: 'Patient explanations pitched at your level.', mood: 'sadness' },
];

const FAQ = [
  ['Is Eva a therapist?', "No. Eva is an AI companion. It can help you think, vent and reflect, but it doesn't diagnose and it isn't a substitute for professional care. If you're in danger, Eva points you to real people who can help, right away."],
  ['How does Eva "read" emotions?', 'Two independent signals: a transparent on-device-style analysis of your wording and writing style, and a separate AI classifier. Eva treats the result as a guess with a confidence score, and you can correct it any time.'],
  ['What does Eva remember?', "Useful things like your goals, preferences and the people you mention. Anything personal or sensitive is only saved after you say yes. You can view, edit, export or delete every memory, or turn memory off."],
  ['Does voice mode record me?', 'No audio is stored or sent. Your browser turns speech into text, and if you opt in, Eva also sees two numbers: speaking pace and pauses.'],
];

function useIsDesktop() {
  const [d, setD] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setD(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return d;
}

export default function LandingPage() {
  const orbRef = useRef(null);
  const [demoIdx, setDemoIdx] = useState(0);
  const [section, setSection] = useState('hero');
  const [hoverMode, setHoverMode] = useState(null);
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const desktop = useIsDesktop();

  // Placement of the orb per section (world units). Mobile keeps it centered, smaller and behind.
  const placement = useCallback((id) => {
    if (!desktop) {
      return { hero: { x: 0, y: 1.25, scale: 0.85 }, cta: { x: 0, y: 1.25, scale: 0.85 } }[id] || { x: 0, y: 2.2, scale: 0.4 };
    }
    return {
      hero: { x: 0, y: 0.72, scale: 0.74 },
      feel: { x: 1.75, y: 0, scale: 0.78 },
      adapt: { x: -1.95, y: 0, scale: 0.72 },
      remember: { x: 1.85, y: 0.1, scale: 0.75 },
      patterns: { x: -1.9, y: 0, scale: 0.72 },
      care: { x: 1.85, y: 0, scale: 0.68 },
      faq: { x: -2.05, y: 0.2, scale: 0.55 },
      cta: { x: 0, y: 0.72, scale: 0.74 },
    }[id] || { x: 0, y: 0, scale: 1 };
  }, [desktop]);

  // Track which section is at the viewport center.
  useEffect(() => {
    const sections = [...document.querySelectorAll('[data-orb]')];
    let raf = 0;
    const read = () => {
      raf = 0;
      const mid = window.innerHeight * 0.5;
      let best = 'hero';
      for (const s of sections) {
        const r = s.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) { best = s.dataset.orb; break; }
      }
      setSection(best);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? window.scrollY / max : 0);
      setScrolled(window.scrollY > 24);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    read();
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  // Cycle the emotion demo while it's on screen.
  useEffect(() => {
    if (section !== 'feel') return;
    const t = setInterval(() => setDemoIdx((i) => (i + 1) % DEMO.length), 3200);
    return () => clearInterval(t);
  }, [section]);

  // Drive the orb from section + demo + hover.
  useEffect(() => {
    const h = orbRef.current;
    if (!h) return;
    let mood = 'calm';
    let state = 'idle';
    if (section === 'feel') { mood = DEMO[demoIdx].emotion; state = 'speaking'; }
    if (section === 'adapt' && hoverMode) mood = MODES.find((m) => m.id === hoverMode).mood;
    if (section === 'patterns') mood = 'happiness';
    if (section === 'care') mood = 'sadness';
    if (section === 'cta') state = 'listening';
    h.setTarget({ ...orbTarget(mood, state), ...placement(section), particles: section === 'hero' || section === 'cta' ? 1 : 0.45, ease: 2.2 });
  }, [section, demoIdx, hoverMode, placement]);

  const onReady = useCallback((h) => { orbRef.current = h; h.snap({ ...orbTarget('calm', 'idle'), ...placement('hero') }); }, [placement]);

  const demo = DEMO[demoIdx];
  const meta = EMOTION_META[demo.emotion];

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Fixed 3D layer */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="bg-aurora absolute inset-0" />
        <Orb className="absolute inset-0" particles onReady={onReady} />
      </div>

      {/* Scroll progress */}
      <div className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-accent-400 via-accent-600 to-[#4f6bff]" style={{ transform: `scaleX(${progress})` }} aria-hidden />

      {/* Nav */}
      <header className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled ? 'glass border-b border-line' : ''}`}>
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Eva home"><Logo size={30} /></a>
          <div className="hidden items-center gap-8 text-sm text-muted md:flex">
            <a href="#feel" className="hover:text-[var(--text)]">How it works</a>
            <a href="#adapt" className="hover:text-[var(--text)]">Modes</a>
            <a href="#remember" className="hover:text-[var(--text)]">Privacy</a>
            <a href="#faq" className="hover:text-[var(--text)]">FAQ</a>
          </div>
          <div className="flex items-center gap-2">
            <AppLink to="/login" repo className="rounded-xl px-3 py-2 text-sm font-medium text-muted hover:text-[var(--text)]">{STATIC_SITE ? 'GitHub' : 'Sign in'}</AppLink>
            <AppLink to="/signup" className="rounded-xl bg-accent-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-accent-600/20 transition hover:bg-accent-700">{STATIC_SITE ? 'Talk to Eva' : 'Get started'}</AppLink>
          </div>
        </nav>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section data-orb="hero" className="flex min-h-dvh flex-col items-center justify-end px-5 pb-[9vh] pt-28 text-center">
          <div>
            <Reveal><p className="mb-4 inline-flex items-center gap-2 rounded-full glass border border-line px-3 py-1 text-xs text-muted"><Sparkles size={13} className="text-accent-500" /> An AI companion that pays attention</p></Reveal>
            <Reveal delay={80}><h1 className="font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">Someone who <span className="text-gradient italic">notices.</span></h1></Reveal>
            <Reveal delay={160}><p className="mx-auto mt-5 max-w-xl text-lg text-muted">Eva picks up on how you're really doing, adapts how it responds, and remembers what matters, only with your permission.</p></Reveal>
            <Reveal delay={240} className="mt-8 flex flex-wrap justify-center gap-3">
              <AppLink to="/signup" className="group inline-flex h-12 items-center gap-2 rounded-2xl bg-accent-600 px-6 font-medium text-white shadow-xl shadow-accent-600/25 transition hover:bg-accent-700">{STATIC_SITE ? 'Talk to Eva now' : "Start talking, it's free"} <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" /></AppLink>
              <a href="#feel" className="inline-flex h-12 items-center gap-2 rounded-2xl glass border border-line px-6 font-medium hover:bg-sunk">See how it works</a>
            </Reveal>
          </div>
          <a href="#feel" className="mt-10 hidden animate-bounce text-faint lg:block" aria-label="Scroll down"><ChevronDown /></a>
        </section>

        {/* Emotion demo */}
        <section id="feel" data-orb="feel" className="mx-auto flex min-h-[110vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:w-1/2">
            <Reveal><p className="mb-3 text-sm font-medium text-accent-600 dark:text-accent-400">01 · Notice</p></Reveal>
            <Reveal delay={60}><h2 className="font-display text-4xl tracking-tight sm:text-5xl">It hears what's between the lines.</h2></Reveal>
            <Reveal delay={120}><p className="mt-4 max-w-md text-muted">Word choice, sarcasm, a reply that's suddenly much shorter than usual. Eva reads the signals, holds them as a <em>guess</em>, and checks in when it isn't sure.</p></Reveal>
            <Reveal delay={180} className="mt-8">
              <div className="rounded-3xl glass border border-line p-5 shadow-xl shadow-black/5">
                <div key={demoIdx} className="space-y-3 animate-fade-up">
                  <div className="flex flex-col items-end gap-1">
                    <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-accent-600 px-4 py-2.5 text-[15px] text-white">{demo.text}</div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-faint"><span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />{demo.conf} {meta.label.toLowerCase()}</span>
                  </div>
                  <div className="flex gap-3"><LogoMark size={26} /><p className="flex-1 text-[15px] leading-relaxed">{demo.reply}</p></div>
                </div>
                <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Examples">
                  {DEMO.map((d, i) => <button key={d.text} role="tab" aria-selected={i === demoIdx} aria-label={`Example ${i + 1}`} onClick={() => setDemoIdx(i)} className={`h-1.5 rounded-full transition-all ${i === demoIdx ? 'w-6 bg-accent-600' : 'w-1.5 bg-[var(--line)]'}`} />)}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Modes */}
        <section id="adapt" data-orb="adapt" className="mx-auto flex min-h-[110vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:ml-auto lg:w-[58%]">
            <Reveal><p className="mb-3 text-sm font-medium text-accent-600 dark:text-accent-400">02 · Adapt</p></Reveal>
            <Reveal delay={60}><h2 className="font-display text-4xl tracking-tight sm:text-5xl">Comfort, honesty or a plan: whatever you need.</h2></Reveal>
            <Reveal delay={120}><p className="mt-4 max-w-lg text-muted">Eva picks an approach from context and tells you why. Prefer a different one? Switch anytime.</p></Reveal>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {MODES.map((m, i) => (
                <Reveal key={m.id} delay={80 * i}>
                  <div onMouseEnter={() => setHoverMode(m.id)} onMouseLeave={() => setHoverMode(null)}
                    className="group h-full rounded-2xl glass border border-line p-4 transition hover:-translate-y-0.5 hover:border-accent-300 hover:shadow-lg dark:hover:border-accent-700">
                    <p className="font-medium">{m.title}</p>
                    <p className="mt-1 text-sm text-muted">{m.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Memory */}
        <section id="remember" data-orb="remember" className="mx-auto flex min-h-[100vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:w-1/2">
            <Reveal><p className="mb-3 text-sm font-medium text-accent-600 dark:text-accent-400">03 · Remember</p></Reveal>
            <Reveal delay={60}><h2 className="font-display text-4xl tracking-tight sm:text-5xl">It remembers, but only what you allow.</h2></Reveal>
            <Reveal delay={120}><p className="mt-4 max-w-md text-muted">Goals, preferences, the people in your life. Nothing sensitive is kept without a yes from you, and every memory can be edited, exported or forgotten.</p></Reveal>
            <Reveal delay={180} className="mt-8 space-y-2.5">
              <div className="flex items-center gap-3 rounded-2xl glass border border-line px-4 py-3 text-sm"><Check size={16} className="text-emerald-500" /> Is training for a half-marathon in March</div>
              <div className="flex items-center gap-3 rounded-2xl glass border border-line px-4 py-3 text-sm"><Check size={16} className="text-emerald-500" /> Prefers direct feedback over reassurance</div>
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent-200 bg-accent-50/80 px-4 py-3 text-sm backdrop-blur dark:border-accent-700/40 dark:bg-accent-700/15">
                <Brain size={16} className="text-accent-600 dark:text-accent-400" />
                <span className="flex-1"><span className="text-muted">This seems personal. Remember it? </span>“Gets anxious before presentations”</span>
                <span className="rounded-lg bg-accent-600 px-3 py-1 text-xs font-medium text-white">Remember</span>
                <span className="px-2 text-xs text-muted">Don't</span>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Patterns */}
        <section data-orb="patterns" className="mx-auto flex min-h-[100vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:ml-auto lg:w-1/2">
            <Reveal><p className="mb-3 text-sm font-medium text-accent-600 dark:text-accent-400">04 · Grow</p></Reveal>
            <Reveal delay={60}><h2 className="font-display text-4xl tracking-tight sm:text-5xl">See your patterns, gently.</h2></Reveal>
            <Reveal delay={120}><p className="mt-4 max-w-md text-muted">Notice that work stress spikes on Sundays, or that you've felt lighter lately. Track goals and habits, journal, and breathe with a guided 3D orb when things get loud.</p></Reveal>
            <Reveal delay={180} className="mt-8 grid grid-cols-3 gap-3">
              {[[Sprout, 'Goals & habits'], [Wind, 'Breathing & grounding'], [Mic, 'Voice in & out']].map(([Icon, label]) => (
                <div key={label} className="rounded-2xl glass border border-line p-4 text-sm"><Icon size={18} className="mb-3 text-accent-600 dark:text-accent-400" />{label}</div>
              ))}
            </Reveal>
            <Reveal delay={240} className="mt-3 rounded-2xl glass border border-line p-4">
              <div className="mb-3 flex justify-between text-xs text-muted"><span>Emotional tone, last 14 days</span><span className="flex gap-3"><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-[#257de0]" />Lighter</span><span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-[#f47230]" />Heavier</span></span></div>
              <div className="flex h-24 items-end gap-1.5">
                {[[2, 3], [1, 4], [3, 2], [2, 2], [4, 1], [1, 3], [3, 1], [2, 2], [5, 1], [3, 0], [4, 1], [2, 1], [5, 0], [6, 1]].map(([l, h], i) => (
                  <div key={i} className="flex flex-1 flex-col justify-end gap-0.5">
                    <div className="rounded-t-[3px] bg-[#257de0]" style={{ height: `${l * 11}px` }} />
                    <div className="bg-[#f47230]" style={{ height: `${h * 11}px` }} />
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Care */}
        <section data-orb="care" className="mx-auto flex min-h-[90vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:w-1/2">
            <Reveal><p className="mb-3 text-sm font-medium text-accent-600 dark:text-accent-400">05 · Care</p></Reveal>
            <Reveal delay={60}><h2 className="font-display text-4xl tracking-tight sm:text-5xl">Built to be good for you, not addictive.</h2></Reveal>
            <ul className="mt-8 space-y-4">
              {[
                [LifeBuoy, 'Safety first', 'Crisis language is caught before the AI even replies, and real helplines are shown immediately.'],
                [Heart, 'No dependency games', "Eva won't guilt-trip you into staying, and nudges you toward the people in your life."],
                [ShieldCheck, 'Honest, not flattering', "It won't validate harmful ideas just to please you. It also won't diagnose."],
                [Lock, 'Your data, your call', 'Export everything or delete your account in one click.'],
              ].map(([Icon, title, body], i) => (
                <Reveal as="li" key={title} delay={80 * i} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl glass border border-line"><Icon size={18} className="text-accent-600 dark:text-accent-400" /></span>
                  <span><span className="block font-medium">{title}</span><span className="block text-sm text-muted">{body}</span></span>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" data-orb="faq" className="mx-auto flex min-h-[80vh] max-w-6xl items-center px-5 py-24">
          <div className="w-full lg:ml-auto lg:w-[55%]">
            <Reveal><h2 className="mb-8 font-display text-4xl tracking-tight">Questions, answered</h2></Reveal>
            <div className="space-y-2">
              {FAQ.map(([q, a], i) => (
                <Reveal key={q} delay={60 * i}>
                  <details className="group rounded-2xl glass border border-line px-5 py-4 open:shadow-lg">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<ChevronDown size={18} className="shrink-0 text-faint transition-transform group-open:rotate-180" /></summary>
                    <p className="mt-3 text-sm leading-relaxed text-muted">{a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section data-orb="cta" className="flex min-h-dvh flex-col items-center justify-end px-5 pb-[14vh] text-center">
          <div>
            <Reveal><h2 className="font-display text-4xl tracking-tight sm:text-6xl">What's on your mind?</h2></Reveal>
            <Reveal delay={100}><p className="mx-auto mt-4 max-w-md text-muted">{STATIC_SITE ? 'Free, no account. Eva runs right in your browser and your messages never leave your device.' : 'Free to start. No credit card. Leave whenever you like.'}</p></Reveal>
            <Reveal delay={200} className="mt-8"><AppLink to="/signup" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-accent-600 px-7 font-medium text-white shadow-xl shadow-accent-600/25 hover:bg-accent-700"><MessageCircle size={18} /> Talk to Eva</AppLink></Reveal>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-line glass">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Logo size={28} />
            <p className="mt-3 max-w-xs text-sm text-muted">An emotionally intelligent AI companion. Not a therapist, and not a crisis service.</p>
          </div>
          <div className="text-sm">
            <p className="mb-3 font-medium">Product</p>
            <ul className="space-y-2 text-muted"><li><a href="#feel" className="hover:text-[var(--text)]">How it works</a></li><li><a href="#adapt" className="hover:text-[var(--text)]">Modes</a></li><li><a href="#faq" className="hover:text-[var(--text)]">FAQ</a></li></ul>
          </div>
          <div className="text-sm">
            <p className="mb-3 font-medium">Need help now?</p>
            <ul className="space-y-2 text-muted"><li>Emergency: your local number</li><li>US: call or text 988</li><li><a href="https://findahelpline.com" target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">findahelpline.com</a></li></ul>
          </div>
        </div>
        <p className="border-t border-line py-5 text-center text-xs text-faint">© {new Date().getFullYear()} Eva</p>
      </footer>
    </div>
  );
}
