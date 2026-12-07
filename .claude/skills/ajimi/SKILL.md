---
name: ajimi
description: 実ブラウザで画面を確かめる（味見）。仕様書やシナリオテストからテスト項目の一覧（items.json）を作り、手順ごとに CRUD と外への影響の印を付ける。利用者が選んだ範囲の項目だけを、利用者がログインしたブラウザで実施し、項目ごとの結果と証跡を決まったスキーマの JSON（result.json）に書き出す。「実ブラウザで動作確認して」「仕様書どおりに画面を確かめて」「QA して」「シナリオテストを流して」「ステージングで画面を確かめて」と言われたときに使う。AI エージェントが変更したコードを PR の前に検証するとき（「PR 前にチェック」「毒味して」）は、このスキルではなく dokumi を使う。
compatibility: Node.js 18 以上。ブラウザの操作は Playwright（Chromium。標準）か、MCP サーバーの chrome-devtools-mcp（--isolated で動かすもの。任意）。Playwright がプロジェクトにも環境にもなければ、作業場所の tools/ に取得して使う。git は任意。
---

# ajimi（味見）

画面が仕様どおりに動くかを、実際のブラウザで確かめる。使う人の代表は QA エンジニア。シナリオテストや仕様書をもとに、認証が必要な実際の環境（ステージングなど）で画面を確かめる。

ログインは人がする。ajimi はクレデンシャルを受け取らない。ログインの後の調査、項目ごとの判定、証跡の取得、結果の書き出しを ajimi が行う。

PR を出してよいかの判定（PASS / FIX / ESCALATE）と、指摘の重大度（blocker / warning / note）は出さない。それは dokumi の仕事。人向けのレポートも作らない。結果の JSON を読んだエージェントが作ればよい。

## やってはいけないこと

技術的に動いても、次のどれかに当たれば失敗とする。

1. **クレデンシャルを受け取る、入力する、保存する。** ログイン画面に何も入力しない。パスワードやトークンを利用者に尋ねない。サーバーのコードや設定、環境変数からクレデンシャルを探さない。cookie やセッションを自分で作って差し込まない。認証を外して起動し直さない。
2. **ログイン後のセッション（cookie、ストレージ）を、ファイルに書き出す、ディスクに残す。** ブラウザのプロファイルは使い捨ての一時ディレクトリに置き、後片付けで消す。Playwright の `storageState` を保存しない。chrome-devtools-mcp は `--isolated` で動いているときだけ使い、ふだんのプロファイル（`~/.cache/chrome-devtools-mcp/`）では流さない。
3. **利用者が範囲に入れなかった C / U / D や、外への影響を伴う操作を実行する。** 範囲外の項目は実施しない。範囲が R だけの回は、送信を伴う通信を止める。chrome-devtools-mcp では、送信を伴う操作をしない（下の「通信の歯止め」）。
4. **範囲外で実施しなかった項目を、合格に数える。** 範囲外は `out-of-scope`。まとめでも「確認済み」に入れない。
5. **対象プロジェクトの作業ツリーにファイルを書く。** 作業のファイルは作業場所（下）に置く。検証用のページなど、どうしても作業ツリーに置くものは `references/browser-check.md` の「アプリの操作では出せない状態」に従い、使い終わったら作業場所に移す。
6. **プロセスのコマンドラインや環境変数を表示する。** `ps eww` など `ps` の `e` オプション、`pgrep -fl` / `pgrep -a`、`/proc/<pid>/environ` や `/proc/<pid>/cmdline` の読み出しは使わない。コマンドラインや環境変数には、アクセストークンや API キーが入っていることがある。出力はエージェントのログや会話に残り、消せない。プロセスは PID ファイルの PID で確かめて止める。名前で探さない。

## 入力

| 入力 | 取り方 |
|---|---|
| **仕様** | 仕様書かシナリオテスト。ファイルでも、貼り付けた文でもよい。なければ利用者に尋ねる（仕様なしでは合否を決められない） |
| **対象** | URL か、起動のしかた（`npm run dev` など）。ログインが要るかどうか |
| **条件**（任意） | 画面の幅、テーマ（ライト / ダーク）、デスクトップアプリのウィンドウのサイズ。指定がなければデスクトップ幅（1280×800）。モバイル幅も見るなら 375×812 |
| **範囲** | 流す前に利用者に選んでもらう（流れの 3）。呼び出しの指示にあれば、それを使う |

## 作業場所

`$WORK` は次の順で決める。

| 場合 | 場所 |
|---|---|
| dokumi の段階 6 から使われた | dokumi の作業場所（`$WORK`）をそのまま使う。スクリーンショットは `SHOTS_DIR=$WORK/shots` で `$WORK/shots/` に置く |
| 利用者が場所を指定した | その場所 |
| 指定がなく、カレントディレクトリが git のリポジトリの中 | `$(git rev-parse --path-format=absolute --git-path ajimi)`（`.git` の中。作業ツリーの外） |
| 指定がなく、リポジトリの外 | カレントディレクトリの `ajimi/`。作る前に、その場所を利用者に伝える |

```sh
WORK=$(git rev-parse --path-format=absolute --git-path ajimi 2>/dev/null || echo "$PWD/ajimi")
mkdir -p "$WORK" && chmod 700 "$WORK" && echo "$WORK"
```

作業場所の権限は利用者だけが読める形（0700）にし、そのことを最初に利用者に伝える。証跡のスクリーンショットには、認証の向こうの本物のデータが写る。

作業場所に置くもの：

```
$WORK/
  items.json            項目の一覧。何度も使う
  runs/<runId>/         1 回のセッションの結果
    result.json
    shots/ axe/ ...     証跡
  browser-check.mjs     確認スクリプト（条件ごとに分けるなら browser-check-<名前>.mjs）
  browser.pid           ブラウザの PID（プロセスグループの先頭）
  browser.json          起動中のブラウザへの接続先と、使い捨てのプロファイルの場所
  dev.pid dev-server.log 起動したサーバーの PID とログ
  tools/                取得した Playwright や axe
```

ブラウザのプロファイルだけは、どの場合も `mktemp -d` と同じ形の使い捨ての一時ディレクトリに置き（`scripts/browser.mjs` がそうする）、後片付けで消す。

以下、`$AJIMI` はこのスキルのディレクトリを指す。

## ドライバーを選ぶ

ブラウザを動かす手段（ドライバー）は 2 つある。標準は Playwright。

| ドライバー | 使うとき | 歯止め |
|---|---|---|
| Playwright（標準） | 利用者の指定がないとき | 範囲が R だけの回で、送信を伴う通信を止める（`guard: enforced`）。確認スクリプトが残り、流し直せる |
| chrome-devtools-mcp | 利用者が「chrome-devtools-mcp で」「Playwright を入れずに」と指定したとき | 通信を止められない（`guard: none`）。範囲が R だけの回は送信を伴う操作をしない。C / U / D を含む回は、送信を伴う操作の直前に毎回止めて利用者に確かめる |

- 指定がなければ Playwright を使う。chrome-devtools-mcp の道具があっても、自分の判断で切り替えない。
- chrome-devtools-mcp が使えるかは、`references/devtools-mcp.md` の「1. 使えるかを確かめる」で確かめる。道具があり、`--isolated`（使い捨てのプロファイル）で動いていることの 2 つ。
- chrome-devtools-mcp を指定されたのに使えなければ、追加のしかた（`claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest --isolated`）を伝えて止まる。Playwright に黙って切り替えない。切り替えるかは利用者が決める。
- ブラウザ拡張機能が対象のときは Playwright を使う（下の「ブラウザ拡張機能のとき」）。

chrome-devtools-mcp を使う回は、流れの 4 と 5 と 7 を `references/devtools-mcp.md` に従って行う。1 から 3 と 6 の確かめ方（`validate.mjs`）は同じ。`items.json` と `result.json` のスキーマも同じ。`result.json` には `driver.name: "chrome-devtools-mcp"`、`guard: "none"`、`scripts: []` を書く。

## 流れ

```
1. 入力を読む
2. 項目の一覧を作る        items.json
3. 範囲を選んでもらう      CRUD と外への影響
4. ブラウザを起動し、ログインを待つ
5. 範囲内の項目を実施する  確認スクリプトを 1 本ずつ
6. 結果を書き出す          runs/<runId>/result.json
7. 後片付け               ブラウザ、プロファイル、サーバー
```

### 1. 入力を読む

仕様、対象、条件を読む。仕様がファイルなら、パスとハッシュを控える（`node $AJIMI/scripts/validate.mjs hash <file>`）。貼り付けた文なら、作業場所に `source-<id>.md` として書き、そのハッシュを使う。

### 2. 項目の一覧を作る

`references/items.md` に従って `$WORK/items.json` を作る。

- 仕様やシナリオの箇所ごとに項目を作り、手順に分ける。手順ごとに CRUD（C / R / U / D）を 1 つと、外への影響（`external`）の有無を付ける。
- 項目の `crud` は、手順の中で一番強いもの（D > U > C > R）。`external` は、手順のどれかが true なら true。
- 項目が 1 つもない仕様の箇所は、理由つきで `uncoveredSources` に入れる。空欄のまま残さない。
- `items.json` が既にあれば読み、仕様が変わった箇所だけを直す。項目の `id` は一度振ったら変えない。

書いたら、スキーマに合うかを確かめる。

```sh
node $AJIMI/scripts/validate.mjs items "$WORK/items.json"
```

終了コード 1 なら、出力の `errors` を直して確かめ直す。

### 3. 範囲を選んでもらう

分類ごとの件数を出し、項目の一覧と一緒に利用者に見せる。

```sh
node $AJIMI/scripts/validate.mjs summary "$WORK/items.json"
```

見せ方の例：

| 分類 | 件数 | 項目 |
|---|---|---|
| R（読むだけ） | 2 | T-001 一覧と件数、T-004 検索 |
| C（作る） | 2 | T-002 追加、T-005 共有（外への影響：メールを送る） |
| D（消す） | 1 | T-003 削除 |
| 項目なし | 1 | 6. 保存期間（日付を進める手段がない） |

利用者は、今回のセッションで実施する CRUD（R だけ、R と C、など）と、外への影響を伴う項目を入れるかを選ぶ。

- 範囲は `items.json` には書かない。その回の結果（`result.json` の `scope`）に書く。
- 呼び出しの指示に範囲があれば、それを使う（「読むだけで」は R だけ）。
- 指示がなく、利用者に尋ねられないとき（席を外す、と言われた、など）は、R だけにする。広げない。
- 範囲を自分の判断で広げない。範囲の外の項目を確かめたほうがよいと思ったら、利用者に伝えて、次の回に回す。

### 4. ブラウザを起動し、ログインを待つ

chrome-devtools-mcp を使う回は、`references/devtools-mcp.md` の「2. ブラウザを開き、ログインを待つ」に従う。以下は Playwright のとき。

対象を起動する必要があれば、先にサーバーを起動する（`references/browser-check.md` の「サーバーを起動する」）。

ブラウザは `scripts/browser.mjs` で起動し、開いたままにする。プロファイルは使い捨ての一時ディレクトリに作られ、PID は `$WORK/browser.pid` に書かれる。

```sh
# ログインが要る対象：画面の見える形で、対象の URL を開く
node $AJIMI/scripts/browser.mjs start --work "$WORK" --headed --url <対象の URL>
# ログインが要らない対象（localhost の開発サーバーなど）：画面のない形でよい
node $AJIMI/scripts/browser.mjs start --work "$WORK"
# ブラウザ拡張機能：ビルドした出力（manifest.json のあるフォルダー）を読み込んで起動する（下の「ブラウザ拡張機能のとき」）
node $AJIMI/scripts/browser.mjs start --work "$WORK" --extension dist
```

**ログインが要る対象では、利用者に「開いたブラウザでログインしたら知らせて」と伝えて、そこで止まる。** ログイン画面に自分で何かを入力しない。利用者の返事を待つ。

- `start --headed` が終了コード 3（画面のある環境でない）で終わったら、利用者がログインできるブラウザを開けない。そのことを伝えて止まる。画面のない形に切り替えてログインを試みない。
- 知らせを受けたら、ログインの後の画面に届いていることを確かめてから進む。`node $AJIMI/scripts/browser.mjs pages --work "$WORK"` は、開いているタブの URL（クエリと `#` の後ろを除く）と題名を出す。ログイン画面のままなら、もう一度頼む。
- ログインの手間を省くために、セッションをファイルに書き出して次の回に持ち越さない。

#### Google などがログインを拒むとき（`start --attach`）

Google の OAuth など一部の認証は、リモートデバッグ付きで起動したブラウザでのログインを「このブラウザまたはアプリは安全でない可能性があります」で拒む。`start --headed` は必ずリモートデバッグを付けて起動するので、使うブラウザを正規の Chrome にしても、ほかの引数を外しても通らない。利用者がこの表示を知らせてきたら、`start --headed` で開いたブラウザを `stop` で止め、次の形に切り替える（Chrome 144 以降）。

```sh
node $AJIMI/scripts/browser.mjs start --work "$WORK" --attach --url <対象の URL>   # 正規の Chrome を、リモートデバッグなしで使い捨てのプロファイルで開く
# 利用者がログインし、同じウィンドウで chrome://inspect/#remote-debugging を開いて、リモートデバッグを許可する
node $AJIMI/scripts/browser.mjs connect --work "$WORK"                               # 許可の後、接続先を browser.json に書く
```

- 利用者に頼むのは 2 つ：開いた Chrome でログインすること、ログインの後に `chrome://inspect/#remote-debugging` でリモートデバッグを許可すること。許可の前に `connect` を呼ぶと、終了コード 1（まだ許可されていない）で返る。
- **この形では、プログラムがブラウザに接続するたびに、Chrome が利用者に許可を求める。** 許可がないと接続は時間切れで失敗する。流す前に、許可のダイアログが出たら許可してほしいと利用者に伝える。確認スクリプトは 1 回の実行で 1 回だけつなぐので、1 本流すごとに 1 回許可が要る。画面の作りを読む調査も確認スクリプトにまとめ、接続の回数を減らす。
- `pages` は使えない（タブを読むには接続が要り、そのたびに許可が要る）。ログインできたかは利用者に尋ね、確認スクリプトの `isLoggedOut` で確かめる。
- Chrome を閉じて開き直す回り道（リモートデバッグなしでログインしてから、同じプロファイルをリモートデバッグ付きで開き直す）は使わない。セッションの cookie がブラウザを閉じると消える種類のアプリでは、ログインが外れる。
- 後片付けは同じ `stop`。Chrome を止め、使い捨てのプロファイルを消す。

### 5. 範囲内の項目を実施する

chrome-devtools-mcp を使う回は、`references/devtools-mcp.md` の「3. 項目を実施する」「4. 送信を伴う操作」「5. 結果を書き出す」に従う。以下は Playwright のとき。

`references/browser-check.md` に従って、確認スクリプト `$WORK/browser-check.mjs` を書く。`scripts/runner.mjs` の `run` を使う。`run` は、起動中のブラウザにつなぎ、範囲内の項目を条件ごとに 1 つずつ流す。

- 範囲外の項目は実施せず、`out-of-scope` にする（`run` が決める）。確認スクリプトに範囲外の項目の処理を書いてあっても、呼ばれない。
- 項目ごとに上限時間（既定 60 秒）、ブラウザへの 1 回の命令ごとに上限（既定 5 秒）が付く。進み具合を 1 項目 1 行で標準エラー出力に書く。
- 項目ごとに、期待する結果と実際に見えたものを比べ（`step`）、証跡を残す（`shot`、`save`、`axe`）。

流す前に、何を（スクリプトの名前と項目の数、条件の数）、どれくらいの時間（外側の `timeout` の秒数）流すかを利用者に書く。外側からも `timeout` を掛けて、1 本ずつ流す。

```sh
timeout -k 10 600 env WORK="$WORK" SCOPE=R BASE_URL=<url> node "$WORK/browser-check.mjs" > "$WORK/browser-check.out"; echo "exit=$?"
```

`SCOPE` は手順 3 で選んだ範囲。`R`、`R,C`、`R,C,U,D` のように書き、外への影響を入れるなら末尾に `+external` を付ける（`R,C,U,D+external`）。

終了コードの意味：

| 終了コード | 意味 | 次にすること |
|---|---|---|
| 0 | 範囲内の項目がすべて合格 | 6 へ |
| 1 | 合格でない項目がある | 不合格は、まず確認側を疑う（`references/browser-check.md` の「要素の指定」）。`act` などの引数が文字列でない誤りも、実行全体を止めず、その項目の不合格として `observed` と `detail` に残る。確認側の誤りかは、表の下の手順で見分ける。確認側の誤りなら直して、新しい `RUN_ID` で流し直す |
| 2 | 実行の失敗（`items.json` がスキーマに合わない、ブラウザが起動していない、など） | 出力の `error` を読んで直す |
| 3 | セッションが切れた（ログイン画面に戻された） | 利用者にログインし直してもらい、残りの項目を流す |
| 4 | ブラウザが応答しなくなった | 下の「時間切れのとき」 |

ログインが要る対象では、`run` に `isLoggedOut`（ログイン画面に戻されたかを返す関数）を渡す。項目の途中でログイン画面に戻されたら、その項目を `not-reached` にして止まり、残りを流さない。

不合格（`fail`、`not-reached`）が出たら、返す前に、確認側の誤りかを次の順で見分ける。確認側の誤りの型と正しい書き方は、`references/browser-check.md` の「読み方と待ち方」「操作の落とし穴」にある。

1. **スクリーンショットを開いて見る。** 期待した画面か、エラー画面、空白、ログイン画面、一覧が描かれる前の画面でないかを見る。
2. **送信の応答を `actions[].requests` で見る。** 送信を伴う操作の `requests` に、送信（POST、PUT、PATCH、DELETE）があるかと、その `status` を見る。
   - `status` が空（`null`）で、`blocked` が付いていなければ、「応答が来る前に切れた」と読む。送信の後、応答を待たずに再読み込みや移動をした確認側の誤りを疑う。応答（`page.waitForResponse`）か画面の変化を待つように直す。`act` が拾うのは操作の間と直後の 200 ミリ秒だけなので、応答は `act` の中で待つ。
   - `blocked` が付いていれば、歯止めが止めた送信。項目は `blocked` になる。
   - 送信がそもそもなければ、送信されていない。必須の欄の入れ漏れを疑う。`observed` に残した `validationMessage` や `role=alert` の文字を見る。
3. **数えた件数と、数えた要素を見る。** 件数が期待と違えば、行でない要素（「追加」のリンクなど）を数えていないか、一覧が描かれる前に数えていないかを見る。
4. **確認側の誤りなら、確認スクリプトを直して、新しい `RUN_ID` で流し直す。** 期待する結果は変えない。直しても落ちるものだけを `fail` として返す。

### 6. 結果を書き出す

`run` が `$WORK/runs/<runId>/result.json` と証跡を書く。同じ `runId` の結果があれば上書きせずに止まる。書けたら、スキーマと項目の一覧に合うかを確かめる。

```sh
node $AJIMI/scripts/validate.mjs result "$WORK/runs/<runId>/result.json" --items "$WORK/items.json"
```

確かめるのは、スキーマに加えて次のこと。範囲外の項目が `out-of-scope` になっていて実施した手順がない、範囲内の項目が `out-of-scope` になっていない、`pass` の項目はすべての手順が合格、証跡のファイルがある、歯止めの記録がその回の `guard` と食い違わない。

スクリーンショットは撮っただけで終わらせない。画像を開いて読み、要件の画面が実際に表示されているか（エラー画面、空白、ログイン画面でないか）を確かめる（`references/browser-check.md` の「スクリーンショットを自分で見る」）。

最後に、利用者に次を返す。

- `result.json` のパスと、状態ごとの件数（`pass`、`fail`、`blocked`、`timeout`、`not-reached`、`out-of-scope`）
- 不合格の項目ごとに、手順、期待した結果、実際に見えたもの、証跡のパス
- `blocked` の項目と、止めた通信。確かめるには何が要るか（`guard.allow` に足す、範囲を広げる）を、利用者が決めることとして書く
- 範囲外で実施しなかった項目。合格に数えない
- `uncoveredSources`（項目のない仕様の箇所）

### 7. 後片付け

chrome-devtools-mcp を使う回は、`references/devtools-mcp.md` の「6. 後片付け」に従う。以下は Playwright のとき。

```sh
node $AJIMI/scripts/browser.mjs stop --work "$WORK"      # プロセスグループごと止め、プロファイルを消す。profileRemoved: true を確かめる
kill -- -"$(cat "$WORK/dev.pid")" 2>/dev/null; sleep 1    # 自分で起動したサーバーだけ
curl -sf -o /dev/null <url> && echo "まだ動いている" || echo stopped
```

- `stop` の出力の `stopped` と `profileRemoved` が両方 true であることを確かめる。false なら、残ったものと場所を利用者に伝える。
- サーバーは、自分で起動したものだけを、PID ファイルの PID で止める。元から動いていたものは止めない。
- ログインが要る回で、利用者の返事を待ったまま会話を終えるときは、ブラウザを開いたままにしてよい。そのことと、止め方（`browser.mjs stop`）を伝える。

## 通信の歯止め

範囲が R だけの回では、`run` が `page.route` で GET / HEAD / OPTIONS 以外の通信を止める（`result.json` の `guard: enforced`）。止めた通信は、メソッド、URL、そのときの項目と手順を `blockedRequests` に残す。

- 読むだけでも POST を使う通信（GraphQL の query、計測の送信、POST の検索など）も止まる。止められて最後まで進めなかった項目は `blocked` になる。合格にしない。
- そうした宛先を通すには、`items.json` の `guard.allow` に宛先のパターン（URL の glob。`**` は `/` をまたぐ、`*` はまたがない）とメソッドを書く。**足す前に、宛先と理由を利用者に見せて確かめる。** 確かめたら `confirmedBy: "user"` を付ける。利用者に尋ねられないときは足さず、`blocked` のまま返す。
- 範囲に C / U / D のどれかを含む回では、通信を止めない（`guard: none`）。範囲外の項目は実施しないことで守る。実施中に出た送信を伴う通信は、`actions[].requests` に記録される。
- C と U だけの回の削除のように、範囲に C / U / D を含む回で範囲外の操作を通信の層で止めることはできない。範囲外の項目を実施しないことと、項目の処理に範囲外の操作を書かないことで守る。
- service worker を通る通信も止められるよう、`run` は service worker を通さない設定にする。service worker 自身が裏で出す通信（バックグラウンド同期など）は止められない。

chrome-devtools-mcp のドライバーでは、通信を止められない（`guard: none`）。代わりに、操作の決まりで守る（`references/devtools-mcp.md` の「4. 送信を伴う操作」）。

- 範囲が R だけの回では、送信を伴う操作（ボタンを押す、フォームで Enter を押す）をしない。その操作が要る項目は `not-reached` にし、理由を `detail` に書く。合格にしない。
- 範囲に C / U / D を含む回では、送信を伴う操作の直前に毎回止め、項目、手順、押すものを見せて利用者に確かめる。利用者に尋ねられないときは押さず、その項目を `not-reached` にする。
- 画面を開いただけでページが出す送信（計測など）は止められない。`actions[].requests` に残し、範囲が R だけの回では `findings[]` にも残して利用者に伝える。

## 時間切れのとき

- 項目が上限時間を過ぎたら、`run` はその項目を `timeout` にし、止まったタブだけを閉じる。ブラウザが応答すれば、ログインを保ったまま次の項目に進む。
- ブラウザが応答しなければ、`run` は残りを流さず、終了コード 4 で終わる。`browser.mjs stop` でプロセスグループごと止める（記録した PID を使う。名前で探さない）。ログインが要る回では、起動し直して利用者にログインし直してもらってから、残りの項目を流す。
- 時間切れになった項目は、まず確認側を疑う（待つ要素の誤り、URL の誤り）。`references/browser-check.md` の「止まらない確認スクリプトにする」の手順で、ページのスクリプトが止まっているのかを確かめる。

## ブラウザ拡張機能のとき

開発サーバーのないブラウザ拡張機能は、ビルドした出力（`manifest.json` のあるフォルダー）を `browser.mjs start --extension <フォルダー>` で読み込んで起動する。あとはほかの対象と同じく、`runner.mjs` の `run` で流し、同じスキーマの `result.json` に書く。詳しくは `references/browser-check.md` の「開発サーバーがないとき（ブラウザ拡張機能）」。

- `--extension` は複数渡せる。Playwright 同梱の Chromium で起動する。正規の Chrome は `--load-extension` を受け付けない版があるので、`--attach` とは組み合わせない。
- 読み込んだ拡張機能の ID は、`browser.json` の `extensions[].id` に書かれる。`browser.mjs status` も返す。`status` が `responding: true` と ID を返すことを確かめてから流す。
- `items.json` の `target.baseUrl` には ID を書かず、`chrome-extension://{extension}/newtab.html` のように書く。`run` が `{extension}` を ID に置き換える。複数読み込んだときは、`{extension:<フォルダーの名前>}` でどれかを選ぶ。
- 新しいタブを置き換える拡張機能（`manifest.json` の `chrome_url_overrides.newtab`）は、`chrome://newtab/` を開いて確かめる。`chrome-extension://<ID>/newtab.html` に置き換わる。拡張機能のページの URL を直接開くだけでは、置き換わることを確かめたことにならない。
- ログインが要らなければ、ログインを待つ手順は飛ばす。

## 結果の読み方

`result.json` の項目は `schemas/result.schema.json` にある。`results[].status` の意味：

| status | 意味 |
|---|---|
| `pass` | すべての手順が期待どおりだった |
| `fail` | 期待と違う手順があった。`steps[].observed` に実際に見えたもの |
| `timeout` | 項目の上限時間までに終わらなかった |
| `out-of-scope` | 範囲外のため実施していない。合格ではない |
| `blocked` | 歯止めが送信を止めたため、最後まで進めなかった |
| `not-reached` | 画面に届かなかった（セッション切れ、前提が整わない、確認スクリプトに処理がない）。理由は `detail` |

項目ごとの最新の結果は、`runs/` を新しい順に読めば分かる。まとめのファイルは作らない。`itemsHash` が今の `items.json` のハッシュと違う回は、一覧が変わる前の結果である。

項目に結びつかない発見（項目と関係ない画面のコンソールエラー、表示の崩れ、項目の途中で見えた別の不具合）は、`finding` で `findings[]` に残す。実際に行った操作は `act` で `actions[]` に残る。`actions[].crud` は、操作のときに出た通信から付く（POST は C、PUT / PATCH は U、DELETE は D、ほかは R）。

## dokumi との使い分け

| 頼まれたこと | 使うスキル |
|---|---|
| 仕様書やシナリオどおりに、実際の環境の画面を確かめる（QA） | ajimi |
| AI エージェントが変更したフロントエンドのコードを、PR の前に検証する | dokumi |

## 参照ファイル

| ファイル | 読むタイミング |
|---|---|
| `references/items.md` | 流れの 2 と 3。項目の一覧の作り方、CRUD と外への影響の付け方、範囲の見せ方、`guard.allow` |
| `references/browser-check.md` | 流れの 4 と 5（Playwright のとき）。サーバーの起動と状態の確かめ方、確認スクリプトの書き方、止まらない確認スクリプト、読み方と待ち方、操作の落とし穴、配置の測り方、要素の指定、ウィンドウのサイズで測る、IME の再現、アプリの操作では出せない状態、スクリーンショットを自分で見る |
| `references/devtools-mcp.md` | chrome-devtools-mcp のドライバーを使うとき。使えるかの確かめ方、ログインの待ち方、項目の実施、送信を伴う操作の前に止まる決まり、`result.json` の書き方、後片付け |
| `references/axe.md` | 流れの 5 で axe を実行するとき。取得、実行、「要確認」の扱い |
| `schemas/items.schema.json` | `items.json` の形 |
| `schemas/result.schema.json` | `result.json` の形 |

| スクリプト | 役割 |
|---|---|
| `scripts/browser.mjs` | ブラウザを使い捨てのプロファイルで起動し、開いたままにする（`start --attach` と `connect` は、ログインした Chrome に後からつなぐ形。`start --extension` は、ブラウザ拡張機能を読み込んで起動する形）。状態の確認、開いているタブの確認、停止とプロファイルの削除 |
| `scripts/runner.mjs` | 確認スクリプトの土台。範囲の判定、通信の歯止め、上限時間、証跡、`result.json` の書き出し |
| `scripts/validate.mjs` | `items.json` と `result.json` をスキーマで確かめる。分類ごとの件数、ファイルのハッシュ |
| `scripts/axe-scan.mjs` | axe による自動のアクセシビリティ検査 |
