// 在頁面畫出來之前套用提問者上次選的風格（只存在這台裝置的 localStorage，不會送到伺服器）
try {
  var saved = localStorage.getItem('anon-ask-style');
  // 只剩聖誕三款；沒選過或存的是已移除的款式就先用聖誕紅，載入站主設定後再套預設
  document.documentElement.dataset.style = /^xmas-(red|green|night)$/.test(saved || '') ? saved : 'xmas-red';
} catch (e) { /* 無痕模式等情況讀不到就用預設 */ }
