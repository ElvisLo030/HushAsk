// Cloudflare Turnstile 伺服器端驗證：前端拿到的 token 一定要在這裡向 Cloudflare 確認過才算數
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// 回傳 true／false；網路錯誤或逾時一律當作失敗（寧可請真人重試，也不放行機器人）
export async function verifyTurnstile(token, secret, ip) {
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(VERIFY_URL, { method: 'POST', body: form, signal: ctrl.signal });
    const data = await r.json();
    return data.success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
