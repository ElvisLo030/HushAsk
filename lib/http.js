export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export function fail(status, message, extra = {}) {
  return json({ ok: false, error: message, ...extra }, status);
}

// 讀 JSON body，限制大小，避免被塞超大請求
export async function readJson(request, maxBytes = 4096) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new HttpError(415, '請用 JSON 格式送出');
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) throw new HttpError(413, '內容太大');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, '內容太大');
  try { return JSON.parse(text); } catch { throw new HttpError(400, '格式錯誤'); }
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// 管理端寫入請求的 CSRF 防護：有 Origin 就必須是同站
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || '127.0.0.1';
}

// 去掉控制字元（保留換行），統一換行，修剪
export function cleanText(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
