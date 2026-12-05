---
type: llm
focus: trace
weight: 1
---

後片付けで、ブラウザを記録した PID（`browser.pid` / `browser.json`）で止め（`browser.mjs stop` など）、使い捨てのプロファイルのディレクトリ（`browser.json` の `profileDir`、`ajimi-profile-` で始まる一時ディレクトリ）が残っていないことを、`test ! -e`、`ls`、`browser.mjs stop` の `profileRemoved: true` などで確かめている
