import { afterEach, describe, expect, it, vi } from 'vitest';
import { userMemoryNamespace, workosConfigured } from './auth.js';

afterEach(() => vi.unstubAllEnvs());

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
});
