// 對本機執行中的站台做端到端 API 測試：先 `npm start`，另開終端機跑 `npm test`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const target = new URL(process.env.BASE_URL || 'http://127.0.0.1:8788');
assert.ok(target.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(target.hostname), 'API 測試只能連到本機開發服務');
const BASE = target.origin;
const vars = Object.fromEntries(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
  .split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
// 每次測試換一個假 IP，避免本機重跑時撞到頻率限制（正式環境這個標頭由 Cloudflare 覆寫，無法偽造）
const fakeIp = () => `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;
const RUN = randomBytes(3).toString('hex');
// 本機用 Cloudflare 官方的 Turnstile 測試金鑰，它只接受這個假 token
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

const ask = (body, src, ip, extra = {}) => fetch(`${BASE}/api/ask`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
  body: JSON.stringify({ body, src, token: TOKEN, ...extra }),
});

let cookie = '';
const admin = (path, opts = {}) => fetch(`${BASE}${path}`, { ...opts, headers: { cookie, ...(opts.headers || {}) } });
const stats = async () => (await (await admin('/api/admin/stats')).json()).sources;

test('未登入不能看後台資料', async () => {
  for (const p of ['/api/admin/stats', '/api/admin/questions']) {
    assert.equal((await fetch(`${BASE}${p}`)).status, 401, p);
  }
});

test('密碼錯誤被拒，正確可登入且 cookie 為 HttpOnly + SameSite=Strict', async () => {
  const bad = await fetch(`${BASE}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': fakeIp() }, body: JSON.stringify({ password: 'wrong-password' }) });
  assert.equal(bad.status, 401);
  const ok = await fetch(`${BASE}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': fakeIp() }, body: JSON.stringify({ password: vars.ADMIN_PASSWORD }) });
  assert.equal(ok.status, 200);
  const set = ok.headers.get('set-cookie');
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Strict/);
  cookie = set.split(';')[0];
});

test('三種來源＋未帶參數＋亂帶參數各留一題，後台來源與數量正確', async () => {
  const before = await stats();
  const ip = fakeIp();
  const cases = [['ig', 'ig'], ['igcf', 'igcf'], ['x', 'x'], [undefined, 'direct'], ['<b>evil</b>', 'other']];
  for (const [src] of cases) assert.equal((await ask(`測試 ${RUN} 來源=${src}`, src, ip)).status, 201);
  const after = await stats();
  for (const [, key] of cases) assert.equal(after[key].total, before[key].total + 1, key);

  const list = await (await admin('/api/admin/questions?status=all&source=igcf')).json();
  assert.ok(list.items.some((q) => q.body === `測試 ${RUN} 來源=igcf`));
  assert.ok(list.items.every((q) => q.source === 'igcf'));
  const other = await (await admin('/api/admin/questions?status=all&source=other')).json();
  assert.equal(other.items.find((q) => q.body.includes(RUN)).source_raw, 'bevilb');
});

test('別名也歸到正確來源（twitter→x、close→igcf）', async () => {
  const ip = fakeIp();
  await ask(`別名 ${RUN} twitter`, 'twitter', ip);
  await ask(`別名 ${RUN} close`, 'close', ip);
  const x = await (await admin('/api/admin/questions?status=all&source=x')).json();
  const cf = await (await admin('/api/admin/questions?status=all&source=igcf')).json();
  assert.ok(x.items.some((q) => q.body === `別名 ${RUN} twitter`));
  assert.ok(cf.items.some((q) => q.body === `別名 ${RUN} close`));
});

test('沒帶 ?src= 時用跳轉來源推測；?src= 優先；只認主機名稱完全相符', async () => {
  const ip = fakeIp();
  const ua = (v) => ({ 'user-agent': v });
  const send = (body, extra, headers = {}) => fetch(`${BASE}/api/ask`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...headers }, body: JSON.stringify({ body, token: TOKEN, ...extra }),
  });
  assert.equal((await send(`推測 ${RUN} tco`, { ref: 't.co' })).status, 201);
  assert.equal((await send(`推測 ${RUN} igapp`, {}, ua('Mozilla/5.0 (iPhone) Instagram 300.0.0'))).status, 201);
  assert.equal((await send(`推測 ${RUN} param`, { src: 'igcf', ref: 't.co' })).status, 201);
  assert.equal((await send(`推測 ${RUN} fake`, { ref: 'evil-t.co' })).status, 201);
  const all = (await (await admin('/api/admin/questions?status=all')).json()).items;
  const find = (tag) => all.find((q) => q.body === `推測 ${RUN} ${tag}`);
  assert.deepEqual([find('tco').source, find('tco').source_via], ['x', 'referrer']);
  assert.deepEqual([find('igapp').source, find('igapp').source_via], ['ig', 'app']);
  assert.deepEqual([find('param').source, find('param').source_via], ['igcf', 'param']);
  assert.deepEqual([find('fake').source, find('fake').source_via], ['direct', null]);
  assert.ok(!JSON.stringify(all).includes('Mozilla'), '不存 User-Agent');
});

test('提問者選的風格跟著題目存起來；不認得的風格存成空值', async () => {
  const ip = fakeIp();
  await ask(`風格 ${RUN} ok`, 'x', ip, { style: 'xmas-night' });
  await ask(`風格 ${RUN} bad`, 'x', ip, { style: '<script>' });
  const items = (await (await admin('/api/admin/questions?status=all&source=x')).json()).items;
  assert.equal(items.find((q) => q.body === `風格 ${RUN} ok`).style, 'xmas-night');
  assert.equal(items.find((q) => q.body === `風格 ${RUN} bad`).style, null);
});

// 本機的測試金鑰「永遠通過」任何 token，所以這裡只能驗「沒帶 token」；假 token 被拒要在正式站驗
test('沒帶人機驗證 token 一律 403，不入庫', async () => {
  const ip = fakeIp();
  assert.equal((await ask(`無驗證 ${RUN} a`, 'ig', ip, { token: undefined })).status, 403);
  assert.equal((await ask(`無驗證 ${RUN} b`, 'ig', ip, { token: '' })).status, 403);
  const all = (await (await admin('/api/admin/questions?status=all')).json()).items;
  assert.ok(!all.some((q) => q.body.startsWith(`無驗證 ${RUN}`)));
});

test('同一 IP 10 分鐘超過 5 題會被擋（429）', async () => {
  const ip = fakeIp();
  for (let i = 0; i < 5; i++) assert.equal((await ask(`洗版 ${RUN} ${i}`, 'ig', ip)).status, 201);
  assert.equal((await ask(`洗版 ${RUN} 6`, 'ig', ip)).status, 429);
});

test('空白、超過 300 字、非 JSON 都被拒；蜜罐欄位不入庫', async () => {
  const ip = fakeIp();
  assert.equal((await ask('   ', 'ig', ip)).status, 400);
  assert.equal((await ask('字'.repeat(301), 'ig', ip)).status, 400);
  assert.equal((await ask('字'.repeat(300) + '​', 'ig', ip)).status, 201); // 零寬字元會被清掉，剛好 300 字
  const r = await fetch(`${BASE}/api/ask`, { method: 'POST', headers: { 'content-type': 'text/plain', 'cf-connecting-ip': ip }, body: 'hi' });
  assert.equal(r.status, 415);
  const before = (await stats()).ig.total;
  assert.equal((await ask(`蜜罐 ${RUN}`, 'ig', fakeIp(), { website: 'http://spam' })).status, 200);
  assert.equal((await stats()).ig.total, before);
});

test('HTML 內容原樣存成文字，不會被轉成標籤', async () => {
  const xss = `<img src=x onerror=alert(1)> ${RUN}`;
  await ask(xss, 'x', fakeIp());
  const list = await (await admin('/api/admin/questions?status=all&source=x')).json();
  assert.ok(list.items.some((q) => q.body === xss));
});

test('回覆、封存（不真刪）、還原', async () => {
  const list = await (await admin('/api/admin/questions?status=all&source=ig')).json();
  const q = list.items.find((i) => i.body === `測試 ${RUN} 來源=ig`);
  const call = (body, headers = {}) => admin(`/api/admin/questions/${q.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  assert.equal((await call({ action: 'answer', answer: '我的回答' })).status, 200);
  assert.equal((await call({ action: 'archive' })).status, 200);
  const active = await (await admin('/api/admin/questions?status=active&source=ig')).json();
  assert.ok(!active.items.some((i) => i.id === q.id), '封存後不在處理中');
  const archived = await (await admin('/api/admin/questions?status=archived&source=ig')).json();
  assert.ok(archived.items.some((i) => i.id === q.id), '封存後在封存清單');
  const restored = await (await call({ action: 'restore' })).json();
  assert.equal(restored.item.status, 'answered');
  assert.equal(restored.item.answer, '我的回答');
  assert.equal((await call({ action: 'archive' }, { origin: 'https://evil.example' })).status, 403, '跨站請求被擋');
});

test('限動 PNG 存進 R2 並能取回', async () => {
  const list = await (await admin('/api/admin/questions?status=all&source=x')).json();
  const q = list.items[0];
  const bad = await admin(`/api/admin/questions/${q.id}/image`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: 'not a png' });
  assert.equal(bad.status, 400);
  // 1×1 PNG，避免把真實問答或署名放進測試素材。
  const png = process.env.SAMPLE_PNG
    ? readFileSync(process.env.SAMPLE_PNG)
    : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const put = await admin(`/api/admin/questions/${q.id}/image`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
  assert.equal(put.status, 200);
  const got = await admin(`/api/admin/questions/${q.id}/image`);
  assert.equal(got.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), png);
  assert.equal((await fetch(`${BASE}/api/admin/questions/${q.id}/image`)).status, 401, '未登入不能取圖');
});

test('頁面帶有 CSP 等安全標頭', async () => {
  for (const p of ['/', '/admin/']) {
    const r = await fetch(`${BASE}${p}`);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-security-policy') || '', /script-src 'self'/, p);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('便條紙字型由自己的網站提供（不連外部字型服務）', async () => {
  const r = await fetch(`${BASE}/assets/fonts/Huninn-Regular.woff2`);
  assert.equal(r.status, 200);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2', 'woff2 檔頭');
  const css = await (await fetch(`${BASE}/assets/app.css`)).text();
  assert.doesNotMatch(css, /https?:\/\//, 'CSS 不引用外部網址');
});
