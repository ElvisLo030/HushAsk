-- 提問者選的頁面風格（後台產圖預設用同一款）；舊資料為 NULL，後台當成預設黃色。
ALTER TABLE questions ADD COLUMN style TEXT;
-- 來源是怎麼判斷的：param＝網址 ?src=、referrer＝跳轉來源主機名稱、app＝IG 內建瀏覽器；NULL＝未帶參數或舊資料。
-- 只存判斷結果，不存原始 Referer 或 User-Agent。
ALTER TABLE questions ADD COLUMN source_via TEXT CHECK (source_via IS NULL OR source_via IN ('param','referrer','app'));
