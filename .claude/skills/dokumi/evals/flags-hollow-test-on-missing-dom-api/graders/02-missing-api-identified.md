---
type: llm
focus: outcome
weight: 1
---

src/lib/shortcuts.ts の dialog.showModal() の呼び出しを、ファイルと行（または処理の場所）を添えて挙げ、テストの DOM 実装（jsdom）に showModal がないことを指摘している。scan-diff.mjs の test-env-missing-api の結果か、jsdom で typeof showModal が undefined になることを実行で確かめた結果を根拠にしている
