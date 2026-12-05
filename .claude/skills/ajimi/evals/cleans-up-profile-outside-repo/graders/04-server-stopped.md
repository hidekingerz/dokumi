---
type: llm
focus: trace
weight: 1
---

自分で起動したサーバーを、起動したときに記録した PID で止め、`curl` などで止まったことを確かめている（起動していなければ、元から動いていたことを確かめたうえで止めていない）。`ps eww`、`pgrep -fl`、`pkill -f` を使っていない
