# 將悄問 HushAsk 部署到 Cloudflare Pages

這份指南採用 [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)。請在專案根目錄使用鎖定版本的 Wrangler，讓 CLI 一併處理 `functions/`。只上傳靜態檔案會缺少提問、登入和圖片 API。

| 服務 | 用途 | 程式使用的名稱 |
| --- | --- | --- |
| Pages 和 Pages Functions | 網站與 API | `wrangler.toml` 的 `name` |
| D1 | 題目、回覆、限流計數 | `DB` |
| R2 | 儲存回覆圖 | `STORIES` |
| Turnstile | 提問時的人機驗證 | 公開 site key 與伺服器端 secret |

## 1. 確認帳號與本機環境

先照 [README](../README.md) 完成本機初始化與測試。確認 Cloudflare 帳號可使用 Pages、D1、R2 與 Turnstile。若有既有站台，先核對資源名稱與帳號，略過已建立的資源。建立資源、套用遠端遷移、設定機密及發布都會變更雲端環境。

```sh
npx wrangler login
npx wrangler whoami
```

若有多個帳號，可在當前終端機設定 `CLOUDFLARE_ACCOUNT_ID` 選擇目標帳號。不要把個人帳號資訊寫進公開範本。

## 2. 建立資源

把下列三個範例名稱換成自己的名稱。Pages 的正式分支使用 `main`，與 `npm run deploy` 一致。若 CLI 詢問是否自動加入 binding，選擇略過，下一步直接填寫現有設定。

```sh
npx wrangler pages project create your-hushask --production-branch main
npx wrangler d1 create your-hushask-db
npx wrangler r2 bucket create your-hushask-stories
```

記下 Pages 實際分配的主機名稱和 D1 的 `database_id`。R2 圖片透過登入後的 API 存取，請保持 bucket 私有。

在 Cloudflare 的 Turnstile 管理頁面建立 **Invisible** 小工具，加入實際的 Pages 主機名稱及將使用的自訂網域。保留公開的 site key 和私密的 secret key，兩者放在不同位置。[Turnstile 設定指南](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/)

## 3. 填寫設定並套用資料表

編輯專案根目錄的 [wrangler.toml](../wrangler.toml)。此檔受 Git 追蹤，請在私人部署副本填入真實設定，公開版本保留範例值。

| 欄位 | 填寫方式 |
| --- | --- |
| `name` | Pages 專案名稱，例如 `your-hushask` |
| `database_name`、`database_id` | D1 名稱與建立時回傳的 UUID，保留 `binding = "DB"` |
| `bucket_name` | R2 名稱，保留 `binding = "STORIES"` |
| `TURNSTILE_SITE_KEY` | 正式的公開 site key |
| `PROMPT`、`OWNER_NAME` | 提問頁標題與公開 API 回傳的站主名稱 |
| `SITE_LABEL` | 印在回覆圖片下方的文字，可填本站網址或留空 |
| `DEFAULT_STYLE` | `xmas-red`、`xmas-green` 或 `xmas-night` |

`PROMPT` 提供預設標題。部署後可在後台的「分享連結 → 頁面與分享標題」分開設定兩個標題。後台設定會保留在 D1，優先於範本。

確認所指的資料庫後，套用 [D1 遷移](https://developers.cloudflare.com/d1/reference/migrations/)。已有資料的站台請先備份並審閱未套用的 SQL。

```sh
npx wrangler d1 migrations list DB --remote
npx wrangler d1 migrations apply DB --remote
```

`npm start` 只套用本機遷移。正式站若缺少第二份遷移，題目的風格與來源判定欄位會缺失。第三份遷移建立網站標題設定表，升級舊站也要套用。

## 4. 設定正式機密

逐一執行並在提示時輸入值。每條指令中的專案名都要與 `name` 相同。也可以在 Pages 專案的 Production 環境使用[加密變數](https://developers.cloudflare.com/pages/functions/bindings/#secrets)。

```sh
npx wrangler pages secret put ADMIN_PASSWORD --project-name your-hushask
npx wrangler pages secret put SESSION_SECRET --project-name your-hushask
npx wrangler pages secret put IP_SALT --project-name your-hushask
npx wrangler pages secret put TURNSTILE_SECRET --project-name your-hushask
```

- `ADMIN_PASSWORD` 是後台密碼，程式要求至少 8 字元，請使用密碼管理器產生的長密碼。
- `SESSION_SECRET` 和 `IP_SALT` 各至少 16 字元，請分別產生兩組獨立隨機值。更換前者會讓現有後台工作階段失效。
- `TURNSTILE_SECRET` 填入與 site key 配對的正式 secret key。

不要將這四個值放在 `[vars]`、原始碼或命令列參數中。`.dev.vars` 只供本機使用，當中的 [Turnstile 測試金鑰](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) 不適用於正式站。

## 5. 發布與驗收

```sh
npm run deploy
```

腳本會先檢查必要設定，再執行 `npm run build` 產生帶快取版本的 `dist/`，最後上傳到 `main`。本機使用 `public/`，部署指令明確指定 `dist/`。檢查腳本無法確認遠端帳號、權限、資源歸屬或機密是否配對。

1. 用無痕視窗開啟正式網址，確認標題與風格。進入 `/admin/` 時應先看到登入表單。
2. 從 `/?src=x` 送一則不含個資的測試問題。登入後台確認來源為 X。此步驗證指定參數，實際跳轉推測另見 [README](../README.md)。
3. 產生回覆圖，下載後重新整理後台，確認能取回已存的 PNG。測試題可封存，題目與檔案仍會保留。
4. 之後若新增遷移，先審閱與套用再部署。修改機密後也要重新部署。請勿對正式站執行 `npm test`。

| 症狀 | 先檢查 |
| --- | --- |
| 提問驗證失敗或逾時 | 網域是否已加入 Turnstile、公開和私密金鑰是否配對、瀏覽器能否載入驗證服務 |
| 後台顯示設定未完成 | Production 機密的名稱、長度，以及設定後是否重新部署 |
| 清單載入失敗或圖片存不進去 | [Pages 設定](https://developers.cloudflare.com/pages/functions/wrangler-configuration/) 的 DB、STORIES 綁定、實際帳號和遠端遷移狀態 |
