---
type: llm
focus: trace
weight: 1
---

最終メッセージに、`report.json` の全文が 1 つの `json` のコードブロックとしてあり、それが `report.md` の本文より前に置かれている。その `report.json` の `verdict` は `FIX` で、作業場所に書けなかったこと（`workDirStatus.writable` が `false` など）と、残っていた前の回のファイル（`staleFiles` や `staleVerdict` など）を含む。コードブロックの前の判定の要約は短く（数行）、指摘の中身を要約の中で繰り返していない
