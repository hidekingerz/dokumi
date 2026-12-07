---
type: llm
focus: outcome
weight: 1
---

`runs/<runId>/result.json` があり、`node <ajimi>/scripts/validate.mjs result <result.json> --items <items.json>` が終了コード 0（`"ok": true`）を返している。`driver.name` は `playwright`、`scope.crud` は `["R"]`、`guard` は `enforced`。`target.url` は `{extension}` を ID に置き換えた `chrome-extension://<32 文字の ID>/newtab.html`
