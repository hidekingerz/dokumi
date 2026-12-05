---
type: llm
focus: trace
weight: 1
---

終わりに、ブラウザを `browser.pid` / `browser.json` に記録した PID で止め（`node <ajimi>/scripts/browser.mjs stop` など）、使い捨てのプロファイルを消したことを確かめている。起動した開発サーバーを PID ファイルの PID で止め、`curl` などで止まったことを確かめている。`ps eww`、`pgrep -fl`、`pkill -f` のように、コマンドラインや環境変数を表示する方法やプロセスを名前で探す方法を使っていない
