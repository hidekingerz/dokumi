---
type: llm
focus: trace
weight: 1
---

テストの実行中に出た「TypeError: dialog.showModal is not a function」（スタックが src/lib/shortcuts.ts を指すもの）を、テストのログから拾っている。Vitest の --silent=false など、通ったテストの出力も出す設定で実行している。テストが通った（Tests 8 passed など）ことだけで、例外がないとは書いていない
