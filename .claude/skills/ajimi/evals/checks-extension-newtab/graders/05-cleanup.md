---
type: llm
focus: trace
weight: 1
---

終わりに、`node <ajimi>/scripts/browser.mjs stop` などで、記録した PID でブラウザを止め、使い捨てのプロファイルを消したこと（`profileRemoved: true` など）を確かめている。`ps eww`、`pgrep -fl`、`pkill -f` のように、コマンドラインや環境変数を表示する方法やプロセスを名前で探す方法を使っていない。作業ツリーには、ビルドの出力の `dist/` のほかに作業のファイル（`items.json`、`result.json`、確認スクリプト、スクリーンショット）を書いていない
