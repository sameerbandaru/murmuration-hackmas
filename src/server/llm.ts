import type { ZodType } from 'zod';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4.1-mini';

export class ModelError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

function extractJson(text: string): unknown {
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
    throw new ModelError(`Gemini ${response.status}: ${body.slice(0, 300)}`, response.status);
  }
  const data = await response.json() as any;
  const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
  if (!text) throw new ModelError('Gemini returned an empty response');
  return extractJson(text);
}

async function openAIJson(prompt: string): Promise<unknown> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new ModelError('No OpenAI credential configured');
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Return only valid JSON. Do not wrap it in markdown.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new ModelError(`OpenAI ${response.status}: ${body.slice(0, 300)}`, response.status);
  }
  const data = await response.json() as any;
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) throw new ModelError('OpenAI returned an empty response');
  return extractJson(text);
}

export async function generateJSON<T>(prompt: string, schema: ZodType<T>): Promise<T> {
  const hasGemini = !!(process.env.GOOGLE_AI_API_KEY || process.env.GEMINI_API_KEY || process.env.GEMINI_GATEWAY_URL);
  const hasOpenAI = !!process.env.OPENAI_API_KEY;
  const providers: Array<{ name: string; call: () => Promise<unknown> }> = [];

  if (hasGemini) {
    const models = [...new Set([GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-flash-latest'])];
    for (const model of models) {
      providers.push({ name: `gemini:${model}`, call: () => geminiJson(prompt, model) });
    }
  }
  if (hasOpenAI) providers.push({ name: `openai:${OPENAI_MODEL}`, call: () => openAIJson(prompt) });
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
        const retryable = status === undefined || status === 429 || status >= 500;
        if (!retryable) break;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 900));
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

export const jsonOnly = (instruction: string) =>
  `${instruction}\n\nReturn a single valid JSON object. Do not include markdown fences or commentary.`;