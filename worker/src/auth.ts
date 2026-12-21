import type { Env } from './types';

const JWT_EXPIRY_MS = 86400000;

function getSecret(env: Env): string {
  return env.JWT_SECRET || 'routewise-dev-secret-change-me-please-32chars!!';
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return `pbkdf2$100000$${b64url(salt)}$${b64url(bits)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iters = parseInt(parts[1], 10);
  const salt = b64urlDecode(parts[2]);
  const expected = b64urlDecode(parts[3]);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, key, 256);
  const actual = new Uint8Array(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

export async function createToken(env: Env, userId: number, email: string): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Date.now();
  const payload = { sub: String(userId), email, iat: Math.floor(now / 1000), exp: Math.floor((now + JWT_EXPIRY_MS) / 1000) };
  const enc = new TextEncoder();
  const h = b64url(enc.encode(JSON.stringify(header)));
  const p = b64url(enc.encode(JSON.stringify(payload)));
  const key = await hmacKey(getSecret(env));
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(sig)}`;
}

export async function verifyToken(env: Env, token: string): Promise<{ userId: number; email: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const enc = new TextEncoder();
  const key = await hmacKey(getSecret(env));
  const ok = await crypto.subtle.verify('HMAC', key, b64urlDecode(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { userId: parseInt(payload.sub, 10), email: payload.email };
  } catch {
    return null;
  }
}

export function buildCookie(token: string, secure: boolean): string {
  const parts = [`rw_access_token=${token}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${JWT_EXPIRY_MS / 1000}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearCookie(): string {
  return 'rw_access_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0';
}

export async function getUserFromRequest(env: Env, req: Request): Promise<{ userId: number; email: string } | null> {
  // Cookie first
  const cookie = req.headers.get('Cookie') || '';
  const m = cookie.match(/rw_access_token=([^;]+)/);
  if (m) {
    const u = await verifyToken(env, m[1]);
    if (u) return u;
  }
  // Bearer fallback
  const auth = req.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    return verifyToken(env, auth.slice(7));
  }
  return null;
}