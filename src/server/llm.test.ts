import { describe, expect, it } from 'vitest';
import { extractJson } from './llm.js';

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
