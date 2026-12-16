import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseEnv } from 'node:util';

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8788');
assert.ok(base.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(base.hostname), '設定測試只能連到本機開發服務');

const settingsPath = '/api/admin/settings';
const localFetch = (path, options) => fetch(new URL(path, base), { ...options, redirect: 'manual' });
const jsonRequest = (method, data, headers = {}) => ({
  method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data),
});

function decodeHtml(value) {
  const entities = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'" };
  return value?.replace(/&(#x[\da-f]+|#\d+|amp|quot|lt|gt|apos);/gi, (_, entity) => {
    if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.replace(/^#x/i, '0x').replace(/^#/, '')));
    return entities[entity];
  });
}

async function checkPublicTitles(path, prompt, shareTitle, headers) {
  const response = await localFetch(path, { headers });
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('etag'), null);
  assert.equal(response.headers.get('last-modified'), null);
  assert.ok(response.headers.has('content-security-policy'));
  const html = await response.text();
  assert.equal(decodeHtml(html.match(/<title>([^<]*)<\/title>/)?.[1]), prompt);
  assert.equal(decodeHtml(html.match(/<h1\b[^>]*\bid="prompt"[^>]*>([^<]*)<\/h1>/)?.[1]), prompt);
  assert.equal(decodeHtml(html.match(/<meta property="og:title" content="([^"]*)">/)?.[1]), shareTitle);
  assert.equal(decodeHtml(html.match(/<meta name="twitter:title" content="([^"]*)">/)?.[1]), shareTitle);
}

test('後台更新站點標題後首頁與 profile 立即生效，跨站寫入被拒', async () => {
  const sample = { prompt: '  網頁 & "標題" <樣例> &quot;  ', shareTitle: '  分享 & "標題" <樣例> &amp;  ' };
  assert.equal((await localFetch(settingsPath)).status, 401);
  assert.equal((await localFetch(settingsPath, jsonRequest('PUT', sample))).status, 401);

  const vars = parseEnv(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'));
  const ip = `10.${[...randomBytes(3)].join('.')}`;
  const login = await localFetch('/api/admin/login', jsonRequest('POST', { password: vars.ADMIN_PASSWORD }, { 'cf-connecting-ip': ip }));
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie, '登入應回傳工作階段 Cookie');
  const get = () => localFetch(settingsPath, { headers: { cookie } });
  const put = (data, origin = base.origin) => localFetch(settingsPath, jsonRequest('PUT', data, { cookie, origin }));

  const originalResponse = await get();
  assert.equal(originalResponse.status, 200);
  const original = await originalResponse.json();
  const { defaultPrompt } = original;
  assert.ok(defaultPrompt);

  try {
    assert.equal((await put(sample, 'https://example.invalid')).status, 403);
    assert.equal((await put({ prompt: '缺少分享標題' })).status, 400);
    assert.equal((await put({ prompt: 123, shareTitle: '' })).status, 400);
    assert.equal((await put({ prompt: '', shareTitle: '字'.repeat(81) })).status, 400);
    assert.equal((await put({ prompt: '😀'.repeat(81), shareTitle: '' })).status, 400);
    assert.deepEqual(await (await get()).json(), original);

    const updated = await put(sample);
    assert.equal(updated.status, 200);
    const prompt = sample.prompt.trim();
    const shareTitle = sample.shareTitle.trim();
    const expected = { prompt, shareTitle, defaultPrompt };
    assert.deepEqual(await updated.json(), expected);
    assert.deepEqual(await (await get()).json(), expected);
    assert.equal((await (await localFetch('/api/profile')).json()).prompt, prompt);
    await checkPublicTitles('/?src=x', prompt, shareTitle, { 'if-none-match': '*' });
    await checkPublicTitles('/index.html?src=ig', prompt, shareTitle);

    const longTitle = '😀'.repeat(80);
    const shareFallback = await put({ prompt: longTitle, shareTitle: '   ' });
    assert.equal(shareFallback.status, 200);
    assert.deepEqual(await shareFallback.json(), { prompt: longTitle, shareTitle: '', defaultPrompt });
    await checkPublicTitles('/', longTitle, longTitle);

    const cleared = await put({ prompt: '  ', shareTitle: '   ' });
    assert.equal(cleared.status, 200);
    assert.deepEqual(await cleared.json(), { prompt: '', shareTitle: '', defaultPrompt });
    assert.equal((await (await localFetch('/api/profile')).json()).prompt, defaultPrompt);
    await checkPublicTitles('/', defaultPrompt, defaultPrompt);
  } finally {
    const restored = await put({ prompt: original.prompt, shareTitle: original.shareTitle });
    assert.equal(restored.status, 200, '應還原測試前的站點設定');
    assert.deepEqual(await restored.json(), original);
  }
});
