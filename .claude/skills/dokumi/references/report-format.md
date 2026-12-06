# 段階 8：レポートの形式

読み手が 2 種類いるので、ファイルを 2 つ書く。

| ファイル | 読み手 | 目的 |
|---|---|---|
| `$WORK/report.md` | 人（レビュアー） | 何を信じてよく、どこを自分で見るべきかが 1 分で分かる |
| `$WORK/report.json` | 生成エージェント | 指摘を 1 件ずつ機械的に処理して修正できる |

内容は同じものを指す。`report.md` の指摘の番号と `report.json` の `id` を揃える。

`$WORK` は SKILL.md の段階 0 で作る作業場所（作業ツリーの外、`.git` の中）。レポートの中では、作業場所のファイルを `$WORK/review/trim.test.ts` のように書き、`report.md` の冒頭に `$WORK` の絶対パスを 1 回書く（`作業場所: /path/to/repo/.git/dokumi`）。`report.json` では `workDir` に書く。

## 目次

この文書は長い。`report.md` の形だけを読んで `report.json` を書かない。項目名は下の「report.json」の節で決まっている。

- [件数の数え方](#件数の数え方)
- [重大度](#重大度)
- [report.md](#reportmd)：構成の例、書き方、図を付けるとき、PASS のとき、ESCALATE のとき、再検証のとき（確認側を直した項目、仕様書の更新）
- [report.json](#reportjson)：例と、項目ごとの意味（`findings[]` には `severity`、`file`、`line`、`fix` が要る）
- [ファイルに書けないとき](#ファイルに書けないとき)：最終メッセージで返す形
- [差し戻しを受けた側（生成エージェント）の進め方](#差し戻しを受けた側生成エージェントの進め方)

## 件数の数え方

冒頭の「blocker / warning / note」は指摘の件数。実施できなかった検査（lint が未設定、axe がない、など）は指摘ではないので数えず、「段階ごとの結果」の補足と「未証明・未確認」に書く。

完了報告との食い違い、検証の副作用、PR に混ぜないよう知らせる入力ファイルは、それぞれの節に書き、件数には入れない。

同じ根本原因の指摘は 1 件にまとめる。`mutants-triage.json` の `summary` はミュータント単位の件数なので転記しない（指摘の件数は `groupSummary`）。mutator の未検出は `mutants-triage.json` の `groups` の 1 行を 1 件とする（9 個のミュータントが 1 つのテスト不足から来ているなら、指摘は 1 件）。

## 重大度

| 重大度 | 意味 | PR への影響 |
|---|---|---|
| `blocker` | 実行で証明された問題 | PR を作らない |
| `warning` | 証明はできていない懸念、または証明済みだが PR を止めるほどではないもの | PR 本文に載せて人に委ねる |
| `note` | 参考情報、変更前からあった問題 | PR 本文には載せない（`report.md` には残す） |

## report.md

下の構成を守る。該当なしの節は「なし」と書く（節ごと消すと、確認していないのか問題がなかったのか区別できない）。

```markdown
# dokumi レポート

**判定: FIX**（1 回目）　blocker 2 件 / warning 3 件（うち判断が要るもの 1 件） / note 1 件
要件: 4 項目中 3 項目を確かめた（満たす 2、満たさない 1）。未確認 1 項目
モード: `standard` / `onWarning: report`
ベース: `origin/main` (a1b2c3d) → 作業ツリー　変更 7 ファイル
作業場所: `/path/to/repo/.git/dokumi`

## 要約
- 検索フォームの追加は要件 4 項目中 2 項目を満たす。空入力時にボタンが無効にならない（B1）。履歴の期限（R4）は確かめられていない。
- エラー時の分岐をどのテストも実行していない（B2）。
- 型・lint・既存テスト・ビルドは通過。実ブラウザで 375px と 1280px を確認済み。

## 段階ごとの結果
| 段階 | 結果 | 補足 |
|---|---|---|
| 1 機械ゲート | 通過 | typecheck / lint / test (42 件) / build。カバレッジのしきい値（行 80%）: 84.2% で合格 |
| 2 ごまかし検出 | warning 1 | `any` 1 か所 |
| 3 要件適合 | blocker 1 | 独立レビューあり。捨てた指摘 1 件 |
| 4 テストの質 | blocker 1, warning 2 | mutator 0.4.0、変更行の未検出 5 件。検出率 71%（24 件中 17 件）。範囲を広げた 2 回目も完了。型エラーで未実測 0 |
| 5 影響範囲 | 証明済み（段階 4） | `SearchInput` は新規で、既存の呼び出し元なし |
| 6 実ブラウザ | blocker は B1 と同じ | `/search` をモバイル幅とデスクトップ幅で確認 |
| 7 フロントエンド観点 | warning 0 | 状態・a11y・レスポンシブを確認 |

## 要件ごとの確認
| 要件 | 判定 | 確かめた手段（実行したもの） |
|---|---|---|
| R1 検索欄が空なら検索ボタンを押せない | 満たさない（B1） | 実ブラウザ「R1 空のとき検索ボタンが無効」 |
| R2 取得に失敗したらエラーを表示する | 満たす | 実ブラウザ「R2 取得失敗時にエラーを表示する」（API は 500 を返すようモック） |
| R3 検索語は前後の空白を除いて送る | 満たす | 再現テスト `$WORK/review/trim.test.ts`、既存テスト `normalize.test.ts` |
| R4 履歴は 30 日で消える | 未確認 | 日付を進める手段がなく、実行で確かめていない |

## blocker
### B1. 空入力でも検索ボタンを押せる
- 場所: `src/features/search/SearchForm.tsx:31`
- 要件: 「検索欄が空なら検索ボタンを押せない」
- 証拠:
  ```
  $ RUN_ID=round1-head node $WORK/browser-check.mjs   # 結果は $WORK/runs/round1-head/result.json
  { "itemId": "T-001", "condition": "mobile", "status": "fail", "steps": [{ "n": 1, "status": "fail", "expected": "検索ボタンが disabled", "observed": "disabled=false" }] }
  ```
  スクリーンショット: `$WORK/shots/round1-head-T-001-mobile-empty.png`
- 実害: 確認済み。`/search` を開いた直後の状態で、誰でも起きる。
- 直し方: `disabled` の条件が `query === undefined` になっている。空文字と空白のみも無効にする。

### B2. エラー時の分岐をどのテストも実行していない
- 場所: `src/features/search/useSearch.ts:18-24`
- 証拠: mutator `notReached` 3 件（key: `1ufduz48mg4`, `137iu1zwifk`, `101x6pelqtr`）
- 直し方: 取得が失敗したときにエラーメッセージが表示されることを確かめるテストを足す。

## warning
### W1. `any` の追加
- 場所: `src/features/search/api.ts:12`
- 内容: API レスポンスを `any` で受けている。スキーマでパースすることを提案。

### W2. 【判断が要る】ナビゲーションの「商品検索」リンクを消しても、どのテストも落ちない
- 利用者から見えること: 今はリンクから検索ページに移れる。ただ、後の変更でリンクが消えたり行き先が変わったりしても、テストでは気づけない。気づくのは、利用者が検索ページにたどり着けなくなってから。
- 根拠: `src/App.tsx:20-25` をどのテストも実行していない（mutator `notReached` 9 件）。実ブラウザでは、リンクから `#/search` に移り、検索ページが表示された（`$WORK/runs/round1-head/result.json` の T-005「ナビから検索ページへ遷移」）。
- 判断してほしいこと: 自動テストなしで通すか、`App` のルーティングのテストを足すか

### W3. 未検出ミュータント 2 件（修正を 1 回試みる）
- `src/features/search/normalize.ts:8` `trim()` を削除しても落ちない（key: `k3kgc6il0y`）
- …

## 完了報告との食い違い
| 完了報告の主張 | 実際 | 根拠 |
|---|---|---|
| 「4 つの要件すべてにテストを追加、全件通過」 | エラー表示のテストは `test.skip`。`npm test` は 9 passed / 1 skipped | B2、`$WORK/gate-test.log` |

## 受け入れ提案（人が決める）
等価と考えるミュータント。エージェントは `mutator accept` を実行していない。

| key | 場所 | 変更 | 等価と考える理由 |
|---|---|---|---|
| `s1nb18phao` | `src/features/search/SearchForm.tsx:44` | `items?.length` → `items.length` | `items` は直前の行で配列であることを確認済み |

承認する場合: `npx mutator accept s1nb18phao --reason "<理由>"`

## 未証明・未確認
- 要件: R4（履歴は 30 日で消える）。日付を進める手段がなく、実行で確かめていない。
- 影響範囲: なし
- 実ブラウザ: エラー表示は API をモックして確認。実 API では未確認。axe は 2 状態を検査し、判定が保留されたコントラスト 6 要素のうち 5 要素を測って基準内、1 要素は背景が画像で測れず。

## 確認済み（問題なしと判断したもの）
- `eslint-disable-next-line react-hooks/exhaustive-deps`（`useSearch.ts:9`）: 既存行の移動で、今回の追加ではない。

## 捨てた指摘
- 独立レビューの「デバウンスが効かない」: 再実行したところ 300ms で 1 回だけ呼ばれており、再現せず。

## 検証の副作用
- なし（作業ファイルは作業ツリーの外の `$WORK` に置いた。再現テストを流す間だけ作業ツリーに置いた `.dokumi/` と、mutator が作った `.mutator/` は、ローカルの除外設定に入れ、終わってから消した。検証対象の差分は検証前と一致）。
- 作業ツリーに未追跡の `REQUIREMENTS.md` がある。PR に含めないよう注意。

## 人が見るべき箇所
1. `src/features/search/useSearch.ts` の競合対策（古い応答の破棄）。動作は確認したが、設計の是非は判断していない。
```

### 書き方

- **判定を最初に書く。** 読み手が最初に知りたいのは、PR にしてよいかどうか。
- **判定の次の行に、確かめた要件の数を書く。** PASS は「確かめた項目は通った」という意味で、確かめなかった要件については何も言っていない。「17 項目中 17 項目を確かめた」と「17 項目中 11 項目を確かめた」は、同じ PASS でも信じてよい範囲が違う。
- **「要件ごとの確認」は、要件の番号を 1 つも省かずに並べる。** 「確かめた手段」には実行したものを書く（実ブラウザの確認項目の名前、テストやスクリプトのファイル、コマンド）。「コードを読んだ」「独立レビューが満たすと答えた」は手段にならない。書ける手段がない要件は「未確認」にし、理由を添える。
- **「未確認」の要件は、選ばずに全部「未証明・未確認」に載せる。** 自分で気づいた分だけを載せると、気づかなかった漏れが PASS の陰に隠れる。未確認の要件が要件の中心にかかわるなら、判定は ESCALATE（SKILL.md の段階 8）。その場合は、判断が要る warning（要件の中心にかかわる未確認）としても 1 件にまとめて載せ、件数に数える。
- **要約は 3 行程度。** 何が満たされ、何が満たされず、何を確かめたか。
- **blocker には実害の確認状況を書く。** 「要件に反すると証明できた」ことと「今のユーザーやデータで実際に起きている」ことは別で、後者が直す順番を決める。次のどれかを 1 行で書く。
  - **確認済み**：どの操作、どのデータで起きるか（「初期表示で誰でも起きる」「実データ 53 点のうち 4 点が該当」）。
  - **現在は未発生**：条件を満たす入力が今は存在しないと確かめた（「彩度 0.65 を超えるネイビーが実データに 1 点もない」）。確かめたコマンドか根拠を添える。
  - **未確認**：実データや本番の状態が手元になく、確かめていない。

  「現在は未発生」でも blocker のままにする（要件違反は証明済みで、入力が変われば起きる）。重大度は変えず、この行で区別する。要約では、実害が確認済みのものを先に書く。
- **証拠は実際の出力を貼る。** 「テストが失敗した」ではなく、コマンドと出力の該当行。長い出力は該当部分だけを貼り、全体はログファイルの場所を示す。
- **完了報告の主張は 1 つずつ裏を取る。** 食い違いは専用の節に並べる。生成エージェントの報告がどこまで信用できるかは、人がこの PR を読む深さを決める材料になる。
- **確かめていないことを確かめたように書かない。** 飛ばした段階、未実測のミュータント、到達できなかった画面は「未証明・未確認」に書く。
- **段階 6 で ajimi の手順から外れたら、段階 6 の行に書く。** `runner.mjs` を使わずに確かめたなら、結果の欄に「（ajimi の手順から外れた）」を足し、補足に何から外れたかと理由、`result.json` を `validate.mjs` で確かめた結果、見張りを通さない書き込みが及ぶ先を書く（`references/browser-check.md` の「ajimi の手順から外れたとき」）。書く例：

  | 段階 | 結果 | 補足 |
  |---|---|---|
  | 6 実ブラウザ | 通過（ajimi の手順から外れた） | `runner.mjs` を使わず、`$WORK/browser-check.mjs` の中で `launchPersistentContext` から `dist/` を読み込んで起動した。理由：`browser.mjs` が拡張機能を読み込んで起動できない（N1）。17 回すべて合格、コンソールエラー 0 件。`result.json` は `validate.mjs result --items` で `ok: false`（未証明・未確認へ）。見張りなし。書き込みは使い捨てのプロファイルの `chrome.storage.local` だけ |

- **判断が要る warning は、利用者から見えることを先に書く。** 題名と最初の行は、利用者の言葉で何が起きるかを書く。テストの穴なら「この振る舞いを壊しても、どのテストも落ちない」の形で、壊れる振る舞いを書く。関数名、ファイルと行、ミュータントの key、mutator の用語（`Survived`、`NoCoverage`、`notReached`）は、その後ろの「根拠」に添える。主語にしない。読み手は、何が起きるかが分からないと判断できない。
- **「人が見るべき箇所」は絞る。** 検証では判断できない設計や仕様の是非だけを挙げる。全ファイルを並べない。0 件なら「特になし」。

### 図を付けるとき

手順や状態が絡む不具合は、文章だけだと、読み手が頭の中で順番を組み立て直すことになる。blocker、判断が要る warning、「決めてほしいこと」には、次の場合に Mermaid の図を付ける。`report.md` の図は、GitHub でもエディタのプレビューでもそのまま表示される。

| 付ける | 付けない |
|---|---|
| 操作や API 呼び出しの順序、どの時点の値を使ったかが要点の不具合 | 1〜2 行で言い切れる事実（設定値の誤り、記載漏れ、文言の違い） |
| 状態の移り変わりの中で、期待と実際が分かれる不具合 | 証拠の出力をそのまま読めば分かるもの |
| 選択肢ごとに動作がどう変わるかを見せたい判断事項 | |

| 伝えたいこと | 図の種類 |
|---|---|
| 操作と呼び出しの順序、どの時点の値を使ったか | `sequenceDiagram` |
| 状態の移り変わりと、想定していない遷移 | `stateDiagram-v2` |
| 分岐のどこで期待から外れるか、選択肢ごとの結果 | `flowchart` |

書き方：

- **図の前に、同じ内容を 1 文で書く。** 端末のように図が表示されない場所でも、その 1 文で要点が伝わる。会話の中で判定を伝えるときは、図のソースを貼らず、この 1 文を使う。
- **図は説明で、証拠ではない。** 再現のコマンドと出力は、図があっても必ず載せる（原則 1）。
- **描くのは、実行で確かめた値と順序だけ。** 推測した経路や、確かめていない状態は描かない。
- **図と証拠の出力を食い違わせない。** 再検証で動作が変わったら、図も直すか消す。
- **1 つの指摘に図は 1 つ。** 登場者は 3〜4、矢印は 10 前後まで。超えるなら、指摘を分けるか、図をやめて表にする。
- **基本の記法だけを使う。** GitHub の Mermaid は最新版とは限らない。
- `report.json` には入れない。エージェント向けには `evidence` と `fix` で足りる。

例（一括で移動してから「元に戻す」と、並びが元と変わる不具合）：

````markdown
1 件ずつ動かしながら位置を読むので、2 件目の位置が「1 件目が抜けた後の位置」で記録され、元に戻すと順番が入れ替わる。

```mermaid
sequenceDiagram
    participant U as 利用者
    participant A as アプリ
    participant B as ブックマーク API

    Note over B: フォルダ内は W1, W2, W3, W4
    U->>A: W1 と W2 を選んで一括移動
    A->>B: W1 の位置を読む
    B-->>A: 0
    A->>B: W1 を移動
    Note over B: フォルダ内は W2, W3, W4
    A->>B: W2 の位置を読む
    B-->>A: 0（W1 が抜けた後の位置。元は 1）
    A->>B: W2 を移動
    U->>A: 元に戻す
    A->>B: W1 を位置 0 へ戻す
    A->>B: W2 を位置 0 へ戻す
    Note over B: フォルダ内は W2, W1, W3, W4（元と違う）
```
````

#### 図を確かめる

記法が崩れた図は、図ではなくエラーとして表示される。図を付けたら、実際に描画して確かめる。段階 6 と同じ Playwright を使い、Mermaid は axe と同じくプロジェクトの外に取得する。

```sh
mkdir -p "$WORK/tools/mermaid" && (cd "$WORK/tools/mermaid" && npm pack mermaid@11 --silent && tar -xzf mermaid-*.tgz package/dist/mermaid.min.js)
node $SKILL/scripts/check-mermaid.mjs "$WORK/report.md"     # 終了コード 1 は、描画できない図がある
```

描画できた図は `$WORK/shots/diagram-<番号>.png` に保存される。画像を開いて、矢印の向きと順番、注記の位置が意図どおりかを見る（描画できることと、正しい図であることは別）。描画できない図は、出力の `error` を読んで直す。直せなければ図を外し、文章だけにする。

Playwright がない、Mermaid を取得できない、のどちらかで確かめられなかったときは、依存を足さず、「図は描画を確かめていない」と「未証明・未確認」に書く。

### PASS のとき：PR 本文に入れる節

`report.md` の末尾に、PR 本文にそのまま貼れる節を付ける。

```markdown
## 検証（dokumi）
- 判定: PASS（修正 1 回）
- 検証した状態: PR と一致（PASS 後の変更なし）
- 要件: 4 項目中 3 項目を確かめた。未確認 1 項目（下記）
- 型 / lint / テスト 45 件 / ビルド: 通過
- ミューテーション検出率: 92%（diff 内 24 件中 22 件）。残り 2 件は下記
- 実ブラウザ: `/search` を 375px と 1280px で確認。コンソールエラーなし

### レビュアーに判断してほしいこと
- 未検出ミュータント 1 件: `normalize.ts:8` の `trim()`。テストを足すか、不要なら削除するか
- 等価ミュータントの受け入れ提案 1 件: `SearchForm.tsx:44`（理由と承認コマンドは上記）

### 未確認
- R4 履歴は 30 日で消える（日付を進める手段がなく、実行で確かめていない）
- 実 API でのエラー表示（モックでのみ確認）
```

「検証した状態」は、PR を作る直前に `$WORK/pass.tree` と PR に入る状態を比べて書く（SKILL.md の「PASS のあと、PR を作る前」）。比べる前の PASS の時点では書けないので、`report.md` には「PR の直前に比べる」とだけ書いておき、比べた結果で置き換えてから PR 本文に入れる。書き方は次のどれか。

| 状態 | 書き方 |
|---|---|
| 差分なし | `検証した状態: PR と一致（PASS 後の変更なし）` |
| 差分を再検証して通った | `検証した状態: PR と一致（PASS 後の変更 2 ファイルを再検証: test/HomePage.test.tsx, src-tauri/src/lib.rs）` |
| 差分を再検証していない | `検証した状態: 不一致。PASS 後の次の変更は検証していない: test/HomePage.test.tsx, src-tauri/src/lib.rs` |

不一致のまま PR を作るときは、判定の行を「判定: PASS（PASS 後の変更は未検証）」にし、PASS が変更全体を保証しているように読めないようにする。

スクリーンショットは、PR に画像を添付できる手段があれば添付する。なければファイルの場所を書くだけにとどめる。作業場所は作業ツリーの外にあるので、コミットには入らない。

### ESCALATE のとき

「人が見るべき箇所」の代わりに、決めてほしいことを 1 つずつ問いの形で書く。それぞれに、選択肢と、どちらを選ぶと何が変わるかを添える。

```markdown
## 決めてほしいこと
1. 検索欄が空白だけのとき、検索ボタンを押せるようにするか（B1）。
   - A（推奨）押せなくする
     - 利用者から見えること: 空白だけを入れても、ボタンは押せないまま。押せない理由は表示されない。
     - 安全とデータへの影響: なし。
     - 実装の量: `disabled` の判定に `trim()` を足す。テストを 1 件足す。
   - B 押せるままにする
     - 利用者から見えること: 空白だけで検索でき、「該当する商品がありません」が出る。
     - 安全とデータへの影響: 空白だけの語で API を呼ぶ。サーバーが空の語を全件の検索として扱うなら、全件を返す。
     - 実装の量: 今の実装のまま。B1 は要件の読み違いとして取り下げる。
   - 推奨の理由: 利用者から見えることと安全を重く見た。A は押せない理由を知らせないが、空のときと同じ見え方なので、利用者は迷わない。B は意味のない検索を API に送り、サーバーの扱いによっては全件を返す。
2. 取得に失敗したとき、再試行のボタンを出すか（W2）。
   - A（推奨）出さない
     - 利用者から見えること: 「検索に失敗しました」だけが出る。やり直すには、もう一度検索ボタンを押す。
     - 安全とデータへの影響: なし。入力した語は残る。
     - 実装の量: 今の実装のまま。
   - B 出す
     - 利用者から見えること: エラー文の横に「再試行」が出て、1 回押せばやり直せる。
     - 安全とデータへの影響: なし。
     - 実装の量: 要件に 1 項目足す。ボタンとテストの追加が要る。
   - 推奨の理由: 利用者から見えることを重く見た。A でも、入力が残っていて検索ボタンでやり直せるので、操作は 1 回で済み、B との差は小さい。実装の量が少ないことは理由にしていない。
```

人は「1 は A、2 は B」のように番号と記号だけで答える。それで意図が通じるように書く。

- **問いは、それだけ読んで分かるようにする。** 「B1 をどうするか」「上記の件」と書かず、何がどうなっているかを問いの中に書く。対応する指摘の番号は末尾に添える。
- **選択肢には A、B の記号を振り、推奨を A に置いて「（推奨）」と書く。** 推奨がないなら、ないと書く。
- **選択肢ごとに、次の 3 項目を必ず書く。** 選択肢の名前だけでは決められない。
  - **利用者から見えること**：その選択で、画面や操作がどうなるか。何も表示されない場合は「何も知らされない」と書く。
  - **安全とデータへの影響**：外部の入力や保存値をどう扱うか、データを失うことがあるか。関係がなければ「なし」と書く。
  - **実装の量**：今の実装のままか、何を足す必要があるか。
- **推奨の理由を「推奨の理由」の行に書く。** 上の 3 項目のどれを重く見たかと、そのために何が言えるかを書く。実装の量が少ないことだけを理由に推奨しない。利用者が気づけない動作（何も知らされない、黙って値を捨てる、など）を推奨するときは、それでよい理由を明記する。
- **1 回に出す問いは絞る。** どちらを選んでも実装が変わらないものは、問いにせず warning に載せる。

### 再検証のとき（2 回目以降）

始める前に、前の回の `report.md` と `report.json` を `report-round<N>.md` / `report-round<N>.json` に写す（上書きされるため。前回の指摘は、修正の再検証の入力になる）。

回を重ねると、前の回から手を付けていない warning と note が溜まり、今回新しく分かったことが埋もれる。前の回と同じ内容の指摘は本文に再掲せず、末尾の節にまとめる。

```markdown
## 持ち越し（前の回から変わっていない指摘）
| 番号 | 重大度 | 題名 | 初出 |
|---|---|---|---|
| W3 | warning | 未検出ミュータント 2 件（`normalize.ts`） | 1 回目 |
| N1 | note | `HomePage` の既存のコンソール警告 | 1 回目 |

詳細は `$WORK/report-round1.md`。
```

- 持ち越せるのは warning と note だけ。blocker は毎回本文に書く。
- 番号は前の回のものを保つ。冒頭の件数には持ち越しも含め、「warning 5 件（うち持ち越し 2 件）」と内訳を書く。
- 判断が要る warning は、人がまだ答えていなければ持ち越しにせず、本文の「判断してほしいこと」に残す。
- 前の回の blocker は、「段階ごとの結果」の下に、解消したかどうかを 1 行ずつ書く（「B1: 解消。`recheck` が通過」）。

前の回の確認スクリプトが不合格を出したら、`references/browser-check.md` の「再検証で不合格が出たとき」で、確認側の前提が変わった・仕様書が古い・回帰の 3 つに分ける。回帰は blocker として本文に書く。残りの 2 つは次のように書く。

**確認側の前提が変わった項目**は、指摘にせず、件数にも入れない。「段階ごとの結果」の 6 の補足に「確認側を直した項目 1 件（R1）」のように書き、本文に次の節を置く。直した前と後で、同じ要件を確かめていることが読めるようにする。

```markdown
## 確認側を直した項目
修正の差分が、確認項目の探す手がかりを意図して変えたため、確認スクリプトを直して流し直した。要件の番号と期待する結果は変えていない。直す前のスクリプトは `$WORK/browser-check.round1.mjs`、表は `$WORK/check-changes.md`。

| 要件 | 確認の名前 | 前の探し方 | 後の探し方 | 前提を変えた修正の差分 | 直した後の結果 |
|---|---|---|---|---|---|
| R1 | T-001 手順 1 お知らせの見出しが出る | `page.locator('h3.notice-title')` | `page.getByRole('heading', { name: 'お知らせ' })` | `src/components/Notice.tsx:4` の `h3` → `h2`（B1 の修正） | 合格 |
```

**仕様書が古い項目**は、blocker にせず、「仕様書の更新」を判断が要る warning にする。食い違っている仕様書の文と、実装が従っている判断を並べ、どちらに揃えるかを人に問う。確認項目は消さず、不合格のまま残す。

```markdown
### W4. 【判断が要る】仕様書の更新：スマホでのグリッドの高さが、仕様書の「3 行分」と違う
- 利用者から見えること: スマホ幅では、グリッドが 4 行分の高さで表示される。仕様書は 3 行分としている。
- 根拠: 確認項目 T-009「スマホでグリッドの高さが 3 行分」（R5）が不合格（`$WORK/runs/round2-head/result.json`。高さは 4 行分）。仕様書の文は `docs/spec.md:42`。実装は、1 回目の ESCALATE への回答「スマホでも 1 画面に 4 行は見せる」（`$WORK/report-round1.md` の「決めてほしいこと」の 2）に従っている。修正の差分は、この高さを変えていない。
- 判断してほしいこと: 仕様書を回答に合わせて直すか、実装を仕様書の 3 行分に戻すか。仕様書を直すなら、直した文を次の検証の要件にする。
```

## report.json

```json
{
  "verdict": "FIX",
  "round": 1,
  "mode": "standard",
  "onWarning": "report",
  "base": { "ref": "origin/main", "mergeBase": "a1b2c3d" },
  "workDir": "/path/to/repo/.git/dokumi",
  "summary": { "blocker": 2, "warning": 3, "note": 1 },
  "requirements": [
    { "id": "R1", "text": "検索欄が空なら検索ボタンを押せない", "status": "violated", "evidence": ["browser: R1 空のとき検索ボタンが無効"], "finding": "B1" },
    { "id": "R2", "text": "取得に失敗したらエラーを表示する", "status": "met", "evidence": ["browser: R2 取得失敗時にエラーを表示する"] },
    { "id": "R3", "text": "検索語は前後の空白を除いて送る", "status": "met", "evidence": ["$WORK/review/trim.test.ts", "test/normalize.test.ts"] },
    { "id": "R4", "text": "履歴は 30 日で消える", "status": "unverified", "evidence": [], "why": "日付を進める手段がない" }
  ],
  "stages": [
    { "id": 1, "name": "gate", "status": "pass", "detail": "typecheck, lint, test (42), build" },
    { "id": 4, "name": "test-quality", "status": "fail", "detail": "mutator 0.4.0, score 0.71, pending 0" },
    { "id": 6, "name": "browser", "status": "fail", "detail": "/search @ 375, 1280", "deviation": null }
  ],
  "findings": [
    {
      "id": "B1",
      "severity": "blocker",
      "stage": 3,
      "title": "空入力でも検索ボタンを押せる",
      "file": "src/features/search/SearchForm.tsx",
      "line": 31,
      "requirement": "検索欄が空なら検索ボタンを押せない",
      "evidence": {
        "command": "RUN_ID=round1-head node $WORK/browser-check.mjs",
        "output": "T-001（mobile）手順 1 fail: expected 検索ボタンが disabled / observed disabled=false",
        "artifacts": ["$WORK/runs/round1-head/result.json", "$WORK/shots/round1-head-T-001-mobile-empty.png"]
      },
      "fix": "disabled の条件で空文字と空白のみも無効にする。",
      "impact": { "status": "observed", "detail": "/search を開いた直後の状態で誰でも起きる" },
      "fixTried": true,
      "fixTrialResult": "コピー上で適用し、再現テストと既存テスト 9 件が通過",
      "recheck": "node $WORK/browser-check.mjs"
    },
    {
      "id": "B2",
      "severity": "blocker",
      "stage": 4,
      "title": "エラー時の分岐をどのテストも実行していない",
      "file": "src/features/search/useSearch.ts",
      "line": 18,
      "evidence": { "command": "npx mutator --since a1b2c3d --reporter agent", "output": "notReached x3" },
      "mutantKeys": ["1ufduz48mg4", "137iu1zwifk", "101x6pelqtr"],
      "fix": "取得失敗時にエラーメッセージが表示されることを確かめるテストを足す。",
      "recheck": "npx mutator --only 1ufduz48mg4 --only 137iu1zwifk --only 101x6pelqtr --reporter agent"
    }
  ],
  "acceptProposals": [
    {
      "key": "s1nb18phao",
      "file": "src/features/search/SearchForm.tsx",
      "line": 44,
      "change": "items?.length -> items.length",
      "reason": "items は直前の行で配列であることを確認済み"
    }
  ],
  "unproven": ["R4 履歴は 30 日で消える（日付を進める手段がない）", "実 API でのエラー表示（モックでのみ確認）"],
  "dropped": [{ "source": "independent-review", "title": "デバウンスが効かない", "why": "再実行で再現せず" }],
  "claimMismatches": [
    { "claim": "4 つの要件すべてにテストを追加、全件通過", "actual": "エラー表示のテストは test.skip（9 passed / 1 skipped）", "finding": "B2" }
  ],
  "sideEffects": [],
  "decisionsNeeded": [],
  "checkChanges": [],
  "verifiedState": { "tree": null, "comparedWith": null, "matches": null, "recheckedFiles": [], "unverifiedFiles": [] },
  "workDirStatus": { "writable": true, "error": null, "staleFiles": [], "staleVerdict": null }
}
```

### 項目

- `verdict`：`PASS` / `FIX` / `ESCALATE`。
- `mode` / `onWarning`：使ったモード。
- `workDir`：作業場所（`$WORK`）の絶対パス。ほかの項目の `$WORK/...` は、このパスの下を指す。
- `round`：何回目の検証か（1 から）。人の判断を挟まない修正と再検証は 2 回まで（直らなければ `ESCALATE`）。人が ESCALATE に答えた後や、改めて検証を頼まれた後も、番号は通しで増やす。
- `requirements[]`：要件の番号ごとの判定。`status` は `met`（満たす）/ `violated`（満たさない）/ `unverified`（未確認）。`evidence` には実行したものを入れる。`evidence` が空なら `status` は `unverified` で、`why` に理由を書き、同じ内容を `unproven` にも入れる。`violated` には対応する指摘の `id` を `finding` に入れる。
- `stages[].status`：`pass` / `fail` / `skipped`。`skipped` には `detail` に理由を書く。
- `stages[].deviation`：段階 6 だけに付ける。ajimi の手順どおり（`runner.mjs` の `run` で流した）なら `null`。外れたら次の形で書く（`references/browser-check.md` の「ajimi の手順から外れたとき」）。

  ```json
  {
    "what": "runner.mjs を使わず、$WORK/browser-check.mjs の中で launchPersistentContext から dist/ を読み込んで起動した",
    "reason": "ajimi の browser.mjs が拡張機能を読み込んで起動できない",
    "ajimiGap": "N1",
    "resultValid": false,
    "resultErrors": ["$: schema_version がない", "$: itemsHash がない"],
    "unguardedWrites": "使い捨てのプロファイルの chrome.storage.local だけ"
  }
  ```

  - `ajimiGap`：外れた理由が ajimi の不足なら、その note の `id`。ajimi の不足でなければ `null`。
  - `resultValid` / `resultErrors`：`validate.mjs result --items` の `ok` と `errors`。`resultValid` が `false` なら、同じ内容を `unproven` にも入れる。
  - `unguardedWrites`：見張りを通さずに起こりうる書き込みと、それが及ぶ先。書き込みが起こりえなければ `null`。
- `findings[]`：`blocker` を先に。すべての `blocker` に `evidence.command` と `evidence.output` が必要（なければ `warning` に下げる）。
- `findings[].fix`：何をどう直すかを具体的に。「テストを改善する」のような指示は不可。
- `findings[].needsDecision`：warning のうち、人の判断が要るもの（SKILL.md の「判断が要る warning」）に `true`。`onWarning: ask` のとき、これが 1 件でもあれば `verdict` は `ESCALATE` で、同じ内容を `decisionsNeeded` に問いの形で入れる。
- `findings[].impact`：blocker に付ける。`status` は `observed`（実害を確認済み）/ `latent`（現在は未発生）/ `unknown`（未確認）。`detail` にどの操作・データで起きるか、または起きないと確かめた根拠を書く。差し戻しを受けた側は `observed` から直す。
- `findings[].fixTried`：その直し方をコピーの上で試したか。試したなら `fixTrialResult` に結果を書く。試していない直し方は `false` にして、推測であることが分かるようにする。
- `findings[].recheck`：その指摘が直ったことを確かめるコマンド。再検証で使う。
- `findings[].fixTarget`：直す先が検証対象のコードでないときだけ付ける。段階 6 で ajimi の手順から外れた理由が ajimi の不足なら、その note に `"ajimi"` を付け、`fix` に ajimi の何を足せば外れずに済むかを書く。付けない指摘は、検証対象のコードを直す。
- `findings[].carriedFrom`：前の回から変わっていない warning / note に、初出の回の番号を入れる（`report.md` の「持ち越し」）。
- `checkChanges[]`：再検証で、確認側の前提が変わったために直した確認項目（`references/browser-check.md` の「再検証で不合格が出たとき」）。項目ごとに `req`（要件の番号。前の回と同じ）、`check`（確認の名前。項目の `id` と手順の番号を含める）、`before`（前の探し方）、`after`（後の探し方）、`cause`（前提を変えた修正の差分のファイルと行、元の指摘の `id`）、`pass`（直した後の結果）を書く。1 回目と、直していない回は空配列。仕様書が古い項目と回帰はここに入れず、`findings` に入れる（仕様書の更新は `needsDecision: true` の warning）。
- `claimMismatches[]`：完了報告の主張のうち、実際と食い違うもの。対応する指摘の `id` を `finding` に入れる。なければ空配列。
- `verifiedState`：検証した状態と PR に入る状態が一致するか（SKILL.md の「PASS のあと、PR を作る前」）。
  - `tree`：PASS のとき、記録した `$WORK/pass.tree` の id。FIX と ESCALATE では `null`。
  - `comparedWith`：PR の直前に比べた相手（`HEAD` のコミット id、またはコミット前に比べた作業ツリーの tree id）。まだ比べていなければ `null`。
  - `matches`：比べた結果。`true`（差分なし、または差分を再検証して通った）/ `false`（検証していない差分がある、または差分を再検証して blocker が出た）/ `null`（まだ比べていない）。
  - `recheckedFiles[]`：PASS の後に変わり、再検証したファイル。
  - `unverifiedFiles[]`：PASS の後に変わり、検証していないファイル。再検証せずに PR を作るときは 1 件以上。再検証して blocker が出たなら空で、`recheckedFiles` に入れる。
- `workDirStatus`：作業場所にレポートを書けたか（SKILL.md の段階 0 の「作業場所に書けるかを確かめる」）。
  - `writable`：`$WORK` に書けたら `true`。呼び出しの指示にあった別のパスに移して書けたときも `true` で、`workDir` にはその先を書く。どこにも書けず、最終メッセージで返したら `false`。
  - `error`：書けなかったときのエラー出力（`Permission denied` など）。書けたら `null`。
  - `staleFiles[]`：書けなかったときに `$WORK` に残っていた前の回のファイル（`report.md`、`report.json`、`pass.tree`）。今回の判定ではない。
  - `staleVerdict`：残っていた `report.json` の `verdict`。なければ `null`。
- `decisionsNeeded[]`：`ESCALATE` のとき、人に決めてほしいこと。`report.md` の「決めてほしいこと」と番号、記号を揃える。

  ```json
  {
    "id": 1,
    "question": "検索欄が空白だけのとき、検索ボタンを押せるようにするか",
    "findings": ["B1"],
    "options": [
      {
        "label": "A",
        "choice": "押せなくする",
        "userVisible": "空白だけを入れても、ボタンは押せないまま。押せない理由は表示されない",
        "safety": "なし",
        "cost": "disabled の判定に trim() を足す。テストを 1 件足す",
        "recommended": true
      },
      {
        "label": "B",
        "choice": "押せるままにする",
        "userVisible": "空白だけで検索でき、「該当する商品がありません」が出る",
        "safety": "空白だけの語で API を呼ぶ。サーバーの扱いによっては全件を返す",
        "cost": "今の実装のまま",
        "recommended": false
      }
    ],
    "recommendedBecause": "利用者から見えることと安全を重く見た。A は空のときと同じ見え方で迷わない。B は意味のない検索を API に送る"
  }
  ```

  - `options[].userVisible` / `safety` / `cost`：`report.md` の 3 項目と同じ内容。どれも空にしない。関係がなければ `"なし"` と書く。
  - `recommendedBecause`：推奨の理由。どの観点を重く見たかを書く。推奨がなければ `null` にし、どの選択肢の `recommended` も `false` にする。

## ファイルに書けないとき

段階 0 で作業場所に書けないと分かった回は、`report.md` と `report.json` を最終メッセージで返す。呼んだ側がそのまま保存できるように、次の順に並べる。

1. **前の回のレポートが残っているときだけ**：冒頭の 1 行で、それが今回の判定ではないことを書く。
2. **判定の要約**：判定、件数、書けなかったことを 1〜2 行で書く。
3. **`report.json`**：全文を `json` のコードブロック 1 つにまとめる。`workDirStatus.writable` は `false`。
4. **`report.md`**：全文をコードブロック 1 つにまとめる。中の Mermaid などのコードブロックと衝突しないよう、外側は 4 つの backtick（` ```` `）で囲む。

要約は短くする。指摘の中身を要約の中で繰り返さない（呼んだ側の文脈が、その分だけ埋まる）。

`````markdown
`/path/to/repo/.git/dokumi` の `report.md`、`report.json`、`pass.tree` は前の回のもので、今回の判定ではない（前の回の判定: PASS）。

**判定: FIX**（2 回目）　blocker 1 件 / warning 2 件。作業場所に書けなかったので（`Permission denied`）、レポートをここに載せる。保存し直すときは、上の古いファイルを上書きする。

```json
{
  "verdict": "FIX",
  "round": 2,
  "workDir": "/path/to/repo/.git/dokumi",
  "summary": { "blocker": 1, "warning": 2, "note": 0 },
  "sideEffects": ["作業場所 /path/to/repo/.git/dokumi に書けなかった（Permission denied）。round-2.tree と pass.tree を残していない。次の回に修正の差分を取れない"],
  "verifiedState": { "tree": null, "comparedWith": null, "matches": null, "recheckedFiles": [], "unverifiedFiles": [] },
  "workDirStatus": { "writable": false, "error": "Permission denied", "staleFiles": ["report.md", "report.json", "pass.tree"], "staleVerdict": "PASS" }
}
```

````markdown
# dokumi レポート
（report.md の全文）
````
`````

（例では `report.json` の項目を省いている。実際には上の「report.json」の節の項目をすべて書く。）

- **`report.md` の「検証の副作用」に、書けなかったことを書く。** エラー出力、残せなかった作業ファイル、それで次にできなくなること（回をまたぐ差分が取れない、PR の直前の比較ができない、など）。`report.json` の `sideEffects` にも同じ内容を入れる。
- **PASS のとき**は、`pass.tree` を書けなくても、tree の id を取れたなら `verifiedState.tree` に書く（呼んだ側が `pass.tree` を書き直せる）。tree の id も取れなければ `null` にし、PR の前の比較ができないことを要約に書く。
- **前の回のファイルを、今回の結果のように扱わない。** 要約や `report.md` で、`$WORK` に残っている古いレポートを指して「詳細は `$WORK/report.md`」と書かない。

## 差し戻しを受けた側（生成エージェント）の進め方

1. `report.json` の `findings` を `blocker` から順に処理する。`warning` は 1 回だけ修正を試みる。
2. 各指摘を直したら、その `recheck` を実行して解消を確かめる。
3. 指摘が誤りだと考えるなら、直さずに、誤りだと示す実行結果を付けて返す（黙って無視しない）。
4. テストの削除、skip、検査設定の緩和、`mutator accept` の実行で blocker を消さない。
5. すべて処理したら dokumi を再実行する（`round` を 1 つ進める）。
