import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { extractJson, generateJSON } from './llm.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function completion(content: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubOpenAI() {
  vi.stubEnv('GOOGLE_AI_API_KEY', '');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GEMINI_GATEWAY_URL', '');
  vi.stubEnv('OPENAI_API_KEY', 'test-key');
  vi.stubEnv('OPENAI_GATEWAY_URL', '');
  vi.stubEnv('OPENAI_BASE_URL', 'https://fake.test/v1');
}

describe('model JSON extraction', () => {
  it('parses JSON wrapped in a markdown code fence', () => {
    expect(extractJson('```json\n{"ok":true}\n```')).toEqual({ ok: true });
  });

  it('extracts a JSON object surrounded by prose', () => {
    expect(extractJson('Here is the result: {"species":"Northern cardinal"} thanks')).toEqual({ species: 'Northern cardinal' });
  });

  it('throws when the output contains no JSON object', () => {
    expect(() => extractJson('no structured output here')).toThrow('Model did not return valid JSON');
  });
});

describe('OpenAI-compatible model calls', () => {
  it('sends JSON mode, a token cap, and returns validated data', async () => {
    stubOpenAI();
    const fetchMock = vi.fn().mockResolvedValue(completion('{"ok":true}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await generateJSON('say ok', z.object({ ok: z.boolean() }));
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_tokens).toBe(2400);
    expect(body.reasoning_effort).toBe('none');
  });

  it('retries without JSON mode when a provider rejects response_format', async () => {
    stubOpenAI();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{"error":"response_format unsupported"}', { status: 400 }))
      .mockResolvedValueOnce(completion('{"ok":true}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await generateJSON('say ok', z.object({ ok: z.boolean() }));
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(retryBody.response_format).toBeUndefined();
    expect(retryBody.reasoning_effort).toBeUndefined();
  });

  it('falls back to the alternate model when the primary model keeps failing', async () => {
    stubOpenAI();
    const models: string[] = [];
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      models.push(body.model);
      if (models.length <= 2) return new Response('{"error":"busy"}', { status: 500 });
      return completion('{"ok":true}');
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await generateJSON('say ok', z.object({ ok: z.boolean() }));
    expect(result).toEqual({ ok: true });
    expect(models[0]).toBe(models[1]);
    expect(models[2]).not.toBe(models[0]);
  });

  it('hands a timed-out primary call to the alternate model without retrying the hung request', async () => {
    stubOpenAI();
    const models: string[] = [];
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      models.push(body.model);
      if (models.length === 1) {
        const error = new Error('The operation was aborted due to timeout');
        error.name = 'TimeoutError';
        throw error;
      }
      return completion('{"ok":true}');
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await generateJSON('say ok', z.object({ ok: z.boolean() }));
    expect(result).toEqual({ ok: true });
    expect(models).toHaveLength(2);
    expect(models[1]).not.toBe(models[0]);
  });
});
