// 部署前打包：把 public/ 複製到 dist/，並把所有 `?v=dev` 換成內容指紋。
// 用內容指紋更新靜態資源網址，避免瀏覽器長期沿用舊快取。
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'public');
const out = join(root, 'dist');

const files = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? files(p) : [p];
});

// 指紋：所有檔案的路徑＋內容一起雜湊，任何一個檔案變了就換新版本號
const hash = createHash('sha256');
for (const f of files(src).sort()) hash.update(relative(src, f)).update(readFileSync(f));
const version = hash.digest('hex').slice(0, 10);

rmSync(out, { recursive: true, force: true });
cpSync(src, out, { recursive: true });
let n = 0;
for (const f of files(out).filter((f) => /\.(html|css|js)$/.test(f))) {
  const text = readFileSync(f, 'utf8');
  if (!text.includes('?v=dev')) continue;
  writeFileSync(f, text.replaceAll('?v=dev', `?v=${version}`));
  n++;
}
console.log(`✔ dist/ 已打包，版本 ${version}，改寫 ${n} 個檔案`);
