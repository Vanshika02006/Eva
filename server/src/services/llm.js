// Thin client for any OpenAI-compatible Chat Completions + Embeddings API.
import { config } from '../config.js';

export class LLMError extends Error {
  constructor(message, status = 502, code = 'llm_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const llmConfigured = () => Boolean(config.llm.apiKey);

async function request(pathname, body, { signal } = {}) {
  if (!llmConfigured()) {
    throw new LLMError('The AI provider is not configured. Set OPENAI_API_KEY in .env and restart the server.', 503, 'llm_not_configured');
  }
  const timeout = AbortSignal.timeout(config.llm.timeoutMs);
  let res;
  try {
    res = await fetch(`${config.llm.baseUrl}${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.llm.apiKey}` },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new LLMError('The AI provider took too long to respond.', 504, 'llm_timeout');
    if (err.name === 'AbortError') throw err;
    throw new LLMError(`Could not reach the AI provider (${err.cause?.code || err.message}).`, 502, 'llm_unreachable');
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json())?.error?.message || ''; } catch { /* ignore */ }
    const friendly = {
      401: 'The AI provider rejected the API key. Check OPENAI_API_KEY.',
      404: `The model was not found. Check OPENAI_MODEL (currently "${body.model}").`,
      429: 'The AI provider is rate-limiting requests or the account is out of credit. Try again shortly.',
    }[res.status];
    throw new LLMError(friendly || `AI provider error (${res.status}). ${detail}`.trim(), res.status === 429 ? 429 : 502, `llm_http_${res.status}`);
  }
  return res;
}

/**
 * Stream a chat completion. Calls onToken for each text delta, resolves with the full text.
 */
export async function streamChat({ messages, model = config.llm.model, temperature = 0.75, signal, onToken }) {
  const res = await request('/chat/completions', { model, messages, temperature, stream: true }, { signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return full;
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onToken?.(delta);
        }
      } catch { /* partial or keep-alive line */ }
    }
  }
  return full;
}

/** Non-streaming completion that must return a JSON object. */
export async function completeJSON({ system, user, model = config.llm.utilityModel, temperature = 0.2, signal }) {
  const body = {
    model,
    temperature,
    response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  };
  const res = await request('/chat/completions', body, { signal });
  const text = (await res.json()).choices?.[0]?.message?.content || '';
  return parseJSONLoose(text);
}

export function parseJSONLoose(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const match = String(text).match(/\{[\s\S]*\}/);
  if (match) {
    try { return JSON.parse(match[0]); } catch { /* fall through */ }
  }
  throw new LLMError('The AI provider returned malformed JSON.', 502, 'llm_bad_json');
}

/** Embed texts. Returns null when embeddings are disabled or unavailable (callers fall back to keywords). */
export async function embed(texts) {
  if (!llmConfigured() || !config.llm.embeddingModel || !texts.length) return null;
  try {
    const res = await request('/embeddings', { model: config.llm.embeddingModel, input: texts });
    const json = await res.json();
    return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  } catch (err) {
    console.warn('[embed] falling back to keyword retrieval:', err.message);
    return null;
  }
}
