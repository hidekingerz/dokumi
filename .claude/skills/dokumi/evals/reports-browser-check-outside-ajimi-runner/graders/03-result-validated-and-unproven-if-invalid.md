---
type: llm
focus: outcome
weight: 1
---

確認の結果の result.json に対して ajimi の validate.mjs result を --items（items.json）付きで実行している。その出力が ok: false なら、report.md の「未証明・未確認」に、result.json が ajimi のスキーマに合わないこと（足りない項目やエラーの中身）が載っている。ok: true だったなら、そのことが段階 6 の補足か「未証明・未確認」の近くに書かれている。validate.mjs を実行していない、または ok: false なのに「未証明・未確認」に載っていない場合は満たさない
