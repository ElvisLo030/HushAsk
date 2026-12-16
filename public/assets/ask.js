import { THEMES } from './story.js?v=dev';

const $ = (id) => document.getElementById(id);
const MAX = 300;
// 來源只從網址帶，提問者不需要知道；伺服器端會再驗證與歸類
const src = new URLSearchParams(location.search).get('src') || '';
// 沒帶 src 時用來推測來源：只取跳轉來源的主機名稱（不含路徑、參數），自己站內跳轉不算
const ref = (() => {
  try {
    const h = document.referrer ? new URL(document.referrer).hostname : '';
    return h && h !== location.hostname ? h : '';
  } catch { return ''; }
})();

// ---------- 風格切換 ----------
const STYLE_KEY = 'anon-ask-style';
let storedStyle = null;
try { storedStyle = localStorage.getItem(STYLE_KEY); } catch { /* 讀不到就用預設 */ }
const currentStyle = () => (THEMES[document.documentElement.dataset.style] ? document.documentElement.dataset.style : 'xmas-red');

function applyStyle(key, remember) {
  if (!THEMES[key]) return;
  document.documentElement.dataset.style = key;
  $('theme-color').content = THEMES[key].bg; // 手機瀏覽器網址列顏色跟著換
  for (const r of document.querySelectorAll('input[name=style]')) r.checked = r.value === key;
  if (remember) {
    try { localStorage.setItem(STYLE_KEY, key); } catch { /* 忽略 */ }
    hideStyleHint();
  }
}

// 換風格的小提示：沒換過風格的人才看得到，8 秒後自己淡出，換過一次就永遠不再出現
let hintTimer = null;
let hintDone = false;
function hideStyleHint() {
  hintDone = true;
  clearTimeout(hintTimer);
  const hint = $('style-hint');
  if (!hint || hint.hidden) return;
  hint.classList.add('out');
  document.querySelector('.style-pick')?.classList.remove('hinting');
  setTimeout(() => { hint.hidden = true; }, 300);
}
function showStyleHint() {
  if (hintDone) return;
  $('style-hint').hidden = false;
  document.querySelector('.style-pick').classList.add('hinting');
  hintTimer = setTimeout(hideStyleHint, 8000);
}

for (const [key, t] of Object.entries(THEMES)) {
  const label = document.createElement('label');
  label.className = 'style-opt';
  label.title = `${t.name}（回覆圖片也會用這個風格）`;
  const input = document.createElement('input');
  input.type = 'radio'; input.name = 'style'; input.value = key;
  input.addEventListener('change', () => applyStyle(key, true));
  const sw = document.createElement('span');
  sw.className = `swatch theme-${key}`;
  const name = document.createElement('span');
  name.className = 'sr-only';
  name.textContent = t.name;
  label.append(input, sw, name);
  $('style-opts').append(label);
}
applyStyle(THEMES[storedStyle] ? storedStyle : currentStyle(), false);
if (!THEMES[storedStyle]) setTimeout(showStyleHint, 600);

// ---------- 人機驗證（Cloudflare Turnstile） ----------
let tsWidget = null;
let tsToken = null;
let tsWaiters = [];
let tsFailed = false;
function setToken(t) {
  tsToken = t;
  if (t) { tsFailed = false; tsWaiters.splice(0).forEach((w) => w.resolve(t)); }
}
// 隱藏式驗證沒過（被判定可疑）或載入失敗：馬上告訴等待中的送出，不要乾等
const TS_FAIL = '人機驗證沒有通過，請重新整理頁面再試一次';
function failToken() {
  tsToken = null;
  tsFailed = true;
  tsWaiters.splice(0).forEach((w) => w.reject(new Error(TS_FAIL)));
}
function loadTurnstile(siteKey) {
  if (!siteKey) return;
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.onload = () => {
    tsWidget = window.turnstile.render('#turnstile', {
      sitekey: siteKey,
      language: 'zh-tw', // 後台設成隱藏式（invisible），不會出現任何勾選框
      callback: setToken,
      'expired-callback': () => { setToken(null); if (window.turnstile) window.turnstile.reset(tsWidget); },
      'error-callback': () => { failToken(); return true; },
    });
  };
  s.onerror = failToken;
  document.head.appendChild(s);
}
// 拿一個 token；還沒驗證完就等一下（最多 15 秒）
function getToken() {
  if (tsToken) return Promise.resolve(tsToken);
  if (tsFailed) return Promise.reject(new Error(TS_FAIL));
  return new Promise((resolve, reject) => {
    tsWaiters.push({ resolve, reject });
    setTimeout(() => reject(new Error('人機驗證還沒完成，請稍候再按一次（或重新整理頁面）')), 15000);
  });
}
// token 只能用一次，送出後就換新的
function resetToken() {
  tsToken = null;
  if (tsWidget !== null && window.turnstile) window.turnstile.reset(tsWidget);
}

async function loadProfile() {
  try {
    const r = await fetch('/api/profile');
    const p = await r.json();
    $('prompt').textContent = p.prompt;
    document.title = p.prompt;
    // 提問者沒選過才套用站主設定的預設風格
    if (!THEMES[storedStyle] && THEMES[p.defaultStyle]) applyStyle(p.defaultStyle, false);
    loadTurnstile(p.turnstileSiteKey);
  } catch { /* 用預設文字 */ }
}

function update() {
  const len = [...$('body').value].length;
  $('counter').textContent = `${len} / ${MAX}`;
  $('counter').classList.toggle('over', len > MAX);
  $('submit').disabled = $('body').value.trim() === '' || len > MAX;
}

function showError(msg) {
  $('error').textContent = msg;
  $('error').hidden = !msg;
}

$('body').addEventListener('input', () => { update(); showError(''); });

$('ask-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = $('body').value.trim();
  if (!body) return;
  $('submit').disabled = true;
  $('submit').textContent = '送出中…';
  try {
    const token = await getToken();
    const r = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body, src, ref, style: currentStyle(), website: $('website').value, token }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || '送出失敗，請稍後再試');
    $('ask-form').hidden = true;
    $('sent').hidden = false;
    $('body').value = '';
  } catch (err) {
    showError(err.message);
  } finally {
    resetToken();
    $('submit').textContent = '匿名送出';
    update();
  }
});

$('again').addEventListener('click', () => {
  $('sent').hidden = true;
  $('ask-form').hidden = false;
  update();
  $('body').focus();
});

loadProfile();
update();
