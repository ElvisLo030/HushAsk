import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSource } from '../lib/sources.js';

test('X／Twitter 跳轉只接受名單中的完整主機名稱', () => {
  for (const ref of ['t.co', 'x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com', 'X.COM']) {
    assert.deepEqual(resolveSource({ ref }), { source: 'x', via: 'referrer', raw: null }, ref);
  }
  for (const ref of ['', undefined, 'notx.com', 't.co.example.org', 'news.twitter.com', 'https://x.com/post']) {
    assert.deepEqual(resolveSource({ ref }), { source: 'direct', via: null, raw: null }, String(ref));
  }
});

test('參數優先於跳轉來源，跳轉來源優先於 IG App', () => {
  const visit = { ref: 't.co', userAgent: 'Instagram 300.0' };
  assert.deepEqual(resolveSource({ ...visit, src: 'igcf' }), { source: 'igcf', via: 'param', raw: null });
  assert.deepEqual(resolveSource({ ...visit, src: 'newsletter' }), { source: 'other', via: 'param', raw: 'newsletter' });
  assert.deepEqual(resolveSource({ ...visit, src: '' }), { source: 'x', via: 'referrer', raw: null });
});
