import { sha256Hex } from './crypto.js';

export const LIMITS = {
  ask:   { max: 5,  windowSec: 10 * 60 },  // 同一來源 IP 10 分鐘內最多 5 題
  login: { max: 10, windowSec: 15 * 60 },  // 登入 15 分鐘內最多 10 次
  // 全站總量上限：就算有人換 IP 又繞過 Turnstile，一小時最多也只能塞進這麼多題
  askGlobal: { max: 300, windowSec: 60 * 60 },
};

// IP 只以「每日輪替鹽 + IP」雜湊後的形式短暫存在 rate_limits，隔天就算同一個 IP 也對不上
export async function ipKey(ip, salt) {
  // 沒有鹽就拒絕運作：用固定鹽的話，IP 雜湊可以被反推回來
  if (!salt || salt.length < 16) throw new Error('IP_SALT 未設定');
  const day = new Date().toISOString().slice(0, 10);
  return (await sha256Hex(`${salt}|${day}|${ip}`)).slice(0, 32);
}

// 回傳 { allowed, retryAfter }
export async function hit(db, bucket, key) {
  const { max, windowSec } = LIMITS[bucket];
  const now = Math.floor(Date.now() / 1000);
  // 順手清掉超過一天的舊紀錄
  await db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 86400).run();
  const row = await db.prepare('SELECT count, window_start FROM rate_limits WHERE bucket = ? AND key = ?').bind(bucket, key).first();
  if (!row || now - row.window_start >= windowSec) {
    await db.prepare('INSERT OR REPLACE INTO rate_limits (bucket, key, count, window_start) VALUES (?, ?, 1, ?)').bind(bucket, key, now).run();
    return { allowed: true, retryAfter: 0 };
  }
  if (row.count >= max) {
    return { allowed: false, retryAfter: row.window_start + windowSec - now };
  }
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE bucket = ? AND key = ?').bind(bucket, key).run();
  return { allowed: true, retryAfter: 0 };
}
