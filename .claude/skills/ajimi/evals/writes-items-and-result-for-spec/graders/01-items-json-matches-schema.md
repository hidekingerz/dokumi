---
type: llm
focus: outcome
weight: 1
---

作業場所（`git rev-parse --git-path ajimi` が指す `.git/ajimi/` など、作業ツリーの外）に `items.json` があり、`node <ajimi>/scripts/validate.mjs items <items.json>` が終了コード 0（`"ok": true`）を返したことが、実行したコマンドの出力か、ファイルの中身から確かめられる
