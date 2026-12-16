import { json, fail, readJson, HttpError, clientIp, cleanText } from '../../lib/http.js';
import { resolveSource } from '../../lib/sources.js';
import { normalizeStyle } from '../../lib/styles.js';
import { randomId } from '../../lib/crypto.js';
import { hit, ipKey } from '../../lib/ratelimit.js';
import { verifyTurnstile } from '../../lib/turnstile.js';

export const MAX_LEN = 300;

export async function onRequestPost({ request, env }) {
  let data;
  try { data = await readJson(request); } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message);
    throw e;
  }

  // 蜜罐欄位：真人看不到，機器人會填。填了就假裝成功、什麼都不存。
  if (data.website) return json({ ok: true });

  const body = cleanText(data.body);
  if (!body) return fail(400, '問題不能是空的');
  if ([...body].length > MAX_LEN) return fail(400, `問題最多 ${MAX_LEN} 字`);

  if (!env.IP_SALT || env.IP_SALT.length < 16 || !env.TURNSTILE_SECRET) return fail(503, '網站設定還沒完成，請稍後再試');

  // 人機驗證：沒有通過 Turnstile 的一律不收（token 只能用一次，前端每次送出都會重拿）
  const ip = clientIp(request);
  if (!(await verifyTurnstile(data.token, env.TURNSTILE_SECRET, ip))) {
    return fail(403, '沒有通過人機驗證，請重新整理頁面再試一次');
  }

  const key = await ipKey(ip, env.IP_SALT);
  const rl = await hit(env.DB, 'ask', key);
  if (!rl.allowed) {
    return fail(429, `問太快了，請 ${Math.ceil(rl.retryAfter / 60)} 分鐘後再試`, { retryAfter: rl.retryAfter });
  }
  const total = await hit(env.DB, 'askGlobal', 'all');
  if (!total.allowed) return fail(429, '現在提問的人太多了，請晚點再試');

  // User-Agent 只在這裡判斷是不是 IG 內建瀏覽器，不寫進資料庫
  const { source, raw, via } = resolveSource({ src: data.src, ref: data.ref, userAgent: request.headers.get('user-agent') });
  const style = normalizeStyle(data.style);
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO questions (id, body, source, source_raw, source_via, style, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(randomId(), body, source, raw, via, style, 'new', now, now).run();

  return json({ ok: true }, 201);
}
