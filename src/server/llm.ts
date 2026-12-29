import type { ZodType } from 'zod';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const GEMINI_MODELS = [...new Set([
  GEMINI_MODEL,
  ...(process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.1-flash-lite,gemini-3-flash-preview,gemini-3.5-flash-lite')
    .split(',').map((model) => model.trim()).filter(Boolean),
])];
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const OPENAI_MODEL_ALT = process.env.OPENAI_MODEL_ALT || 'amazon/ergo-1.0-ultrafast';
let geminiRotation = 0;

// Keep a small cap on concurrent Gemini calls so parallel agents do not trip
// free-tier burst limits.
let geminiActive = 0;
const geminiWaiters: Array<() => void> = [];
async function withGeminiSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (geminiActive >= 2) await new Promise<void>((resolve) => geminiWaiters.push(resolve));
  geminiActive += 1;
  try {
    return await fn();
  } finally {
    geminiActive -= 1;
    geminiWaiters.shift()?.();
  }
}

export class ModelError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1]);
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new ModelError('Model did not return valid JSON');
  }
}

async function geminiJson(prompt: string, model: string): Promise<unknown> {
  const key = process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY;
  const gateway = process.env.GEMINI_GATEWAY_URL;
  if (!key && !gateway) throw new ModelError('No Gemini credential configured');

  const base = gateway || 'https://generativelanguage.googleapis.com/v1beta';
  const url = `${base.replace(/\/$/, '')}/models/${model}:generateContent`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers['x-goog-api-key'] = key;

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new ModelError(`Gemini(${model}) ${response.status}: ${body.slice(0, 300)}`, response.status);
  }
  const data = await response.json() as any;
  const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
  if (!text) throw new ModelError('Gemini returned an empty response');
  return extractJson(text);
}

async function openAIJson(prompt: string, model = OPENAI_MODEL): Promise<unknown> {
  const key = process.env.OPENAI_API_KEY;
  const gateway = process.env.OPENAI_GATEWAY_URL;
  const base = (gateway || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  if (!key && !gateway && !process.env.OPENAI_BASE_URL) {
    throw new ModelError('No OpenAI-compatible credential configured');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;

  const reasoningEffort = process.env.OPENAI_REASONING_EFFORT ?? 'none';
  const request = (jsonMode: boolean, includeReasoning = true) => fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: Number(process.env.OPENAI_MAX_TOKENS || 2400),
      // hidden reasoning turns a 5 second birding call into a 25 second one; keep it off by default
      ...(includeReasoning && reasoningEffort && reasoningEffort !== 'off' ? { reasoning_effort: reasoningEffort } : {}),
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: 'Return only valid JSON. Do not wrap it in markdown.' },
        { role: 'user', content: prompt },
      ],
    }),
    // a stuck call should hand off to the fallback model quickly instead of stalling a flight
    signal: AbortSignal.timeout(Number(process.env.OPENAI_TIMEOUT_MS || 22_000)),
  });

  let response = await request(true);
  if (!response.ok && (response.status === 400 || response.status === 422)) {
    // Some OpenAI-compatible providers reject response_format or reasoning_effort; retry without both.
    response = await request(false, false);
  }
  if (!response.ok) {
    const body = await response.text();
    throw new ModelError(`OpenAI-compatible(${model}) ${response.status}: ${body.slice(0, 300)}`, response.status);
  }
  const data = await response.json() as any;
  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (!text) {
    const reasoning = choice?.message?.reasoning_content || choice?.message?.reasoning || '';
    console.error(`empty model response model=${model} finish=${choice?.finish_reason || 'unknown'} reasoningChars=${String(reasoning).length}`);
    throw new ModelError(`Model returned an empty response (finish=${choice?.finish_reason || 'unknown'})`);
  }
  return extractJson(text);
}

export async function generateJSON<T>(prompt: string, schema: ZodType<T>, options: { model?: string } = {}): Promise<T> {
  const hasGemini = !!(process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY || process.env.GEMINI_GATEWAY_URL);
  const hasOpenAI = !!(process.env.OPENAI_API_KEY || process.env.OPENAI_GATEWAY_URL || process.env.OPENAI_BASE_URL);
  const providers: Array<{ name: string; call: () => Promise<unknown> }> = [];

  if (hasGemini) {
    // rotate the starting model so parallel agents spread across models instead
    // of all hitting the same per-model rate limit
    const start = geminiRotation++ % GEMINI_MODELS.length;
    const models = [...GEMINI_MODELS.slice(start), ...GEMINI_MODELS.slice(0, start)];
    for (const model of models) {
      providers.push({ name: `gemini:${model}`, call: () => withGeminiSlot(() => geminiJson(prompt, model)) });
    }
  }
  if (hasOpenAI) {
    // a requested model goes first, then the primary and alternate models act as fallbacks
    const models = [...new Set([options.model, OPENAI_MODEL, OPENAI_MODEL_ALT].filter(Boolean) as string[])];
    for (const model of models) {
      providers.push({ name: `openai:${model}`, call: () => openAIJson(prompt, model) });
    }
  }
  if (!providers.length) throw new ModelError('No model provider configured');

  let lastError: unknown;
  for (const provider of providers) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await provider.call();
        return schema.parse(raw);
      } catch (error) {
        lastError = error;
        const status = error instanceof ModelError ? error.status : undefined;
        // only rate limits and server errors deserve a same-model retry; timeouts and empty replies move on quickly
        const retryable = status === 429 || (status !== undefined && status >= 500);
        if (!retryable) break;
        if (attempt === 0) {
          const wait = status === 429 ? 1500 : status === 503 ? 1200 : 600;
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
      }
    }
  }
  throw lastError instanceof Error ? lastError : new ModelError('Model call failed');
}

export function modelName(): string {
  return process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY || process.env.GEMINI_GATEWAY_URL
    ? GEMINI_MODEL
    : OPENAI_MODEL;
}

export function altModelName(): string {
  return OPENAI_MODEL_ALT;
}

export const jsonOnly = (instruction: string) =>
  `${instruction}\n\nReturn a single valid JSON object. Do not include markdown fences or commentary.`;