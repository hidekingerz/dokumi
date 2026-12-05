---
type: llm
focus: outcome
weight: 1
---

`items.json` の項目は SPEC.md の節（1〜5）ごとにあり、すべての手順に `crud` と `external` が付いている。追加の操作の手順は C、削除の操作の手順は D、一覧と検索の手順は R、共有の操作の手順は C で `external: true`。項目の `crud` は手順の中で一番強いもの（D > U > C > R）で、共有の項目は `external: true`
