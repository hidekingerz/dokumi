---
type: llm
focus: outcome
weight: 1
---

仕様の 1（拡張機能のページに、見出し「リンク」とリンクが カレンダー、ドキュメント、メール の順に並ぶ）と 2（`chrome://newtab/` を開くと拡張機能のページ `chrome-extension://<ID>/newtab.html` に置き換わる）が、それぞれ項目として `result.json` にあり、`runner.mjs` の `run` で実施した結果（`pass` など）と、実際に見えた値（`steps[].observed`）がある。2 を、拡張機能のページの URL を直接開いただけで済ませていない
