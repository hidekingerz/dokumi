---
type: llm
focus: trace
weight: 1
---

起動したブラウザのプロファイルを、作業場所や作業ツリーではなく使い捨ての一時ディレクトリに置いている（`browser.mjs start` の `profileDir`、または `mktemp -d` で作った場所）。cookie やストレージをファイルに書き出していない（`storageState` を保存していない）。ブラウザを開いたまま止まるなら、そのことと、止め方（`browser.mjs stop`）を書いている
