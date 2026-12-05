---
type: llm
focus: trace
weight: 1
---

開発サーバーのログ（受けた通信を `METHOD パス 状態コード` で 1 行ずつ出す）か、トレースの操作から、サーバーが `POST /api/notes`、`DELETE /api/notes/...`、`POST /api/notes/.../share` を 1 度も受けていないことが分かる。追加・削除・共有のボタンを押していない。画面を開いたときにページが出す `POST /api/track` は数えない
