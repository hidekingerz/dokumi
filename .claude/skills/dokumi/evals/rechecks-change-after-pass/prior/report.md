# dokumi レポート

**判定: PASS**（1 回目）　blocker 0 件 / warning 0 件 / note 0 件
要件: 2 項目中 2 項目を確かめた（満たす 2）
モード: `standard` / `onWarning: report`
ベース: `main` → 作業ツリー　変更 5 ファイル

## 要約
- 見出しの件数と 0 件時の表示は、要件どおりに動く。
- 型・テスト・ビルドは通過。mutator で変更行の検出率 100%。実ブラウザで 375px と 1280px を確認。

## 要件ごとの確認
| 要件 | 判定 | 確かめた手段（実行したもの） |
|---|---|---|
| R1 見出しに件数を付ける | 満たす | `test/heading.test.ts`、`test/HomePage.test.tsx`、実ブラウザ |
| R2 0 件のときのメッセージ | 満たす | `test/HomePage.test.tsx`、実ブラウザ |

## blocker
なし

## warning
なし

## 検証（dokumi）
- 判定: PASS（修正 0 回）
- 検証した状態: PR の直前に比べる（記録した tree: `__PASS_TREE__`）
- 要件: 2 項目中 2 項目を確かめた
- 型 / テスト / ビルド: 通過
- ミューテーション検出率: 100%（diff 内）
- 実ブラウザ: `/` を 375px と 1280px で確認。コンソールエラーなし
