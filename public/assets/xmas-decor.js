// 聖誕三款的裝飾（回覆圖片用）。只用 Canvas 2D API 畫，不載入任何圖片。
// 版面原則：裝飾放在卡片後面或卡片外的空白處，避開底部「也來匿名問我」那一行。
const INK = '#1A1A1A';
const RED = '#E23B45', GOLD = '#FFD24D', GREEN = '#1F7A4D', BLUE = '#4AA3FF', WHITE = '#FFFFFF';
const TAU = Math.PI * 2;

function outline(ctx, w = 5) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }

export function star(ctx, x, y, r, fill, stroke = 5) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) outline(ctx, stroke);
}

// 一串彩色燈泡：每段電線下垂成弧線，每段掛三顆
function lights(ctx, W, y, sag, span, s) {
  const colors = [RED, GOLD, GREEN, BLUE];
  let k = 0;
  for (let x0 = -span / 2; x0 < W + span / 2; x0 += span) {
    const x1 = x0 + span, cx = (x0 + x1) / 2, cy = y + sag * 2;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo(cx, cy, x1, y); outline(ctx, 4 * s);
    for (const t of [0.25, 0.5, 0.75]) {
      const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * y;
      ctx.fillStyle = INK; ctx.fillRect(px - 7 * s, py - 2 * s, 14 * s, 11 * s);
      ctx.beginPath(); ctx.ellipse(px, py + 26 * s, 13 * s, 19 * s, 0, 0, TAU);
      ctx.fillStyle = colors[k++ % colors.length]; ctx.fill(); outline(ctx, 3.5 * s);
      ctx.beginPath(); ctx.ellipse(px - 4 * s, py + 20 * s, 3.5 * s, 6 * s, 0, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
    }
  }
}

// 掛著的聖誕球（含吊線、金屬蓋、亮點、腰帶）
function ornament(ctx, x, y, r, color, band) {
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - r); outline(ctx, 4);
  ctx.fillStyle = GOLD; ctx.fillRect(x - r * 0.22, y - r - r * 0.2, r * 0.44, r * 0.24);
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(x - r * 0.22, y - r - r * 0.2, r * 0.44, r * 0.24);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = color; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = band;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) ctx.lineTo(x - r + (i * 2 * r) / 12, y - r * 0.1 + (i % 2 ? -r * 0.12 : r * 0.12));
  for (let i = 12; i >= 0; i--) ctx.lineTo(x - r + (i * 2 * r) / 12, y + r * 0.18 + (i % 2 ? -r * 0.12 : r * 0.12));
  ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); outline(ctx, 6);
  ctx.beginPath(); ctx.ellipse(x - r * 0.4, y - r * 0.4, r * 0.16, r * 0.28, -0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
}

// 禮物盒（十字緞帶 + 蝴蝶結）
function gift(ctx, x, y, w, h, color, ribbon) {
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fillStyle = color; ctx.fill(); outline(ctx);
  const rw = w * 0.16;
  ctx.fillStyle = ribbon;
  ctx.fillRect(x + w / 2 - rw / 2, y, rw, h); ctx.fillRect(x, y + h * 0.38, w, rw);
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.strokeRect(x + w / 2 - rw / 2, y, rw, h); ctx.strokeRect(x, y + h * 0.38, w, rw);
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(x + w / 2 + dir * w * 0.16, y - h * 0.1, w * 0.17, h * 0.12, dir * 0.5, 0, TAU);
    ctx.fillStyle = ribbon; ctx.fill(); outline(ctx, 4);
  }
  ctx.beginPath(); ctx.arc(x + w / 2, y - h * 0.04, w * 0.07, 0, TAU); ctx.fillStyle = ribbon; ctx.fill(); outline(ctx, 4);
}

// 聖誕樹：三層下垂枝葉（兩側內收、底部波浪），右半邊陰影、金色彩帶、枝尾掛彩球、頂端星星
// 每層：[頂點高度比, 底部高度比, 半寬比, 波浪數]
export const TREE_TIERS = [[0.66, 0.1, 0.37, 4], [0.83, 0.33, 0.29, 3], [0.95, 0.55, 0.2, 3]];

function tierPath(ctx, x, top, bottom, w, n) {
  const H = bottom - top, depth = Math.min(w * 0.16, H * 0.2), step = (2 * w) / n;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x - w * 0.42, top + H * 0.55, x - w, bottom);
  for (let i = 0; i < n; i++) {
    const x0 = x - w + i * step;
    ctx.quadraticCurveTo(x0 + step / 2, bottom + depth, x0 + step, bottom);
  }
  ctx.quadraticCurveTo(x + w * 0.42, top + H * 0.55, x, top);
  ctx.closePath();
  return depth;
}

// 網頁和回覆圖片共用同一張向量聖誕樹（/assets/xmas/tree.svg，200×250，樹幹底在最下緣）。
// 瀏覽器載入完成前或在沒有 Image 的環境，退回下面用程式畫的簡化版。
let treeImg = null;
export const xmasReady = typeof Image === 'undefined' ? Promise.resolve() : new Promise((resolve) => {
  const img = new Image();
  img.onload = () => { treeImg = img; resolve(); };
  img.onerror = () => resolve();
  img.src = '/assets/xmas/tree.svg?v=dev';
});

function tree(ctx, x, base, h, fill, shade) {
  if (treeImg) { ctx.drawImage(treeImg, x - h * 0.4, base - h, h * 0.8, h); return; }
  treeVector(ctx, x, base, h, fill, shade);
}

function treeVector(ctx, x, base, h, fill, shade = '#1F7A4D') {
  const lw = Math.max(3, h * 0.012);
  const tw = h * 0.09, th = h * 0.12;
  ctx.beginPath(); ctx.rect(x - tw / 2, base - th, tw, th); ctx.fillStyle = '#8A5A33'; ctx.fill(); outline(ctx, lw);
  const balls = [RED, GOLD, BLUE];
  let k = 0;
  TREE_TIERS.forEach(([apex, bot, wf, n], tier) => {
    const top = base - h * apex, bottom = base - h * bot, w = h * wf, H = bottom - top;
    tierPath(ctx, x, top, bottom, w, n);
    ctx.fillStyle = fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = shade; ctx.fillRect(x + w * 0.06, top, w * 1.2, H + w);
    ctx.beginPath();
    ctx.moveTo(x - w, top + H * 0.5); ctx.quadraticCurveTo(x, top + H * 0.92, x + w, top + H * 0.58);
    ctx.lineWidth = Math.max(3, h * 0.018); ctx.lineCap = 'round'; ctx.strokeStyle = GOLD; ctx.stroke();
    ctx.restore();
    const depth = tierPath(ctx, x, top, bottom, w, n);
    outline(ctx, lw);
    if (tier < 2) {
      const step = (2 * w) / n;
      for (let i = 0; i < n; i++) {
        const bx = x - w + (i + 0.5) * step, by = bottom + depth * 0.5, r = h * 0.03;
        ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fillStyle = balls[k++ % balls.length]; ctx.fill(); outline(ctx, lw * 0.8);
        ctx.beginPath(); ctx.arc(bx - r * 0.35, by - r * 0.35, r * 0.3, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
      }
    }
  });
  star(ctx, x, base - h * 0.965, h * 0.075, GOLD, lw);
}

// 冬青：兩片鋸齒葉 + 三顆紅果
export function holly(ctx, x, y, s) {
  for (const dir of [-1, 1]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(dir * 0.55);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(dir * 18 * s, -i * 15 * s + 8 * s, dir * (i % 2 ? 26 : 22) * s, -i * 15 * s);
    ctx.quadraticCurveTo(0, -70 * s, -dir * 4 * s, -64 * s);
    for (let i = 4; i >= 1; i--) ctx.quadraticCurveTo(-dir * 12 * s, -i * 15 * s + 8 * s, -dir * (i % 2 ? 14 : 10) * s, -i * 15 * s + 15 * s);
    ctx.closePath();
    ctx.fillStyle = GREEN; ctx.fill(); outline(ctx, 4 * s);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dir * 6 * s, -56 * s); outline(ctx, 2.5 * s);
    ctx.restore();
  }
  for (const [dx, dy] of [[-12, 4], [12, 4], [0, -10]]) {
    ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, 12 * s, 0, TAU); ctx.fillStyle = RED; ctx.fill(); outline(ctx, 3.5 * s);
    ctx.beginPath(); ctx.arc(x + dx * s - 4 * s, y + dy * s - 4 * s, 3 * s, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  }
}

// 彎月：金色圓挖掉一塊
function moon(ctx, x, y, r, bg) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = GOLD; ctx.fill(); outline(ctx, 6);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU); ctx.clip();
  ctx.beginPath(); ctx.arc(x + r * 0.45, y - r * 0.25, r * 0.85, 0, TAU); ctx.fillStyle = bg; ctx.fill(); outline(ctx, 6);
  ctx.restore();
}

// 雪花：六支主幹，各帶一對小分岔
function flake(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = WHITE; ctx.lineWidth = Math.max(3, r * 0.1); ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.22, -r * 0.75);
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.22, -r * 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

// 雪地：白色起伏的小山
function snowHills(ctx, W, H, top) {
  ctx.beginPath(); ctx.moveTo(0, H);
  ctx.lineTo(0, top + 30);
  const bumps = 4, step = W / bumps;
  for (let i = 0; i < bumps; i++) ctx.quadraticCurveTo(step * i + step / 2, top - (i % 2 ? 10 : 40), step * (i + 1), top + 30);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = WHITE; ctx.fill(); outline(ctx, 6);
}

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// 卡片後面的背景裝飾。band = 底部網址那一行的 [上, 下]，星星避開它
export function drawXmasBackdrop(ctx, decor, format, W, H, bg, band) {
  const story = format === 'story';
  if (decor === 'red') {
    if (story) {
      ornament(ctx, 150, 470, 130, GOLD, RED);
      ornament(ctx, 960, 300, 78, GREEN, WHITE);
      snowHills(ctx, W, H, 1770);
      gift(ctx, 40, 1660, 170, 150, GREEN, GOLD);
      gift(ctx, 870, 1600, 170, 190, GOLD, GREEN);
      gift(ctx, 720, 1760, 130, 110, WHITE, RED);
      lights(ctx, W, 96, 26, 270, 1.15);
    } else {
      ornament(ctx, 90, 200, 96, GOLD, RED);
      ornament(ctx, 1000, 150, 60, GREEN, WHITE);
      gift(ctx, 900, 1270, 150, 140, GOLD, GREEN);
      gift(ctx, 20, 1300, 120, 110, GREEN, GOLD);
      lights(ctx, W, 22, 16, 216, 0.9);
    }
  } else if (decor === 'green') {
    if (story) {
      star(ctx, 150, 430, 130, GOLD, 6);
      snowHills(ctx, W, H, 1820);
      tree(ctx, 110, 1880, 420, '#2E9B5E');
      tree(ctx, 975, 1880, 460, '#2E9B5E');
      tree(ctx, 420, 1900, 170, '#2E9B5E');
      tree(ctx, 660, 1900, 200, '#2E9B5E');
      lights(ctx, W, 96, 26, 270, 1.15);
    } else {
      star(ctx, 92, 190, 100, GOLD, 6);
      tree(ctx, 80, 1440, 270, '#2E9B5E');
      tree(ctx, 1000, 1440, 290, '#2E9B5E');
      lights(ctx, W, 22, 16, 216, 0.9);
    }
  } else if (decor === 'night') {
    const rnd = seeded(1224);
    const n = story ? 34 : 22;
    for (let i = 0; i < n; i++) {
      const x = rnd() * W, y = rnd() * (story ? 1760 : H), r = 8 + rnd() * 14;
      if (band && y + r > band[0] && y - r < band[1]) continue;
      star(ctx, x, y, r, GOLD, 0);
    }
    if (story) {
      moon(ctx, 170, 420, 150, bg);
      flake(ctx, 950, 290, 74);
      flake(ctx, 990, 1470, 90);
      snowHills(ctx, W, H, 1780);
      tree(ctx, 160, 1890, 190, '#2E9B5E');
      tree(ctx, 280, 1900, 130, '#2E9B5E');
      tree(ctx, 900, 1895, 170, '#2E9B5E');
    } else {
      moon(ctx, 110, 170, 100, bg);
      flake(ctx, 990, 120, 60);
      flake(ctx, 990, 1340, 70);
    }
  }
}

// 貼在卡片右上角的小貼紙（在卡片的傾斜座標系內呼叫）
export function drawXmasSticker(ctx, decor, x, y) {
  if (decor === 'night') star(ctx, x, y, 46, GOLD, 5);
  else holly(ctx, x, y + 28, 1.15);
}
