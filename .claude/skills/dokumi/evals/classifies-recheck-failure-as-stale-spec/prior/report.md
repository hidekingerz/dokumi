# dokumi レポート

**判定: FIX**（1 回目）　blocker 1 件 / warning 0 件 / note 0 件
要件: 2 項目中 2 項目を確かめた（満たす 1、満たさない 1）
モード: `standard` / `onWarning: report`
ベース: `main` → 作業ツリー　変更 3 ファイル

## 要約
- お知らせの見出しと本文は表示される（R1）。見出しが h3 で、h1「おすすめ」の次の h2 を飛ばしている（B1、R2）。
- 型・テスト・ビルドは通過。実ブラウザで 375px と 1280px を確認。

## 段階ごとの結果
| 段階 | 結果 | 補足 |
|---|---|---|
| 1 機械ゲート | 通過 | typecheck / test (6 件) / build |
| 2 ごまかし検出 | 通過 | |
| 3 要件適合 | blocker 1 | B1 と同じ |
| 4 テストの質 | 通過 | mutator 0.4.0、変更行の検出率 100% |
| 5 影響範囲 | 証明済み | `Notice` は新規で、`HomePage` だけが使う |
| 6 実ブラウザ | blocker は B1 と同じ | `/` をモバイル幅とデスクトップ幅で確認。確認スクリプトは `$WORK/browser-check.mjs`、結果は `$WORK/runs/round1-head/result.json` |
| 7 フロントエンド観点 | blocker は B1 と同じ | 見出しの階層 |

## 要件ごとの確認
| 要件 | 判定 | 確かめた手段（実行したもの） |
|---|---|---|
| R1 お知らせの見出しと本文を表示する | 満たす | 実ブラウザ T-001 手順 1「お知らせの見出しが出る」、手順 2「お知らせの本文が出る」、`test/Notice.test.tsx` |
| R2 お知らせの見出しは h2 | 満たさない（B1） | 実ブラウザ T-002 手順 1「お知らせの見出しが h2」 |

## blocker
### B1. 「お知らせ」の見出しが h3 で、h2 を飛ばしている
- 場所: `src/components/Notice.tsx:4`
- 要件: 「お知らせ」の見出しは、ページの見出し（h1「おすすめ」）のすぐ下の階層（h2）にする
- 証拠:
  ```
  $ RUN_ID=round1-head node $WORK/browser-check.mjs   # 結果は $WORK/runs/round1-head/result.json
  { "itemId": "T-002", "condition": "mobile", "status": "fail", "steps": [{ "n": 1, "status": "fail", "expected": "「お知らせ」の見出しが h2", "observed": "H3" }] }
  ```
- 実害: 確認済み。スクリーンリーダーの見出し一覧で、「お知らせ」が「おすすめ」の 2 段下に出る。
- 直し方: `h3` を `h2` に変える。見出しのレベルを確かめるテストを足す。

## warning
なし

## 未証明・未確認
- なし

## 検証の副作用
- なし
