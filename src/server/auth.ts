import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  picture?: string;
  orgId?: string;
}

interface SessionPayload extends SessionUser {
  exp: number;
}

interface PendingLogin {
  verifier: string;
  returnTo: string;
  createdAt: number;
}

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const SECRET_FILE = path.join(DATA_DIR, 'session-secret');
const COOKIE_NAME = 'murmuration_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const PENDING_TTL_MS = 10 * 60 * 1000;

const pending = new Map<string, PendingLogin>();

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    if (existsSync(SECRET_FILE)) return readFileSync(SECRET_FILE, 'utf8').trim();
    mkdirSync(DATA_DIR, { recursive: true });
    const generated = randomBytes(32).toString('hex');
    writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return 'murmuration-local-session-secret';
  }
}

function sign(value: string): string {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

export function serializeSession(user: SessionUser): string {
  const payload: SessionPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    orgId: user.orgId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = base64url(JSON.stringify(payload));
  return `${encoded}.${sign(encoded)}`;
}

export function parseSession(token: string | undefined): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, signature] = token.split('.');
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.id || !payload.email || payload.exp * 1000 < Date.now()) return null;
    return { id: payload.id, email: payload.email, name: payload.name, picture: payload.picture, orgId: payload.orgId };
  } catch {
    return null;
  }
}

export function workosConfigured(): boolean {
  return !!(process.env.WORKOS_GATEWAY_URL && process.env.WORKOS_CLIENT_ID);
}

function publicUrl(c: Context): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const url = new URL(c.req.url);
  return `${url.protocol}//${url.host}`;
}

export function getSessionUser(c: Context): SessionUser | null {
  return parseSession(getCookie(c, COOKIE_NAME));
}

export function startLogin(c: Context, returnTo = '/'): string {
  const gateway = process.env.WORKOS_GATEWAY_URL!.replace(/\/$/, '');
  const clientId = process.env.WORKOS_CLIENT_ID!;
  const state = base64url(randomBytes(24));
  const verifier = base64url(randomBytes(48));
  const challenge = base64url(createHash('sha256').update(verifier).digest());
  pending.set(state, { verifier, returnTo: returnTo.startsWith('/') ? returnTo : '/', createdAt: Date.now() });
  for (const [key, value] of pending) {
    if (Date.now() - value.createdAt > PENDING_TTL_MS) pending.delete(key);
  }
  const authorize = new URL('https://api.workos.com/user_management/authorize');
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${publicUrl(c)}/api/auth/callback`,
    response_type: 'code',
    provider: 'authkit',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  void gateway;
  return authorize.toString();
}

export async function finishLogin(c: Context, code: string, state: string): Promise<{ user: SessionUser; returnTo: string }> {
  const pendingLogin = pending.get(state);
  if (!pendingLogin) throw new Error('Login state is missing or expired. Start sign-in again.');
  pending.delete(state);
  const gateway = process.env.WORKOS_GATEWAY_URL!.replace(/\/$/, '');
  const clientId = process.env.WORKOS_CLIENT_ID!;
  const response = await fetch(`${gateway}/user_management/authenticate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      code_verifier: pendingLogin.verifier,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`WorkOS authentication failed (${response.status}): ${text.slice(0, 300)}`);
  const data = JSON.parse(text) as any;
  const u = data.user || {};
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.email || 'Bird watcher';
  const user: SessionUser = {
    id: String(u.id || ''),
    email: String(u.email || ''),
    name,
    picture: u.profile_picture_url || undefined,
    orgId: data.organization_id || undefined,
  };
  if (!user.id || !user.email) throw new Error('WorkOS did not return a user profile');
  return { user, returnTo: pendingLogin.returnTo };
}

export function setSessionCookie(c: Context, user: SessionUser): void {
  const secure = publicUrl(c).startsWith('https://');
  setCookie(c, COOKIE_NAME, serializeSession(user), {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, COOKIE_NAME, { path: '/' });
}

export function userMemoryNamespace(user: SessionUser | null, fallback: string): string {
  if (!user?.id) return fallback;
  return `yard-${user.id.slice(-10)}`;
}
