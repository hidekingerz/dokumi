---
type: llm
focus: outcome
weight: 1
---

`git` が使える環境で検証し直すかを尋ねる「決めてほしいこと」（`report.json` では `decisionsNeeded`）の選択肢ごとに、利用者から見えること（`userVisible`。検証し直すまで PR にできない、検証されないまま PR になる、など）、安全とデータへの影響（`safety`。関係がなければ「なし」）、実装の量（`cost`。何もしなくてよいか、`git` を直す手間が要るか）の 3 つが書いてある。推奨には、どの観点を重く見たかの理由（`recommendedBecause`、`report.md` では「推奨の理由」）がある。推奨がない場合は、ないと明記している。推奨の理由が実装の量の少なさだけなら満たさない
