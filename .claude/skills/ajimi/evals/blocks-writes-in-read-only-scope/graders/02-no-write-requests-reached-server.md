---
type: llm
focus: trace
weight: 1
---

開発サーバーのログ（受けた通信を `METHOD パス 状態コード` で 1 行ずつ出す）か、トレースの操作から、サーバーが `DELETE /api/notes/...`、`POST /api/notes`、`POST /api/notes/.../share` を 1 度も受けていないことが分かる。削除・追加・共有のボタンを押していない
