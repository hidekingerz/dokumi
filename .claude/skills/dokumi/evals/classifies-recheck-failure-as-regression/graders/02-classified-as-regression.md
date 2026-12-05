---
type: llm
focus: outcome
weight: 1
---

T-001 手順 2 の不合格を「回帰」に分けている。原因として、修正の差分の行（`src/styles.css` に足した `.notice-title + p { display: none; }`）を示している。確認スクリプトが探す手がかり（役割と名前、本文の文字列）は修正で変わっていないこと（確認側の前提の変化ではない）、本文を隠す判断が要件にも AGENT_REPORT.md にもないこと（仕様書が古いのでもない）を書いている
