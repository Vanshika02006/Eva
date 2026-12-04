// In-browser LLM via WebLLM (WebGPU). The model downloads once and is cached by the browser.
const MODEL_F16 = 'Llama-3.2-1B-Instruct-q4f16_1-MLC';
const MODEL_F32 = 'Llama-3.2-1B-Instruct-q4f32_1-MLC';
export const MODEL_LABEL = 'Llama 3.2 1B';
export const MODEL_SIZE = '~0.9 GB';

let enginePromise = null;

/** Returns { ok: true } or { ok: false, reason } without loading anything. */
export async function checkSupport() {
  if (!('gpu' in navigator)) return { ok: false, reason: "This browser doesn't support WebGPU, which Eva needs to run on your device. Try Chrome or Edge on a computer." };
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "WebGPU is available but no compatible graphics adapter was found. Try Chrome or Edge on a computer." };
    return { ok: true, f16: adapter.features.has('shader-f16') };
  } catch {
    return { ok: false, reason: 'WebGPU could not start on this device.' };
  }
}

export async function isModelCached() {
  try {
    const { hasModelInCache } = await import('@mlc-ai/web-llm');
    return (await hasModelInCache(MODEL_F16)) || (await hasModelInCache(MODEL_F32));
  } catch {
    return false;
  }
}

/** Load (or reuse) the engine. onProgress({ progress: 0..1, text }). */
export function loadEngine(onProgress) {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    const support = await checkSupport();
    if (!support.ok) throw new Error(support.reason);
    const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
    const model = support.f16 ? MODEL_F16 : MODEL_F32;
    return CreateMLCEngine(model, {
      initProgressCallback: (r) => onProgress?.({ progress: r.progress ?? 0, text: r.text || '' }),
    });
  })();
  enginePromise.catch(() => { enginePromise = null; });
  return enginePromise;
}

/** Stream a chat completion. Resolves with the full text. */
export async function streamReply(engine, messages, { onToken, signal } = {}) {
  const chunks = await engine.chat.completions.create({ messages, stream: true, temperature: 0.7, max_tokens: 700 });
  let full = '';
  for await (const chunk of chunks) {
    if (signal?.aborted) { engine.interruptGenerate(); break; }
    const t = chunk.choices?.[0]?.delta?.content;
    if (t) { full += t; onToken?.(t); }
  }
  return full;
}
