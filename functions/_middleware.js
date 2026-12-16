import { readSiteSettings } from '../lib/site-settings.js';

// 所有回應（含靜態檔）加上安全標頭
const SECURITY_HEADERS = {
  'content-security-policy':
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; " +
    "frame-src https://challenges.cloudflare.com; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
};

async function serveHomepage(request, next, env) {
  // Pages 的靜態路徑使用 /，即使訪客直接開啟 /index.html。
  const url = new URL(request.url);
  url.pathname = '/';
  const headers = new Headers(request.headers);
  for (const name of ['if-none-match', 'if-modified-since', 'if-range', 'range']) headers.delete(name);
  let response = await next(url.href, { method: request.method, headers });
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('text/html')) return response;

  if (request.method === 'GET') {
    const settings = await readSiteSettings(env);
    const prompt = settings.prompt || settings.defaultPrompt;
    const entities = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };
    const shareTitle = (settings.shareTitle || prompt).replace(/[&"<>]/g, (char) => entities[char]);
    const text = { element(el) { el.setInnerContent(prompt); } };
    response = new HTMLRewriter()
      .on('title', text)
      .on('h1#prompt', text)
      .on('meta[property="og:title"]', { element: (el) => {
        el.replace(`<meta property="og:title" content="${shareTitle}">`, { html: true });
      } })
      .on('meta[name="twitter:title"]', { element: (el) => {
        el.replace(`<meta name="twitter:title" content="${shareTitle}">`, { html: true });
      } })
      .transform(response);
  }

  response = new Response(response.body, response);
  response.headers.set('cache-control', 'no-store');
  for (const name of ['etag', 'last-modified', 'content-length', 'accept-ranges']) response.headers.delete(name);
  return response;
}

export async function onRequest({ request, next, env }) {
  const path = new URL(request.url).pathname;
  const homepage = (path === '/' || path === '/index.html') && (request.method === 'GET' || request.method === 'HEAD');
  let response;
  try {
    response = homepage ? await serveHomepage(request, next, env) : await next();
  } catch (err) {
    console.error(err);
    response = new Response(JSON.stringify({ ok: false, error: '伺服器錯誤' }), {
      status: 500, headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
  response = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(k)) response.headers.set(k, v);
  }
  if (path.startsWith('/admin') || path.startsWith('/api/admin')) {
    response.headers.set('x-robots-tag', 'noindex, nofollow');
  }
  return response;
}
