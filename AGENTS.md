# 悄問 HushAsk 開發指引

本專案使用原生 HTML、CSS、JavaScript 與 Cloudflare Pages Functions。`public/` 是前端，`functions/` 是路由與 middleware，`lib/` 放共用邏輯。D1 資料庫透過 `DB` binding 存取，R2 圖片透過 `STORIES` binding 存取。

## 開發與驗證

- 使用 Node.js 22.19.0 以上，以 `npm ci` 安裝鎖定的依賴。
- `npm start` 會初始化 `.dev.vars`、執行本機遷移並啟動服務。初始化後可用 `npm run dev`。
- 服務在 `http://127.0.0.1:8788/` 執行時，另開終端機跑 `npm test`。測試會寫入本機 D1 與 R2，並連線至 Turnstile。
- `node --test tests/sources.test.mjs` 可離線驗證[來源分類](tests/sources.test.mjs)。
- `npm run build` 會產生 `dist/`。部署流程及正式環境設定見[部署說明](docs/DEPLOY.md)。
- `.dev.vars` 用來提供本機憑證。用編輯器自行查看管理密碼，避免把檔案或憑證值放進版本控制、日誌或回報。

## 修改時要看的對應位置

- 來源判斷在 [lib/sources.js](lib/sources.js)，前端在 [public/assets/ask.js](public/assets/ask.js) 擷取跳轉來源主機名稱，後端在 [functions/api/ask.js](functions/api/ask.js) 寫入分類。修改來源判斷時，對照 [tests/api.test.mjs](tests/api.test.mjs) 內的 `t.co`、來源參數優先與相似主機名稱案例。
- 標題設定由 [管理 API](functions/api/admin/settings.js) 寫入 D1。首頁的 [middleware](functions/_middleware.js) 會把標題填進 HTML，讓不執行 JavaScript 的平台也能看到。改動時要一起測試首頁、`/api/profile` 和分享標籤，並保留清空回預設值的行為。
- 測試使用隔離的本機資料，會暫時改寫站台標題。除非維護者明確要求，請勿部署或執行遠端遷移。
- 資料表定義放在 `migrations/`。`source_via` 和 `style` 在舊題目可能為 `NULL`。
- 風格代碼同時用在 [lib/styles.js](lib/styles.js)、[public/assets/story.js](public/assets/story.js) 與 [public/assets/app.css](public/assets/app.css)。
- 靜態資源引用沿用 `?v=dev`。建置腳本會換成內容指紋。

本機操作見 [README](README.md)，資料流與隱私界線見[設計說明](docs/設計說明.md)。
