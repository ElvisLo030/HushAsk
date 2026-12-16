// 來源分流：網址 ?src= 的值 → 內部來源代碼
// 代碼刻意短、全小寫、只含英數，貼在 IG 連結貼紙或推特個人簡介都不會被截斷或轉義。
export const SOURCES = {
  ig:     { label: 'IG 公開' },
  igcf:   { label: 'IG 摯友' },   // cf = Close Friends
  x:      { label: '推特 X' },
  direct: { label: '未帶參數' },  // 沒有 src，例如直接打網址
  other:  { label: '未知來源' },  // 帶了 src 但不是認得的值
};

export const SOURCE_KEYS = Object.keys(SOURCES);

// 容錯別名：手滑或習慣不同的寫法也能歸到正確來源
const ALIASES = {
  ig: 'ig', instagram: 'ig',
  igcf: 'igcf', 'ig-cf': 'igcf', ig_cf: 'igcf', cf: 'igcf', close: 'igcf', closefriends: 'igcf',
  x: 'x', twitter: 'x', tw: 'x',
};

export function normalizeSource(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { source: 'direct', raw: null };
  }
  const cleaned = String(raw).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  const hit = ALIASES[cleaned];
  if (hit) return { source: hit, raw: null };
  return { source: 'other', raw: cleaned || '(非英數字元)' };
}

// ---------- 沒帶 ?src= 時，用跳轉來源推測 ----------
// 做法同個人網站：只認「主機名稱完全相符」，不看路徑，也不存原始 Referer。
// 前端只傳 document.referrer 的主機名稱過來（不含路徑與參數），這裡判斷完就丟掉。
const X_HOSTS = new Set(['t.co', 'x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);
const isInstagramHost = (h) => h === 'instagram.com' || h.endsWith('.instagram.com');

export function hostOf(ref) {
  const h = String(ref || '').trim().toLowerCase().slice(0, 253);
  return /^[a-z0-9.-]+$/.test(h) ? h : '';
}

// 回傳 { source, raw, via }；via：param＝網址參數、referrer＝跳轉來源、app＝IG 內建瀏覽器、null＝無從判斷
// 優先順序：?src= 參數 > 跳轉來源 > IG App 內建瀏覽器 > 未帶參數
// 注意：IG 公開與摯友的限動連結來源完全相同，推測只能歸到 ig，摯友仍要靠 ?src=igcf。
export function resolveSource({ src, ref, userAgent }) {
  const fromParam = normalizeSource(src);
  if (fromParam.source !== 'direct') return { ...fromParam, via: 'param' };
  const host = hostOf(ref);
  if (X_HOSTS.has(host)) return { source: 'x', raw: null, via: 'referrer' };
  if (host && isInstagramHost(host)) return { source: 'ig', raw: null, via: 'referrer' };
  if (/\bInstagram\b/.test(String(userAgent || ''))) return { source: 'ig', raw: null, via: 'app' };
  return { source: 'direct', raw: null, via: null };
}
