import { afterEach, describe, expect, it, vi } from 'vitest';
import { finishLogin, parseSession, serializeSession, startLogin, userMemoryNamespace, workosConfigured } from './auth.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

  it('builds an AuthKit authorize URL with PKCE challenge and state', () => {
    vi.stubEnv('WORKOS_GATEWAY_URL', 'http://sprite.internal/v1/gateway/custom_api/workos');
    vi.stubEnv('WORKOS_CLIENT_ID', 'client_test');
    vi.stubEnv('PUBLIC_URL', 'https://murmuration.test');
    const url = new URL(startLogin({ req: { url: 'https://murmuration.test/api/auth/login' } } as any, '/'));
    expect(url.origin + url.pathname).toBe('https://api.workos.com/user_management/authorize');
    expect(url.searchParams.get('client_id')).toBe('client_test');
    expect(url.searchParams.get('redirect_uri')).toBe('https://murmuration.test/api/auth/callback');
    expect(url.searchParams.get('provider')).toBe('authkit');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')?.length).toBeGreaterThan(20);
    expect(url.searchParams.get('state')?.length).toBeGreaterThan(20);
  });

  it('exchanges the AuthKit code with the stored PKCE verifier', async () => {
    vi.stubEnv('WORKOS_GATEWAY_URL', 'http://sprite.internal/v1/gateway/custom_api/workos');
    vi.stubEnv('WORKOS_CLIENT_ID', 'client_test');
    vi.stubEnv('PUBLIC_URL', 'https://murmuration.test');
    const authorize = new URL(startLogin({ req: { url: 'https://murmuration.test/api/auth/login' } } as any, '/'));
    const state = authorize.searchParams.get('state')!;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      user: { id: 'user_123', email: 'birder@example.com', first_name: 'Sameer', last_name: 'Bandaru' },
      organization_id: 'org_123',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await finishLogin({} as any, 'auth-code', state);
    expect(result.user).toMatchObject({ id: 'user_123', email: 'birder@example.com', name: 'Sameer Bandaru', orgId: 'org_123' });
    const calls = (fetchMock as any).mock.calls;
    const body = JSON.parse(String(calls[0][1].body));
    expect(body).toMatchObject({ client_id: 'client_test', grant_type: 'authorization_code', code: 'auth-code' });
    expect(body.code_verifier?.length).toBeGreaterThan(20);
  });

  it('rejects a callback with an unknown state', async () => {
    vi.stubEnv('WORKOS_GATEWAY_URL', 'http://sprite.internal/v1/gateway/custom_api/workos');
    vi.stubEnv('WORKOS_CLIENT_ID', 'client_test');
    await expect(finishLogin({} as any, 'auth-code', 'unknown-state')).rejects.toThrow('Login state is missing or expired');
  });
});
