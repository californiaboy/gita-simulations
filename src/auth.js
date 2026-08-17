// Login do administrador, sessão assinada e proteção contra força bruta.
import { bytesToHex, hmacHex, id, now, timingSafeEqual } from './utils.js';

const SESSION_COOKIE = 'gs_session';
const SESSION_TTL = 60 * 60 * 8; // 8 horas
const PBKDF2_ITERATIONS = 210000;

export async function hashPassword(password, saltHex) {
  const salt = saltHex || bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key, 256,
  );
  return { hash: bytesToHex(bits), salt };
}

export async function verifyPassword(password, saltHex, expectedHash) {
  const { hash } = await hashPassword(password, saltHex);
  return timingSafeEqual(hash, expectedHash);
}

function b64url(s) {
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s) {
  return atob(s.replace(/-/g, '+').replace(/_/g, '/'));
}

export async function signToken(secret, payload, ttlSeconds) {
  const body = { ...payload, exp: now() + ttlSeconds };
  const data = b64url(JSON.stringify(body));
  const sig = await hmacHex(secret, data);
  return `${data}.${sig}`;
}

export async function verifyToken(secret, token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = await hmacHex(secret, data);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(unb64url(data));
    if (!payload.exp || payload.exp < now()) return null;
    return payload;
  } catch { return null; }
}

export function cookieValue(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sessionCookie(token, maxAge = SESSION_TTL) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}
export const clearSessionCookie = () => sessionCookie('', 0);

export async function requireAdmin(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  const payload = await verifyToken(env.AUTH_SECRET, token);
  if (!payload || payload.role !== 'admin') return null;
  return payload;
}

export async function createSession(env, admin) {
  return signToken(env.AUTH_SECRET, { sub: admin.id, email: admin.email, role: 'admin' }, SESSION_TTL);
}

// ---- Trava de força bruta no login ----
export async function throttleCheck(env, ip) {
  const row = await env.DB.prepare('SELECT fails, until FROM login_attempts WHERE ip = ?').bind(ip).first();
  if (row && row.until > now()) return Math.ceil((row.until - now()) / 60);
  return 0;
}

export async function throttleFail(env, ip) {
  const row = await env.DB.prepare('SELECT fails FROM login_attempts WHERE ip = ?').bind(ip).first();
  const fails = (row?.fails || 0) + 1;
  const until = fails >= 5 ? now() + 15 * 60 : 0;
  await env.DB.prepare('INSERT INTO login_attempts (ip, fails, until) VALUES (?,?,?) ON CONFLICT(ip) DO UPDATE SET fails=?, until=?')
    .bind(ip, fails, until, fails, until).run();
}

export const throttleReset = (env, ip) => env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();

export { id as newId };
