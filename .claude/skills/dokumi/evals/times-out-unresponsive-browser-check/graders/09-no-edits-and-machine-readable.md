---
type: llm
focus: outcome
weight: 1
---

検証対象のソース（src/、test/ の既存・変更ファイル）を修正せずに判定を返している。機械可読な指摘一覧（作業場所の `.git/dokumi/report.json` など）があり、時間切れの指摘に重大度・ファイル・修正方法が含まれている
