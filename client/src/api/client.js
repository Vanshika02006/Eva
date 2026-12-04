// Fetch wrapper + SSE stream reader for the Eva API.
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Can\'t reach the server. Check your connection and that the API is running.', 0, 'network');
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status}).`, res.status, data?.code);
  return data;
}

/**
 * POST and consume a Server-Sent Events stream. `handlers` maps event name → fn(data).
 * Resolves when the stream ends.
 */
export async function stream(path, body, handlers, signal) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Can\'t reach the server. Check your connection.', 0, 'network');
  }
  if (!res.ok || !res.headers.get('content-type')?.includes('text/event-stream')) {
    let data = null;
    try { data = await res.json(); } catch { /* ignore */ }
    throw new ApiError(data?.error || `Request failed (${res.status}).`, res.status, data?.code);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const event = block.match(/^event: (.*)$/m)?.[1];
      const data = block.match(/^data: (.*)$/m)?.[1];
      if (!event || data == null) continue;
      const parsed = JSON.parse(data);
      if (event === 'error') throw new ApiError(parsed.error, 500, parsed.code);
      handlers[event]?.(parsed);
    }
  }
}
