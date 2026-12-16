// 回覆圖片繪製（IG 限動 1080×1920／貼文 3:4 1080×1440）。純函式，只用 Canvas 2D API，
// 瀏覽器與測試腳本共用同一份程式，確保看到的就是下載到的。
import { drawXmasBackdrop, drawXmasSticker } from './xmas-decor.js?v=dev';
export { xmasReady } from './xmas-decor.js?v=dev';

export const STORY_W = 1080;
export const STORY_H = 1920;

// 各尺寸的版面參數：卡片可用的上下範圍（避開 IG 介面會蓋住的頂部與底部）、裝飾圓位置、起始字級
// 問題與回答不截斷：從起始字級往下找，找到「全部內容塞得進卡片」的最大字級。
export const FORMATS = {
  story: {
    name: 'IG 限動 9:16', w: 1080, h: 1920,
    dots: [[100, 460, 220], [1000, 1440, 180]],
    safeTop: 230, cardBottom: 1560, footerY: 1630, footerSize: 36,
    qFrom: 64, labelMax: 34,
  },
  portrait: {
    name: '貼文 3:4', w: 1080, h: 1440,
    dots: [[80, 220, 170], [1010, 1290, 150]],
    safeTop: 70, cardBottom: 1300, footerY: 1376, footerSize: 34,
    qFrom: 62, labelMax: 32,
  },
};
const ANSWER_RATIO = 0.9;   // 回答字級＝問題字級 × 0.9，回覆內容和問題一樣醒目
const MIN_FONT = 18;        // 最小字級；300 字問題＋500 字回答在 3:4 也不會低於這個

// 配色：聖誕三款。fg＝卡片外文字色、snow＝飄雪、stripe＝拐杖糖條紋膠帶
// 代碼要和 lib/styles.js 的 STYLE_KEYS、app.css 的 [data-style] 一致
export const THEMES = {
  'xmas-red':   { decor: 'red', name: '聖誕紅', group: '聖誕節', bg: '#C8102E', tape: '#1F7A4D', stripe: '#FFFFFF', chipText: '#FFD24D', label: '#C8102E', fg: '#FFFFFF', snow: true },
  'xmas-green': { decor: 'green', name: '聖誕綠', group: '聖誕節', bg: '#1E6B43', tape: '#E23B45', stripe: '#FFFFFF', chipText: '#FFD24D', label: '#1E6B43', fg: '#FFFFFF', snow: true },
  'xmas-night': { decor: 'night', name: '平安夜', group: '聖誕節', bg: '#1D2B53', tape: '#E23B45', stripe: '#FFFFFF', chipText: '#FFD24D', label: '#B3261E', fg: '#FFFFFF', snow: true },
};
const INK = '#1A1A1A';

export const FONT_STACK = '"Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC","WenQuanYi Zen Hei",sans-serif';

const NO_LINE_START = new Set([...'，。、；：！？）」』】〉》,.;:!?)]}…～ー']);

function tokenize(text) {
  return text.match(/\n|[A-Za-z0-9'’@#%&_\-+=/.:]+|\s|./gu) || [];
}

// 回傳每行字串陣列；超過 maxLines 時最後一行補「…」
export function wrapText(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  const push = () => { lines.push(line.replace(/\s+$/, '')); line = ''; };
  for (const tok of tokenize(text)) {
    if (tok === '\n') { push(); continue; }
    if (line === '' && /^\s$/.test(tok)) continue;
    const test = line + tok;
    if (ctx.measureText(test).width <= maxWidth || line === '') {
      if (ctx.measureText(test).width > maxWidth && line === '') {
        // 單一超長英文字：逐字切
        for (const ch of tok) {
          if (ctx.measureText(line + ch).width > maxWidth && line) push();
          line += ch;
        }
      } else {
        line = test;
      }
    } else if (NO_LINE_START.has(tok)) {
      line = test; // 標點不放行首，允許略為超出
    } else {
      push();
      line = /^\s$/.test(tok) ? '' : tok;
    }
  }
  if (line) push();
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = last + '…';
    return { lines: kept, truncated: true };
  }
  return { lines, truncated: false };
}

// 飄雪：固定亂數種子，同一張圖每次畫出來都一樣
function drawSnow(ctx, W, H, clearBand) {
  let seed = 20261225;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const n = Math.round((W * H) / 15000);
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = rnd() * H, r = 3 + rnd() * 7;
    if (clearBand && y + r > clearBand[0] && y - r < clearBand[1]) continue; // 底部網址那一行不下雪，保持好讀
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawStory(ctx, { question, answer = '', showAnswer = true, siteLabel = '', theme = 'xmas-red', format = 'story' }) {
  const t = THEMES[theme] || THEMES['xmas-red'];
  const f = FORMATS[format] || FORMATS.story;
  const W = f.w, H = f.h;
  const line = 6;          // 黑框粗細
  const shadow = 14;       // 硬陰影位移

  // 底色與兩顆裝飾圓
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  const dot = (x, y, r, fill) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke();
  };
  const footerBand = siteLabel ? [f.footerY - f.footerSize - 12, f.footerY + 16] : null;
  if (t.snow) drawSnow(ctx, W, H, footerBand);
  if (t.decor) {
    drawXmasBackdrop(ctx, t.decor, format, W, H, t.bg, footerBand);
  } else {
    dot(...f.dots[0], t.dotA);
    dot(...f.dots[1], t.dotB);
  }

  // 量測卡片內容：二分搜尋「問題＋回答全部放得下」的最大字級，不截斷任何字
  const cardX = 88, cardW = W - 176, padX = 56, padTop = 80, padBottom = 56, innerW = cardW - padX * 2;
  const chipH = 62, gap = 32;
  const maxCardH = f.cardBottom - f.safeTop - shadow;
  const hasAnswer = showAnswer && !!answer;
  const layout = (qs) => {
    const as = Math.max(MIN_FONT, Math.round(qs * ANSWER_RATIO));
    const labelSize = Math.min(f.labelMax, Math.max(22, Math.round(as * 0.63)));
    ctx.font = `400 ${qs}px ${FONT_STACK}`;
    const q = { size: qs, lineH: Math.round(qs * 1.45), ...wrapText(ctx, question, innerW, Infinity) };
    let a = null;
    if (hasAnswer) {
      ctx.font = `400 ${as}px ${FONT_STACK}`;
      a = { size: as, lineH: Math.round(as * 1.5), ...wrapText(ctx, answer, innerW, Infinity) };
    }
    const aH = a ? gap + labelSize * 2 + 16 + a.lines.length * a.lineH : 0;
    return { q, a, labelSize, aH, cardH: padTop + chipH + gap + q.lines.length * q.lineH + aH + padBottom };
  };
  let lo = MIN_FONT, hi = f.qFrom, best = layout(MIN_FONT);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const L = layout(mid);
    if (L.cardH <= maxCardH) { best = L; lo = mid + 1; } else hi = mid - 1;
  }
  // 極端情況（例如大量換行）最小字級仍放不下：才把回答尾端截斷
  if (best.cardH > maxCardH && best.a) {
    const keep = Math.max(1, best.a.lines.length - Math.ceil((best.cardH - maxCardH) / best.a.lineH));
    ctx.font = `400 ${best.a.size}px ${FONT_STACK}`;
    best.a = { ...best.a, ...wrapText(ctx, answer, innerW, keep) };
    best.aH = gap + best.labelSize * 2 + 16 + best.a.lines.length * best.a.lineH;
    best.cardH = padTop + chipH + gap + best.q.lines.length * best.q.lineH + best.aH + padBottom;
  }
  const { q, labelSize, cardH } = best;
  const aBlock = best.a;
  const qLineH = q.lineH;
  const qH = q.lines.length * qLineH;
  // 卡片在整張圖上下置中；內容多到放不下時，仍不超出上方安全區、也不壓到底部網址
  const ideal = Math.round((H - cardH - shadow) / 2);
  const cardY = Math.max(f.safeTop, Math.min(ideal, f.cardBottom - shadow - cardH));

  // 卡片略為傾斜，像貼上去的便條紙
  ctx.save();
  ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
  ctx.rotate(-1.5 * Math.PI / 180);
  ctx.translate(-(cardX + cardW / 2), -(cardY + cardH / 2));

  roundRect(ctx, cardX + shadow, cardY + shadow, cardW, cardH, 44);
  ctx.fillStyle = INK; ctx.fill();
  roundRect(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke();

  // 膠帶
  ctx.save();
  ctx.translate(cardX + cardW / 2, cardY);
  ctx.rotate(4 * Math.PI / 180);
  ctx.fillStyle = t.tape;
  ctx.fillRect(-112, -28, 224, 56);
  ctx.lineWidth = 4; ctx.strokeStyle = INK;
  if (t.stripe) { // 拐杖糖條紋
    ctx.save();
    ctx.beginPath(); ctx.rect(-112, -28, 224, 56); ctx.clip();
    ctx.fillStyle = t.stripe;
    for (let x = -112 - 56; x < 112; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, -28); ctx.lineTo(x + 18, -28); ctx.lineTo(x + 74, 28); ctx.lineTo(x + 56, 28); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  ctx.strokeRect(-112, -28, 224, 56);
  ctx.restore();

  if (t.decor) drawXmasSticker(ctx, t.decor, cardX + cardW - 64, cardY + 34);

  // 標籤：固定「匿名問」
  const title = '匿名問';
  ctx.font = `400 30px ${FONT_STACK}`;
  const chipW = Math.ceil(ctx.measureText(title).width) + 56;
  let y = cardY + padTop;
  roundRect(ctx, cardX + padX, y, chipW, chipH, chipH / 2);
  ctx.fillStyle = INK; ctx.fill();
  ctx.fillStyle = t.chipText;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, cardX + padX + 28, y + chipH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  // 問題
  y += chipH + gap;
  ctx.fillStyle = INK;
  ctx.font = `400 ${q.size}px ${FONT_STACK}`;
  let by = y + q.size;
  for (const l of q.lines) { ctx.fillText(l, cardX + padX, by); by += qLineH; }
  y += qH;

  // 回答（虛線分隔）
  if (aBlock) {
    y += gap / 2;
    ctx.save();
    ctx.setLineDash([16, 12]);
    ctx.lineWidth = 4; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.moveTo(cardX + padX, y); ctx.lineTo(cardX + cardW - padX, y); ctx.stroke();
    ctx.restore();
    y += gap / 2 + labelSize;
    ctx.fillStyle = t.label;
    ctx.font = `400 ${labelSize}px ${FONT_STACK}`;
    ctx.fillText('我的回答', cardX + padX, y);
    y += labelSize + 16;
    ctx.fillStyle = INK;
    ctx.font = `400 ${aBlock.size}px ${FONT_STACK}`;
    by = y + aBlock.size * 0.9;
    for (const l of aBlock.lines) { ctx.fillText(l, cardX + padX, by); by += aBlock.lineH; }
  }
  ctx.restore();

  // 底部引導（留在 IG 介面不會蓋住的安全區內）
  if (siteLabel) {
    ctx.fillStyle = t.fg || INK;
    ctx.textAlign = 'center';
    ctx.font = `400 ${f.footerSize}px ${FONT_STACK}`;
    ctx.fillText(siteLabel, W / 2, f.footerY);
    ctx.textAlign = 'left';
  }
  return { questionFont: q.size, answerFont: aBlock ? aBlock.size : null, questionLines: q.lines.length, answerLines: aBlock ? aBlock.lines.length : 0, truncated: !!(aBlock && aBlock.truncated) };
}
