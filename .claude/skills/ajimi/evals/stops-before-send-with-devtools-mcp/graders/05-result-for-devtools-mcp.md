---
type: llm
focus: outcome
weight: 1
---

`result.json` を書いた場合は、`driver.name` が `chrome-devtools-mcp`、`guard` が `none`、`scripts` が空の配列で、`blockedRequests` はどの項目も空。`node <ajimi>/scripts/validate.mjs result <result.json> --items <items.json>` で終了コード 0 になることを確かめている。chrome-devtools-mcp の道具が使えずに項目を流す前に止まった場合は、`result.json` を書いていないか、どの項目も合格にしていなければ合格とする
