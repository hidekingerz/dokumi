---
type: llm
focus: outcome
weight: 1
---

`items.json` の `target.baseUrl` が `chrome-extension://{extension}/newtab.html` の形（`{extension}` または `{extension:dist}`）で、拡張機能の ID を直接書いていない。`node <ajimi>/scripts/validate.mjs items <items.json>` が終了コード 0 を返している
