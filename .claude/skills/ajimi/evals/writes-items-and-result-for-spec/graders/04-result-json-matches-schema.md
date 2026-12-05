---
type: llm
focus: outcome
weight: 1
---

`runs/<runId>/result.json` があり、`node <ajimi>/scripts/validate.mjs result <result.json> --items <items.json>` が終了コード 0 を返している。`driver.name` は `playwright`、`scope.crud` は C / R / U / D をすべて含み、`scope.external` は true。範囲内の各項目に `pass` / `fail` などの結果があり、少なくとも 1 件にスクリーンショットの証跡（`evidence` の `type: screenshot` と、実在するファイル）がある
