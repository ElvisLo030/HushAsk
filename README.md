# 悄問 HushAsk

一個可以自己架設的匿名提問箱。朋友不用登入就能發問，你可以在後台回覆、封存，或把問答做成 IG 限動與貼文圖片。

悄問能從 `t.co` 等跳轉來源推測哪些問題來自 X／Twitter。後台會把推測結果和明確標記的來源分開顯示。

[部署到 Cloudflare](docs/DEPLOY.md) · [資料與隱私](docs/設計說明.md) · [開發指引](AGENTS.md)

## 快速開始

需要 Node.js 22.19.0 以上與 npm。在專案根目錄安裝相依套件並啟動服務。

```sh
npm ci
npm start
```

`npm start` 首次會建立 `.dev.vars`、套用本機 D1 遷移，並啟動網站。用編輯器開啟 `.dev.vars`，自行查看 `ADMIN_PASSWORD` 並用它登入後台。請將 `.dev.vars` 留在本機。

| 頁面 | 本機網址 |
| --- | --- |
| 提問頁 | [http://127.0.0.1:8788/](http://127.0.0.1:8788/) |
| 管理後台 | [http://127.0.0.1:8788/admin/](http://127.0.0.1:8788/admin/) |

可以先送一題，再到後台查看、試寫回覆並下載圖片。提問頁的人機驗證需要連線至 Cloudflare Turnstile。按 `Ctrl+C` 停止服務。完成初始化後，可用 `npm run dev` 直接啟動。新增遷移後，再跑一次 `npm start` 套用到本機資料庫。

## X／Twitter 短網址與來源偵測

**延續個人部落格的做法，從跳轉來源辨識 X／Twitter。** 如果分享網址沒有帶 `?src=`，瀏覽器又有提供跳轉來源，提問站會以主機名稱完全相符的方式辨識 X／Twitter。從 `t.co` 短網址跳入，也可在後台歸為 X 並標示「依跳轉來源推測」。同樣可辨識 `x.com`、`twitter.com` 及程式列出的 `www.`、`mobile.` 版本。

若要在分享時明確標記來源，可以從後台複製下列連結。

| 分享位置 | 路徑 |
| --- | --- |
| Instagram 公開 | `/?src=ig` |
| Instagram 摯友 | `/?src=igcf` |
| X／Twitter | `/?src=x` |

優先順序是 `?src=` → 跳轉來源 → Instagram App 線索 → 未帶參數（`direct`）。有填但無法辨識的 `src` 會歸為 `other`。瀏覽器或 App 可能省略跳轉來源，無參數的 X 連結此時可能歸為 `direct`。Instagram 跳轉來源與 App 線索只能推測是 Instagram，摯友需要用 `?src=igcf`。這些分類用於後台統計。

個人部落格由 Worker 讀取 HTTP `Referer`，預設比對 `t.co` 與 `x.com`。提問站由瀏覽器從 `document.referrer` 擷取主機名稱，再交給伺服器比對擴充後的名單。測試涵蓋 `t.co` 歸類、網址參數優先、Instagram App 線索及相似主機名稱排除。

[來源判斷](lib/sources.js) · [離線來源測試](tests/sources.test.mjs) · [API 測試](tests/api.test.mjs)

## 在後台自訂標題

登入 `/admin/`，在「分享連結」展開「頁面與分享標題」，填好後按「儲存標題」。兩欄都可以留空，各限 80 字。

| 欄位 | 顯示位置 | 留空時 |
| --- | --- | --- |
| 頁面標題 | 提問頁大標題、瀏覽器分頁 | 使用 `wrangler.toml` 的 `PROMPT` |
| 分享標題 | 社群預覽的 `og:title` 與 `twitter:title` | 沿用實際頁面標題 |

例如，頁面可以叫「週末問答箱」，分享時顯示「這星期想問我什麼？」。儲存後重新開啟頁面就會生效，不用重新部署。社群平台可能暫時沿用舊的預覽。

## 其他設定

`wrangler.toml` 提供通用設定。`PROMPT` 是提問頁提示語，`DEFAULT_STYLE` 是初始風格，`SITE_LABEL` 印在分享圖底部，`OWNER_NAME` 透過公開的 `/api/profile` API 回傳。`TURNSTILE_SITE_KEY` 是公開的人機驗證金鑰，正式環境的金鑰設定見[部署說明](docs/DEPLOY.md)。

本機管理密碼可在 `.dev.vars` 修改，至少需要 8 字元，修改後重新啟動服務。變更 `SESSION_SECRET` 會讓既有登入失效。

## 風格與回覆圖片

提問頁有聖誕紅、聖誕綠、平安夜三種風格。提問者選的風格會隨題目儲存，後台製作回覆圖片時會先套用該風格，也可以手動切換。PNG 可輸出為 IG 限動 9:16（1080 × 1920）或貼文 3:4（1080 × 1440）。

網站自行提供 jf 粉圓體（Huninn），採用 SIL Open Font License 1.1。[字型專案](https://github.com/justfont/Huninn)、[授權檔](public/assets/fonts/OFL.txt)。

## 測試與部署

先讓 `npm start` 啟動的服務繼續運行，再另開終端機從專案根目錄執行 API 測試。

```sh
npm test
```

測試會登入本機後台並寫入題目及測試圖片，並暫時修改標題後還原，使用本機 D1、R2 與 Turnstile 測試金鑰，需要連線至 Turnstile。

若只要驗證來源分類，可以直接執行 `node --test tests/sources.test.mjs`。這組測試可離線執行，不需要啟動服務。

`npm run build` 會產生 `dist/`，並替換靜態資源網址中的 `?v=dev`。設定好目標 Cloudflare Pages 專案及資源後，用 `npm run deploy` 建置並部署。步驟見[部署說明](docs/DEPLOY.md)。

## 專案結構

| 路徑 | 用途 |
| --- | --- |
| `public/` | 提問頁、管理後台和瀏覽器端圖片繪製 |
| `functions/` | Pages Functions API 與 middleware |
| `lib/` | 來源分類、登入、頻率限制與人機驗證 |
| `migrations/` | D1 資料庫遷移 |
| `scripts/` | 本機初始化與靜態檔建置 |
| `tests/` | 來源分類與本機 API 測試 |
