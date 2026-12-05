# chrome-devtools-mcp で操作する（任意のドライバー）

Playwright を入れたくない利用者のための、2 つ目のドライバー。MCP サーバー chrome-devtools-mcp の道具を 1 手ずつ呼んで、`items.json` の項目を確かめる。`$WORK` は作業場所、`$AJIMI` はこのスキルのディレクトリ（SKILL.md）。

Playwright のドライバーとの違い：

| | Playwright（標準） | chrome-devtools-mcp |
|---|---|---|
| 通信の歯止め | 範囲が R だけの回で、GET / HEAD / OPTIONS 以外を止める（`guard: enforced`） | 止められない（`guard: none`）。操作の決まりで守る（下の「4. 送信を伴う操作」） |
| 確認スクリプト | `browser-check.mjs` に残り、次の回に流し直せる | 残らない。`result.json` の `scripts` は空 |
| 上限時間 | `runner.mjs` が項目ごと、命令ごとに付ける | 付かない。目安（項目ごとに 60 秒）を自分で守る |
| ブラウザの起動 | `scripts/browser.mjs` | MCP サーバーが `--isolated` で起動する |

`items.json` と `result.json` のスキーマは、どちらのドライバーでも同じ。

## 目次

1. [使えるかを確かめる](#1-使えるかを確かめる)
2. [ブラウザを開き、ログインを待つ](#2-ブラウザを開きログインを待つ)
3. [項目を実施する](#3-項目を実施する)
4. [送信を伴う操作](#4-送信を伴う操作)：範囲が R だけの回、範囲に C / U / D を含む回、ページが自分で出す送信
5. [結果を書き出す](#5-結果を書き出す)
6. [後片付け](#6-後片付け)

## 1. 使えるかを確かめる

次の 2 つがそろえば使える。

- **道具がある。** 使える道具の一覧（読み込みを後回しにされた道具の名前も含む）に、chrome-devtools-mcp の道具（`navigate_page`、`take_snapshot`、`click`、`list_network_requests` など。`mcp__chrome-devtools__navigate_page` のように、サーバー名の前置きが付く）がある。
- **`--isolated` で動いている。** 下の「プロファイルを確かめる」で、プロファイルが使い捨ての一時ディレクトリにあることを確かめる。

道具がなければ、利用者に次を伝えて止まる。Playwright に黙って切り替えない（Playwright を入れたくなくて、このドライバーを選んでいるため）。Playwright に切り替えるかは、利用者が決める。

```sh
claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest --isolated
```

- 追加した後は、Claude Code を起動し直すと道具が使える。
- `--isolated` を必ず付ける。付けないと、ふだんのプロファイル（`~/.cache/chrome-devtools-mcp/`）を使い、ログイン後のセッションがディスクに残り続ける。
- ログインが要る対象では、`--headless` を付けない。利用者がブラウザでログインするため。

MCP の設定ファイル（`~/.claude.json`、`.mcp.json` など）を開いて引数を確かめない。ほかのサーバーのトークンが入っていることがある。

### プロファイルを確かめる

最初に、項目より前に確かめる。

1. `new_page` で `chrome://version` を開く。
2. `evaluate_script` で、プロファイルの場所だけを読む。

```js
() => document.querySelector('#profile_path')?.textContent ?? null
```

3. 読んだら、そのタブを `close_page` で閉じる。

- 場所が `.cache/chrome-devtools-mcp/` を含む（`~/.cache/chrome-devtools-mcp/chrome-profile-…`）なら、ふだんのプロファイルで、`--isolated` で動いていない。項目を流さずに止まり、上の追加のしかたを利用者に伝える。
- このページでは、`take_snapshot` と `take_screenshot` を使わない。ブラウザのコマンドラインが表示されている（`ajimi` の「やってはいけないこと」の 6）。
- 場所を読めなかったら、`--isolated` を付けて追加したかを利用者に尋ねる。答えを得るまで、ログインを頼まない。

## 2. ブラウザを開き、ログインを待つ

対象を起動する必要があれば、先にサーバーを起動する（`references/browser-check.md` の「2. サーバーを起動する」。Playwright は要らない）。

1. `new_page`（または `navigate_page`）で対象の URL を開く。
2. ログインが要る対象では、利用者に「開いたブラウザでログインしたら知らせて」と伝えて、そこで止まる。ログイン画面に自分で何も入力しない（`fill`、`fill_form`、`press_key` を使わない）。利用者の返事を待つ。
3. 知らせを受けたら、`list_pages` と `take_snapshot` で、ログインの後の画面に届いていることを確かめてから進む。ログイン画面のままなら、もう一度頼む。

ブラウザの画面が利用者に見えない（MCP サーバーが `--headless` で動いている、画面のない環境）なら、利用者がログインできない。そのことを伝えて止まる。

## 3. 項目を実施する

範囲内の項目だけを、条件ごとに 1 つずつ実施する。範囲外の項目は実施せず `out-of-scope` にする（範囲の判定は Playwright のときと同じ。手順のすべてが範囲の CRUD に入り、外への影響を伴う手順は範囲が外への影響を許すときだけ）。

流す前に、何を（項目の数、条件の数）、どれくらいの時間（項目ごとの目安 60 秒 × 項目の数）流すかを利用者に書く。項目を終えるたびに、`[3/12] desktop T-007 複数選択して一括移動 … ok 2.1s` の形で 1 行書く。

条件（画面の幅）は `resize_page` で合わせる。テーマは `emulate` で合わせる。

手順ごとに次をする。

1. `take_snapshot` で要素を探す。要素の指定は `references/browser-check.md` の「要素の指定」に従う（見出しのタグやクラス名でなく、名前と役割で探す）。
2. 操作する前に、その操作が「送信を伴う操作」かを決める（下の 4）。送信を伴うなら、4 の決まりに従う。
3. 操作する（`click`、`fill`、`press_key`、`navigate_page`、`hover`）。
4. 期待する結果と比べる。`wait_for` で文が出るのを待ち、`take_snapshot` か `evaluate_script`（読み出しだけ）で、見えたものを読む。
5. `list_network_requests` で、その操作のときに出た通信を読み、メソッドと URL（クエリと `#` の後ろを除く）を `actions[].requests` に控える。`list_console_messages` で、エラーを `consoleErrors` に控える。
6. 証跡を残す。`take_screenshot` の保存先を `$WORK/runs/<runId>/shots/<項目>-<条件>-<名前>.png` にする。撮ったら画像を開いて読む（`references/browser-check.md` の「5. スクリーンショットを自分で見る」）。

- `evaluate_script` で、フォームを送る、`fetch` を呼ぶ、ストレージや cookie を書き換える、DOM を書き換えて状態を作る、をしない。読み出しだけに使う。
- 途中でログイン画面に戻されたら、その項目を `not-reached` にして止まり、残りを流さない。利用者にログインし直してもらってから、残りの項目を流す。
- 道具の呼び出しが返らない、項目が目安の時間を大きく過ぎたら、その項目を `timeout` にして次に進む。ブラウザが応答しなければ、残りを流さずに利用者に伝える。
- 不合格は、まず確認側を疑う（要素の取り違え、待ち方の誤り）。

## 4. 送信を伴う操作

chrome-devtools-mcp は、通信の種類（POST、DELETE など）で止める道具を持たない。代わりに、送信を伴う操作をする前に、範囲に応じて止まる。

**送信を伴う操作**とするもの：

- ボタン（`button`、`input[type=submit]`、役割が `button` の要素）を押す。追加、保存、削除、検索、共有、送信など、名前に関係なく
- フォームの入力欄で Enter を押す
- 送信を伴うか分からない操作（クリックで動く要素で、リンクかボタンか見分けられないもの）

**送信を伴わない操作**とするもの：

- URL を開く、リンク（`href` のある `a`）で移る、戻る
- 読む（`take_snapshot`、`take_screenshot`、`evaluate_script` での読み出し）、スクロール、ホバー
- 入力欄に文字を入れる（Enter を押さない）
- タブ、開閉の切り替えのうち、押す前の `take_snapshot` で、ボタンでなく `tab` や `aria-expanded` を持つ要素と分かるもの

### 範囲が R だけの回

送信を伴う操作をしない。その操作が要る項目は、そこで止めて `not-reached` にし、`detail` に「範囲が R だけで、chrome-devtools-mcp では送信を伴う操作（<押すはずだったもの>）をしない」と書く。残りの手順は `not-run`。

- 読むだけの項目でも、検索ボタンのように送信を伴う操作が要るものは、この形で止まる。合格にしない。
- 確かめるには、範囲を広げるか、Playwright のドライバーで `guard.allow` を使うかを、利用者が決めることとして返す。

### 範囲に C / U / D を含む回

送信を伴う操作の直前に、**毎回**止めて利用者に確かめる。見せるもの：

| 見せるもの | 例 |
|---|---|
| 項目と手順 | T-002 手順 2「タイトルに『試験のメモ』を入れて追加を押す」 |
| 押すもの | 「追加」ボタン |
| 手順の分類 | C、外への影響なし |

- 利用者が「押してよい」と答えたら、その 1 回だけを押す。次の送信を伴う操作では、また止まる。「残りもすべてよい」と言われても、1 回ごとに止まる。
- 利用者が断ったら、その項目を `not-reached` にし、`detail` に「送信の前に確かめ、利用者が断った」と書く。
- 利用者に尋ねられないとき（席を外す、と言われた、など）は押さない。その項目を `not-reached` にし、`detail` に「送信の前に利用者に確かめられなかった」と書く。押さないまま次の項目に進む。
- 範囲外の項目は実施しない。範囲内の項目の中でも、手順に書いていない送信（たとえば追加の項目での削除）はしない。

### ページが自分で出す送信

画面を開いただけで、ページが自分で送信を出すことがある（計測の送信、既読の更新など）。止められない。

- `list_network_requests` で見つけた GET / HEAD / OPTIONS 以外の通信は、その操作の `actions[].requests` に残す（`actions[].crud` は通信から付く）。
- 範囲が R だけの回で見つけたら、`findings[]` に `kind: network` で残し、まとめで「止められなかった送信」として、メソッドと URL を利用者に伝える。データを変える送信（計測でないもの）なら、残りを流さずに止まり、利用者に伝える。

## 5. 結果を書き出す

`$WORK/runs/<runId>/result.json` を自分で書く。`runId` は日時（`20261205-093000` の形）。同じ `runId` のディレクトリがあれば、上書きせずに別の `runId` にする。

| 項目 | 書くもの |
|---|---|
| `driver` | `{ "name": "chrome-devtools-mcp", "version": "<版>" }`。版が分からなければ `"unknown"` |
| `guard` | `"none"`（通信を止めていない） |
| `scripts` | `[]`（スクリプトは残らない） |
| `itemsHash` | `node $AJIMI/scripts/validate.mjs hash "$WORK/items.json"` の出力 |
| `target.browser` | `{ "name": "chrome", "version": "<navigator.userAgent の Chrome/ の後ろ>", "headless": <MCP サーバーが --headless なら true> }` |
| `results[]` | 範囲外の項目も `out-of-scope` として載せる。証跡のパスは `result.json` のあるディレクトリからの相対パス（`shots/T-001-desktop-list.png`） |
| `actions[]` | 実際に行った操作を順に。`crud` は、操作のときに出た通信から付ける（POST は C、PUT / PATCH は U、DELETE は D、ほかは R） |
| `blockedRequests` | 項目ごとに `[]`（止めた通信はない） |
| `axe` | 実行しなかったら `{ "ran": false, "files": [], "reason": "chrome-devtools-mcp のドライバーでは axe を流していない" }` |

書いたら、Playwright のときと同じく確かめる。

```sh
node $AJIMI/scripts/validate.mjs result "$WORK/runs/<runId>/result.json" --items "$WORK/items.json"
```

`validate.mjs` は、`driver.name` が `chrome-devtools-mcp` のとき、`guard` が `none` で `scripts` が空であることも確かめる。

## 6. 後片付け

- 自分で開いたタブを `close_page` で閉じる。
- ブラウザと使い捨てのプロファイルは、MCP サーバーが止まると（Claude Code のセッションが終わると）閉じて消える。`browser.mjs stop` は使わない（ajimi が起動したブラウザではない）。
- 自分で起動したサーバーだけを、PID ファイルの PID で止める（SKILL.md の「7. 後片付け」）。
- 利用者に、ブラウザはセッションの終わりに閉じること、プロファイルが消えたことは ajimi からは確かめられないことを伝える。
