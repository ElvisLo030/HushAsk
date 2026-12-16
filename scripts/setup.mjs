// 第一次啟動時自動準備本機環境：產生 .dev.vars（隨機密碼與金鑰）
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const path = new URL('../.dev.vars', import.meta.url);
if (existsSync(path)) {
  console.log('✔ 已有 .dev.vars，沿用裡面的管理密碼');
} else {
  const password = randomBytes(9).toString('base64url');
  writeFileSync(path, [
    '# 本機開發用的機密設定（不要進 git）',
    `ADMIN_PASSWORD=${password}`,
    `SESSION_SECRET=${randomBytes(32).toString('hex')}`,
    `IP_SALT=${randomBytes(32).toString('hex')}`,
    '# Cloudflare 官方的 Turnstile 隱藏式測試金鑰（永遠通過，只在本機用；正式站用 Cloudflare 後台建立的金鑰）',
    'TURNSTILE_SITE_KEY=1x00000000000000000000BB',
    'TURNSTILE_SECRET=1x0000000000000000000000000000000AA',
    '',
  ].join('\n'), { mode: 0o600, flag: 'wx' });
  console.log('✔ 已產生 .dev.vars，請在本機開啟檔案查看 ADMIN_PASSWORD');
}
