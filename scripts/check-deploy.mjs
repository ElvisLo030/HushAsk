// 只檢查本專案範本的必要欄位。完整設定仍由 Wrangler 驗證。
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
const fields = new Map(Array.from(config.matchAll(/^\s*(\w+)\s*=\s*(["'])(.*?)\2\s*(?:#.*)?$/gm), m => [m[1], m[3].trim()]));
const placeholders = new Set([
  'my-hushask', 'my-hushask-db', 'my-hushask-stories',
  '00000000-0000-0000-0000-000000000000', '1x00000000000000000000BB',
]);
const missing = [];
for (const field of ['name', 'database_name', 'bucket_name', 'database_id', 'TURNSTILE_SITE_KEY']) {
  const value = fields.get(field);
  if (!value || placeholders.has(value)) {
    missing.push(field);
  }
}
if (missing.length) {
  console.error(`已停止部署。請依 docs/DEPLOY.md 設定 wrangler.toml 的 ${missing.join('、')}。`);
  process.exitCode = 1;
}
