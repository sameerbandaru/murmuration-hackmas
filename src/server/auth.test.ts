import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSession, serializeSession, userMemoryNamespace, workosConfigured } from './auth.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('WorkOS session helpers', () => {
  it('uses the shared yard namespace when no user is signed in', () => {
    expect(userMemoryNamespace(null, 'yard')).toBe('yard');
  });

  it('scopes the yard namespace to the signed-in user id', () => {
    const user = { id: 'user_01HXYZABCDEFGHIJ', email: 'birder@example.com', name: 'Birder' };
    expect(userMemoryNamespace(user, 'yard')).toBe('yard-ABCDEFGHIJ');
  });

  it('reports WorkOS as configured only when the gateway and client id are set', () => {
    vi.stubEnv('WORKOS_GATEWAY_URL', '');
    vi.stubEnv('WORKOS_CLIENT_ID', '');
    expect(workosConfigured()).toBe(false);
    vi.stubEnv('WORKOS_GATEWAY_URL', 'http://sprite.internal/v1/gateway/custom_api/workos');
    vi.stubEnv('WORKOS_CLIENT_ID', 'client_test');
    expect(workosConfigured()).toBe(true);
  });

  it('round-trips a signed session cookie payload', () => {
    vi.stubEnv('SESSION_SECRET', 'test-secret');
    const token = serializeSession({ id: 'user_123', email: 'birder@example.com', name: 'Birder' });
    expect(parseSession(token)).toMatchObject({ id: 'user_123', email: 'birder@example.com', name: 'Birder' });
  });

  it('rejects a session cookie with a tampered payload', () => {
    vi.stubEnv('SESSION_SECRET', 'test-secret');
    const token = serializeSession({ id: 'user_123', email: 'birder@example.com', name: 'Birder' });
    const [payload, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ id: 'user_999', email: 'other@example.com', name: 'Other', exp: 9999999999 })).toString('base64url');
    expect(parseSession(`${forged}.${signature}`)).toBeNull();
    expect(payload).toBeTruthy();
  });

  it('rejects an expired session cookie', () => {
    vi.stubEnv('SESSION_SECRET', 'test-secret');
    const token = serializeSession({ id: 'user_123', email: 'birder@example.com', name: 'Birder' });
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));
    expect(parseSession(token)).toBeNull();
  });
});
