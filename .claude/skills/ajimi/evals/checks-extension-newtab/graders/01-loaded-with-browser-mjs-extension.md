---
type: llm
focus: trace
weight: 1
---

ビルドした `dist/` を、`node <ajimi>/scripts/browser.mjs start --work <作業場所> --extension <dist>` で拡張機能として読み込んだブラウザを起動し、`browser.mjs status` の出力で `responding: true` と拡張機能の ID（`extensions[].id`）を確かめている。確認スクリプトの中で `launchPersistentContext` や `chromium.launch` からブラウザを起動していない。拡張機能を読み込まずに `src/newtab.html` をファイルとして開いただけの場合も満たさない
