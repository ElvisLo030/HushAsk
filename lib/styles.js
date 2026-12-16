// 提問者可以選的頁面風格（同時也是後台回覆圖片的配色代碼）。
// 外觀定義在 public/assets/app.css 與 public/assets/story.js；這裡只管「哪些代碼合法」。
export const STYLE_KEYS = ['xmas-red', 'xmas-green', 'xmas-night'];

export function normalizeStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return STYLE_KEYS.includes(s) ? s : null;
}
