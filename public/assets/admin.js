import { drawStory, THEMES, FORMATS, xmasReady } from './story.js?v=dev';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text; // 一律用 textContent，問題內容不會被當成 HTML
  return n;
};

const fmt = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false,
});
const STATUS_LABEL = { new: '未回覆', answered: '已回覆', archived: '封存' };
const SHARE_SOURCES = ['ig', 'igcf', 'x'];
const VIA_LABEL = { referrer: '依跳轉來源推測', app: '依 IG App 推測' };

const state = { status: 'active', source: 'all', next: null, labels: {}, profile: {}, items: new Map(), current: null };

async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opts });
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  if (r.status === 401 && !path.endsWith('/login')) { showLogin(); throw new Error('請先登入'); }
  if (!r.ok) throw new Error(data?.error || `錯誤 ${r.status}`);
  return data;
}
const patch = (id, body) => api(`/api/admin/questions/${encodeURIComponent(id)}`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

function showLogin(msg) {
  settings.open = false;
  settingsLoaded = false;
  $('settings-fields').disabled = true;
  $('save-settings').disabled = true;
  $('admin-view').hidden = true;
  $('login-view').hidden = false;
  if (msg) { $('login-error').textContent = msg; $('login-error').hidden = false; }
  $('password').focus();
}

async function boot() {
  const s = await fetch('/api/admin/session').then((r) => r.json());
  if (s.configError) return showLogin(s.configError);
  if (!s.loggedIn) return showLogin();
  $('login-view').hidden = true;
  state.profile = await fetch('/api/profile').then((r) => r.json());
  await loadStats();
  renderLinks();
  await loadList(true);
  $('admin-view').hidden = false;
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').hidden = true;
  try {
    await api('/api/admin/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: $('password').value }),
    });
    $('password').value = '';
    await boot();
  } catch (err) { showLogin(err.message); }
});

$('logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
  showLogin();
});
$('refresh').addEventListener('click', () => { loadStats(); loadList(true); });

async function loadStats() {
  const data = await api('/api/admin/stats');
  const box = $('stats');
  box.replaceChildren();
  const select = $('source-filter');
  const keep = select.value;
  select.replaceChildren(new Option('全部來源', 'all'));
  for (const key of data.order) {
    const s = data.sources[key];
    state.labels[key] = s.label;
    const card = el('button', `stat src-${key}`);
    card.type = 'button';
    card.dataset.source = key;
    card.append(el('span', 'stat-label', s.label), el('strong', 'stat-num', String(s.total)),
      el('span', 'stat-sub', `未回覆 ${s.new}・已回覆 ${s.answered}・封存 ${s.archived}${s.guessed ? `・其中推測 ${s.guessed}` : ''}`));
    card.addEventListener('click', () => { select.value = key; state.source = key; loadList(true); });
    box.append(card);
    select.append(new Option(s.label, key));
  }
  select.value = keep || 'all';
  const ov = $('other-values');
  if (data.otherValues.length) {
    ov.hidden = false;
    ov.textContent = '未知來源收到的參數：' + data.otherValues.map((o) => `${o.raw}（${o.n}）`).join('、');
  } else ov.hidden = true;
}

// 後台標題設定。只在展開時載入，讀取失敗時不可送出空值。
const settings = $('title-settings');
const pageTitle = $('page-title');
const shareTitle = $('share-title');
const settingsStatus = $('settings-status');
let settingsLoaded = false;
let loadingSettings = false;

function displaySettings(data) {
  pageTitle.placeholder = data.defaultPrompt;
  pageTitle.value = data.prompt;
  shareTitle.value = data.shareTitle;
  shareTitle.placeholder = data.prompt || data.defaultPrompt;
}

function settingsMessage(text, error = false) {
  settingsStatus.textContent = text;
  settingsStatus.classList.toggle('form-error', error);
}

async function loadSettings() {
  if (loadingSettings || settingsLoaded || !settings.open) return;
  loadingSettings = true;
  $('retry-settings').hidden = true;
  settingsMessage('正在讀取…');
  try {
    displaySettings(await api('/api/admin/settings'));
    settingsLoaded = true;
    $('settings-fields').disabled = false;
    $('save-settings').disabled = false;
    settingsMessage('');
  } catch (err) {
    settingsMessage(err.message, true);
    $('retry-settings').hidden = false;
  } finally {
    loadingSettings = false;
  }
}

settings.addEventListener('toggle', loadSettings);
$('retry-settings').addEventListener('click', loadSettings);
$('settings-form').addEventListener('input', () => {
  shareTitle.placeholder = pageTitle.value.trim() || pageTitle.placeholder;
  settingsMessage('');
});
$('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!settingsLoaded || $('save-settings').disabled) return;
  const prompt = pageTitle.value.trim();
  const title = shareTitle.value.trim();
  if ([...prompt].length > 80 || [...title].length > 80) {
    settingsMessage('每個標題最多 80 字，請縮短後再儲存。', true);
    ([...prompt].length > 80 ? pageTitle : shareTitle).focus();
    return;
  }
  $('settings-fields').disabled = true;
  $('save-settings').disabled = true;
  settingsMessage('儲存中…');
  try {
    const data = await api('/api/admin/settings', {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, shareTitle: title }),
    });
    displaySettings(data);
    settingsMessage('已儲存，重新開啟提問頁即可看到新標題。');
  } catch (err) {
    settingsMessage(err.message, true);
  } finally {
    $('settings-fields').disabled = false;
    $('save-settings').disabled = false;
  }
});

function renderLinks() {
  const box = $('links');
  box.replaceChildren();
  for (const key of SHARE_SOURCES) {
    const url = `${location.origin}/?src=${key}`;
    const row = el('div', 'link-row');
    const copy = el('button', 'btn-secondary small', '複製');
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = '已複製'; }
      catch { copy.textContent = '請手動複製'; }
      setTimeout(() => (copy.textContent = '複製'), 1500);
    });
    row.append(el('span', `badge src-${key}`, state.labels[key]), el('code', 'link-url', url), copy);
    box.append(row);
  }
}

$('status-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  for (const x of $('status-tabs').children) x.classList.toggle('on', x === b);
  state.status = b.dataset.status;
  loadList(true);
});
$('source-filter').addEventListener('change', (e) => { state.source = e.target.value; loadList(true); });
$('more').addEventListener('click', () => loadList(false));

async function loadList(reset) {
  const q = new URLSearchParams({ status: state.status, source: state.source });
  if (!reset && state.next) q.set('before', state.next);
  const data = await api(`/api/admin/questions?${q}`);
  if (reset) { $('qlist').replaceChildren(); state.items.clear(); }
  for (const item of data.items) { state.items.set(item.id, item); $('qlist').append(renderItem(item)); }
  state.next = data.next;
  $('more').hidden = !data.next;
  $('empty').hidden = state.items.size > 0;
}

function renderItem(item) {
  const li = el('li', `qitem st-${item.status}`);
  li.dataset.id = item.id;
  const meta = el('div', 'qmeta');
  let srcText = item.source === 'other' && item.source_raw ? `${state.labels.other}：${item.source_raw}` : state.labels[item.source];
  // 沒帶 ?src=、靠跳轉來源推測的：IG 推測不分公開或摯友
  if (VIA_LABEL[item.source_via]) srcText = `${item.source === 'ig' ? 'IG' : srcText}（${VIA_LABEL[item.source_via]}）`;
  meta.append(el('span', `badge src-${item.source}`, srcText), el('span', `pill st-${item.status}`, STATUS_LABEL[item.status]),
    el('time', 'qtime', fmt.format(new Date(item.created_at))));
  li.append(meta, el('p', 'qbody', item.body));
  if (item.answer) {
    const a = el('p', 'qanswer');
    a.append(el('span', 'qanswer-label', '我的回答'), document.createTextNode(item.answer));
    li.append(a);
  }
  const actions = el('div', 'qactions');
  const btn = (label, cls, fn) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); actions.append(b); return b; };
  if (THEMES[item.style]) {
    const chip = el('span', 'style-chip');
    chip.append(el('span', `swatch theme-${item.style}`), document.createTextNode(`提問者風格：${THEMES[item.style].name}`));
    meta.append(chip);
  }
  btn('產生回覆圖', 'btn-primary small', () => openStory(item.id));
  if (item.status === 'new') btn('標記已回覆', 'btn-secondary small', () => act(item.id, { action: 'answer' }));
  if (item.status === 'answered') btn('改回未回覆', 'btn-secondary small', () => act(item.id, { action: 'unanswer' }));
  if (item.status !== 'archived') btn('封存', 'btn-ghost small', () => act(item.id, { action: 'archive' }));
  else btn('還原', 'btn-ghost small', () => act(item.id, { action: 'restore' }));
  if (item.image_key) {
    const a = el('a', 'btn-ghost small', '下載已存圖片');
    a.href = `/api/admin/questions/${encodeURIComponent(item.id)}/image`;
    actions.append(a);
  }
  li.append(actions);
  return li;
}

async function act(id, body) {
  try {
    await patch(id, body);
    await Promise.all([loadStats(), loadList(true)]);
  } catch (err) { alert(err.message); }
}

// ---------- 限動圖片 ----------
const canvas = $('story-canvas');
const story = { theme: 'xmas-red', format: 'story' };

for (const [key, f] of Object.entries(FORMATS)) {
  const label = el('label', 'theme-opt format-opt');
  const input = el('input');
  input.type = 'radio'; input.name = 'format'; input.value = key; input.checked = key === story.format;
  input.addEventListener('change', () => { story.format = key; redraw(); });
  const sw = el('span', `format-swatch format-${key}`);
  label.append(input, sw, document.createTextNode(f.name));
  $('formats').append(label);
}

for (const [key, t] of Object.entries(THEMES)) {
  const label = el('label', 'theme-opt');
  const input = el('input');
  input.type = 'radio'; input.name = 'theme'; input.value = key; input.checked = key === story.theme;
  input.addEventListener('change', () => { story.theme = key; redraw(); });
  const sw = el('span', 'swatch');
  sw.classList.add(`theme-${key}`);
  label.append(input, sw, document.createTextNode(t.name));
  $('themes').append(label);
}
$('show-answer').addEventListener('change', redraw);
$('answer-input').addEventListener('input', redraw);

// 聖誕樹圖檔載入完成後重畫一次，避免第一張圖用到簡化版
xmasReady.then(() => { if (document.getElementById('story-modal')?.open) redraw(); });

function redraw() {
  const item = state.current;
  if (!item) return;
  const f = FORMATS[story.format];
  if (canvas.width !== f.w || canvas.height !== f.h) { canvas.width = f.w; canvas.height = f.h; }
  canvas.dataset.format = story.format;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawStory(ctx, {
    question: item.body,
    answer: $('answer-input').value.trim(),
    showAnswer: $('show-answer').checked,
    siteLabel: state.profile.siteLabel,
    theme: story.theme,
    format: story.format,
  });
}

function openStory(id) {
  state.current = state.items.get(id);
  $('answer-input').value = state.current.answer || '';
  $('show-answer').checked = !!state.current.answer;
  // 預設用提問者選的風格回覆；舊資料沒有風格（或是已移除的便條紙款）就用聖誕紅，之後仍可手動換
  story.theme = THEMES[state.current.style] ? state.current.style : 'xmas-red';
  for (const r of document.querySelectorAll('input[name=theme]')) r.checked = r.value === story.theme;
  $('story-note').textContent = '下載時會同時把圖存到 R2，並把這題標成已回覆。';
  $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }));
  // 字型載入後再畫，避免第一張用到備用字型
  document.fonts.load(`40px Huninn`).then(redraw, redraw);
  redraw();
  $('story-modal').showModal();
}

const toBlob = () => new Promise((res) => canvas.toBlob(res, 'image/png'));

async function saveStory(blob) {
  const item = state.current;
  const answer = $('answer-input').value.trim();
  await patch(item.id, { action: 'answer', answer });
  const r = await api(`/api/admin/questions/${encodeURIComponent(item.id)}/image`, {
    method: 'PUT', headers: { 'content-type': 'image/png' }, body: blob,
  });
  $('story-note').textContent = `已存到 R2（${Math.round(r.bytes / 1024)} KB），這題已標成已回覆。`;
  loadStats(); loadList(true);
}

$('download').addEventListener('click', async () => {
  const blob = await toBlob();
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${story.format}-${state.current.id}.png`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { await saveStory(blob); } catch (err) { $('story-note').textContent = `圖已下載，但存到 R2 失敗：${err.message}`; }
});

$('share').addEventListener('click', async () => {
  const blob = await toBlob();
  const file = new File([blob], `${story.format}-${state.current.id}.png`, { type: 'image/png' });
  try { await navigator.share({ files: [file] }); await saveStory(blob); }
  catch (err) { if (err.name !== 'AbortError') $('story-note').textContent = err.message; }
});

boot().catch((err) => showLogin(err.message));
