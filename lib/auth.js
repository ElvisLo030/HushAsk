import { sign, verify } from './crypto.js';

export const COOKIE = 'aq_session';
const MAX_AGE = 7 * 24 * 3600;

export function configError(env) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8) return '尚未設定管理密碼（ADMIN_PASSWORD，至少 8 字）';
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) return '尚未設定 SESSION_SECRET（至少 16 字）';
  if (!env.IP_SALT || env.IP_SALT.length < 16) return '尚未設定 IP_SALT（至少 16 字）';
  return null;
}

export async function makeSessionCookie(request, env) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const token = await sign({ role: 'admin', exp }, env.SESSION_SECRET);
  return cookie(request, token, MAX_AGE);
}

export function clearSessionCookie(request) {
  return cookie(request, '', 0);
}

function cookie(request, value, maxAge) {
  // localhost 用 http 時瀏覽器不一定收 Secure cookie，所以只在 https 下加 Secure
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function isAdmin(request, env) {
  if (configError(env)) return false;
  const raw = request.headers.get('cookie') || '';
  const match = raw.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!match) return false;
  const payload = await verify(match.slice(COOKIE.length + 1), env.SESSION_SECRET);
  return !!payload && payload.role === 'admin' && payload.exp > Date.now() / 1000;
}
