# Eva: an emotionally intelligent AI companion

Eva is a full-stack chat app. It reads emotional cues in what you write, adapts how it responds, remembers what matters (with your consent), and helps you see your own patterns over time. It does not diagnose, and it is not a therapist.

```
React + Vite + Tailwind  ──SSE──▶  Express API  ──▶  OpenAI-compatible LLM
                                      │
                                      ├─ Safety screen       (local, every message)
                                      ├─ Emotion engine      (local heuristic + separate LLM classifier)
                                      ├─ Mode selector       (comfort / listening / problem / reality / motivation / learning)
                                      ├─ Memory              (consent-gated extraction, embedding retrieval)
                                      ├─ Pattern recognition (emotion log → trends, recurring topics)
                                      └─ SQLite              (node:sqlite, zero setup)
```

## Quick start

Requires **Node.js 22.13+**.

```bash
npm install
cp .env.example .env        # then set OPENAI_API_KEY
npm run dev                 # API on :3001, app on http://localhost:5173
```

Production build, one process on one port:

```bash
npm run build
npm start                   # serves app + API on http://localhost:3001
```

Run the tests (unit + end-to-end API tests against a mock LLM, then a client build):

```bash
npm test
```

### Using a different LLM provider

Any OpenAI-compatible API works. Set `OPENAI_BASE_URL`, `OPENAI_MODEL` and `OPENAI_API_KEY`:

| Provider | `OPENAI_BASE_URL` |
|---|---|
| OpenAI | `https://api.openai.com/v1` |
| OpenRouter | `https://openrouter.ai/api/v1` |
| Groq | `https://api.groq.com/openai/v1` |
| Ollama (local) | `http://localhost:11434/v1` (any non-empty key) |

`OPENAI_UTILITY_MODEL` runs the background calls: emotion classification, memory extraction and titles. Use a small, fast model there. If your provider has no embeddings endpoint, set `OPENAI_EMBEDDING_MODEL=` (empty) and memory retrieval falls back to keyword matching.

## How a message flows

`server/src/services/chatPipeline.js`

1. **Safety screen** (`safety.js`): high-recall pattern rules for suicide, self-harm, harm to others, abuse and immediate danger. A hit doesn't block the conversation. It switches the model into a safety-first posture and shows real-world helplines in the UI.
2. **Emotion engine** (`emotion/`), which runs **separately from the conversational model**:
   - `heuristic.js`: a transparent lexicon with negation handling, sarcasm cues, punctuation and caps, *style shift against your own recent messages* (for example, suddenly much shorter replies), optional voice pace and pauses, and intent detection (vent / advice / learn / honesty / motivation).
   - `classifier.js`: a separate low-temperature LLM call that returns structured JSON (primary/secondary emotion, intensity, calibrated confidence, sarcasm, underlying concern, topics).
   - `index.js` fuses the two. Agreement raises confidence; disagreement lowers it. Saying you just want to vent always wins.
   - The result reaches the main model as a **hypothesis with a confidence score**, never as a fact. Below 55% confidence, the model is told to check in gently rather than assert. You can confirm or correct any reading in the UI, and corrections carry forward into the conversation and your stats.
3. **Memory retrieval** (`memory.js`): cosine similarity over embeddings (plus keyword overlap). Preferences always ride along, because they shape *how* Eva talks.
4. **Mode selection** (`modes.js`): picked from emotion, intensity and intent, unless you've chosen one for the chat. The UI shows the mode and the reason it was picked.
5. **Prompt** (`prompt.js`): the persona and boundaries, then context (name, time of day, voice), the emotional read, memories, a pattern hint, the mode, and safety instructions. History is trimmed to a character budget.
6. **Stream** the reply over SSE, then persist it.
7. **After the turn**: a title for new chats, then memory extraction. Ordinary facts are saved. **Sensitive ones (health, emotions, relationships, finances and so on) wait as "pending" until you approve them** in the chat or on the Memory page.

## Features

- **Landing page**: a scroll-driven 3D scene (three.js). Eva's orb glides between sections, changes colour with a live emotion demo, and reacts to hovering the mode cards. Includes scroll-reveal animations, a progress bar, a sticky nav, an FAQ and a footer.
- **Eva's orb** (`client/src/three/orbEngine.js`): a noise-displaced shader sphere with lighting, a halo and particles. Its colour follows the detected emotion, and its motion follows Eva's state (idle, thinking, listening, speaking). It's lazy-loaded so chat stays fast, pauses when off-screen or in a background tab, respects reduced-motion settings, and falls back to CSS when WebGL is unavailable.
- **Calm**: guided breathing (box, 4-7-8, coherent; 1, 3 or 5 minutes) with the 3D orb breathing alongside you, a 5-4-3-2-1 grounding exercise, a post-session mood check-in saved to your journal, and helplines. Eva suggests it in chat when you seem anxious or overwhelmed.
- **Shortcuts**: ⌘/Ctrl+K new chat, ⌘/Ctrl+⇧+F search, Esc stop generating. Conversations can be exported as Markdown.

- **Chat**: streaming replies, stop, regenerate, copy, read-aloud, thumbs up/down, Markdown with syntax-highlighted code (with copy buttons), multiple conversations with search, rename and delete, attaching text and code files.
- **Emotion indicators**: a small "seems lonely" chip under your messages. Click it to confirm or correct.
- **Adaptive modes**: Auto, Comfort, Listening, Problem-solving, Reality check, Motivation, Learning.
- **Memory**: view, edit, add, delete, forget everything, turn memory off, export.
- **Voice**: speech-to-text and text-to-speech through the browser's Web Speech API (Chrome, Edge, Safari). If you opt in, Eva also considers **speaking pace and long pauses**. Only those numbers are sent; no audio ever leaves the browser.
- **Growth dashboard**: emotional tone by day, most frequent feelings, recurring topics with their dominant emotion, observations, an LLM-written *non-diagnostic* reflection, goals with progress, habits with streaks, and a mood journal.
- **Personalized greeting**: uses your name, the time of day, your last emotional context and your active goals.
- **Accounts**: email and password (scrypt), httpOnly session cookies, per-user data isolation, full data export, account deletion that cascades to everything.
- Light, dark and system themes. Responsive from 360px up. Honors reduced-motion settings.

## Safety and responsibility

- The system prompt rules out claiming to be a therapist, diagnosing, encouraging dependency, guilt-tripping people into staying, and validating harmful beliefs just to please.
- The crisis screen runs locally before any LLM call, so it works even if the classifier fails.
- Reflections and patterns are worded as observations and questions, never labels.
- The helplines are in `server/src/services/safety.js`. **Review them for your audience's countries before you launch.**

## Security

- Passwords: scrypt with a per-user salt. Login takes the same time whether or not the email exists.
- Sessions: random 256-bit tokens, stored only as SHA-256 hashes, in `httpOnly` `SameSite=Lax` cookies (`Secure` when `COOKIE_SECURE=true`).
- CSRF: state-changing requests must be `application/json`, so a cross-site form post is refused.
- Helmet sets security headers and a strict CSP (no inline scripts).
- Rate limits on auth (20 per 15 min) and on chat turns (20 per min per user).
- Every query is scoped to the signed-in user, and a test checks that other accounts can't read your data.
- API keys live only in environment variables, server-side.

## Project structure

```
server/
  src/
    index.js, app.js, config.js
    db/index.js                 schema + connection (the only SQL setup)
    middleware/                 auth, errors, JSON guard
    routes/                     auth, chats (SSE), memories, settings, insights, growth
    services/
      chatPipeline.js           the per-turn orchestration
      emotion/                  lexicon, heuristic, LLM classifier, fusion
      safety.js, modes.js, memory.js, patterns.js, prompt.js, llm.js
  test/                         unit + end-to-end API tests (mock OpenAI-compatible server)
client/
  src/
    pages/                      Chat, Memory, Growth, Settings, Auth
    components/                 Message, Composer, EmotionChip, ModePicker, Sidebar, charts, …
    context/                    auth, settings/theme, chat list
    hooks/useSpeech.js          voice in/out + pace/pause measurement
```

## Deployment

**Public site (GitHub Pages):** https://vanshika02006.github.io/Eva/, with live chat at https://vanshika02006.github.io/Eva/chat. It's rebuilt on every push to `main` by `.github/workflows/pages.yml`, with `VITE_STATIC_SITE=true`.

Pages has no server, so the public chat runs **entirely in the visitor's browser**. [WebLLM](https://github.com/mlc-ai/web-llm) runs Llama 3.2 1B on the visitor's GPU via WebGPU. The first visit downloads about 0.9 GB (cached afterwards), and it needs a WebGPU browser such as desktop Chrome or Edge. It reuses the server's emotion heuristic, safety screen, mode selector and prompt builder (`client/src/demo/brain.js` imports them directly). Chats are saved in `localStorage` and never leave the device. Because a 1B model is unreliable in a crisis, urgent-risk messages get a fixed, reviewed reply plus helplines. Accounts, memory and insights need the full app below.

**Docker** (one container serves both the API and the app; the database lives on a volume):

```bash
docker build -t eva .
docker run -p 3001:3001 -v eva-data:/data \
  -e OPENAI_API_KEY=sk-... -e COOKIE_SECURE=true eva
```

**Any Node host** (Render, Railway, Fly.io, a VPS):

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Set `OPENAI_API_KEY`, `COOKIE_SECURE=true`, and `DATABASE_PATH` pointing at a **persistent disk**.
- Serve it over HTTPS. Microphone access in browsers requires HTTPS.

## Design decisions and trade-offs

- **SQLite (`node:sqlite`) rather than PostgreSQL or MongoDB.** The app runs with nothing to install, and SQLite handles a single-server deployment comfortably. All schema setup is in `server/src/db/index.js` and the SQL is plain. Moving to Postgres means swapping the driver and adjusting a few SQLite-specific expressions (`datetime('now', …)`, `RETURNING` already works in Postgres). It is a contained change, not a rewrite.
- **Embeddings stored as JSON, ranked in memory.** This is fine for hundreds to low thousands of memories per user. Beyond that, move them to `pgvector` or a vector database. Only `retrieveMemories()` needs to change.
- **Emotion detection is advisory.** Text-based emotion classification is unreliable. Eva treats it as one input, shows its confidence, and lets the user correct it.
- **Voice analysis uses pace and pauses, not tone of voice.** Browsers don't expose prosody through the Web Speech API. Real acoustic analysis would need you to record and process audio, which is a much bigger privacy step.
