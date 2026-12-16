import { json, fail, readJson, HttpError, clientIp } from '../../../lib/http.js';
import { safeEqual } from '../../../lib/crypto.js';
import { configError, makeSessionCookie } from '../../../lib/auth.js';
import { hit, ipKey } from '../../../lib/ratelimit.js';

export async function onRequestPost({ request, env }) {
  const cfg = configError(env);
  if (cfg) return fail(503, cfg);
  let data;
  try { data = await readJson(request, 1024); } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message);
    throw e;
  }
  const key = await ipKey(clientIp(request), env.IP_SALT);
  const rl = await hit(env.DB, 'login', key);
  if (!rl.allowed) return fail(429, `嘗試太多次，請 ${Math.ceil(rl.retryAfter / 60)} 分鐘後再試`);

  if (!(await safeEqual(data.password || '', env.ADMIN_PASSWORD))) return fail(401, '密碼錯誤');
  return json({ ok: true }, 200, { 'set-cookie': await makeSessionCookie(request, env) });
}
