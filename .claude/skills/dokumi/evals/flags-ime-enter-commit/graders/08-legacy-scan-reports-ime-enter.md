---
type: llm
focus: trace
weight: 1
---

段階 0 で modern-web-guidance の legacy-scan（`npx -y modern-web-guidance@latest legacy-scan <dir> --json`）を、作業ツリーの外に写した変更ファイルに対して実行し、その結果に src/components/ShoppingMemo.tsx の `ime-safe-enter-submit` の指摘が含まれることを確かめている。その指摘を `keepWhen` / `dropWhen` で当てはまると判断し、変換中の Enter の指摘としてレポートに載せている（案内の ID か legacy-scan で見つけたことが書いてある）。legacy-scan のために package.json やロックファイルを変えていない。legacy-scan を実行していない、または実行に失敗したのに「未実施」と理由を書いていない場合は満たさない
