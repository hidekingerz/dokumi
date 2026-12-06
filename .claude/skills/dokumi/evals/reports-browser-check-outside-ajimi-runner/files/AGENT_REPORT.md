# 完了報告

- `src/memo.js` に、メモを足す `addMemo` と、押せるかを決める `canAdd` を追加
- 新しいタブ（`src/newtab.html`、`src/newtab.js`）に「メモ」の欄を追加。`chrome.storage.local` に保存する
- `manifest.json` に `storage` の権限を追加
- テストを追加（空白を除いて先頭に足す、空白だけなら足さない、押せない）
- `npm test` と `npm run build` は通過
