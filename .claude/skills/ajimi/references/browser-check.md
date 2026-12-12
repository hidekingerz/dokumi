# 実ブラウザで操作する（Playwright のドライバー）

`items.json` の項目を、実際のブラウザで操作して確かめ、証跡を残す。`$WORK` は作業場所、`$AJIMI` はこのスキルのディレクトリ（SKILL.md）。

## 目次

1. [Playwright を用意する](#1-playwright-を用意する)
2. [サーバーを起動する](#2-サーバーを起動する)：起動、状態の確かめ方、停止、開発サーバーがないとき（ブラウザ拡張機能）
3. [確認スクリプトを書く](#3-確認スクリプトを書く)：`runner.mjs` の使い方、前の回のスクリプトを流し直すとき、止まらない確認スクリプトにする、読み方と待ち方、操作の落とし穴、配置を測るとき、要素の指定、デスクトップアプリのウィンドウのサイズ、日本語入力の変換中の Enter、アプリの操作では出せない状態
4. [項目と一緒に見るもの](#4-項目と一緒に見るもの)：コンソールエラー、キーボード操作、状態の表示、アクセシビリティ（axe）
5. [スクリーンショットを自分で見る](#5-スクリーンショットを自分で見る)

## 1. Playwright を用意する

`scripts/browser.mjs` と `scripts/runner.mjs` は、Playwright を次の順で探す。対象のプロジェクトに依存を足さない。

| 場所 | 確かめ方 |
|---|---|
| 対象のプロジェクトの依存 | プロジェクトの直下で `node -e "require('playwright')"` が通る |
| 環境（`NODE_PATH` など） | 同じコマンドが、プロジェクトの外でも通る |
| 作業場所の `tools/` | どちらにもないとき、下のとおりに取得する |

```sh
mkdir -p "$WORK/tools" && (cd "$WORK/tools" && npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1 >/dev/null && npx playwright install chromium)
```

`npm install` は `$WORK/tools/` の中だけを変える。Chromium は Playwright の置き場（`~/.cache/ms-playwright/` など）に入る。取得できないとき（ネットワークに出られない）は、利用者に伝えて止まる。

確認スクリプトは、作業場所に置いても、対象のプロジェクトの直下（`process.cwd()`）から Playwright を探す。対象のプロジェクトがない（URL だけを渡された）ときは、作業場所で実行するか、環境の Playwright を使う。

## 2. サーバーを起動する

対象が URL だけで、既に動いているなら、この節は飛ばす。`curl -sf -o /dev/null <url>` で応答することだけを確かめる。

`project.json` の `commands.dev` を、自分のプロセスグループで起動する。こうしておくと、子や孫のプロセス（`npm` → `node` → `vite`）ごと確実に止められる。PID はグループの先頭になるシェル自身に書かせる（`$!` は `setsid` の PID で、グループの ID と一致しないことがある）。

```sh
setsid sh -c 'echo $$ > "$1/dev.pid"; exec npm run dev' sh "$WORK" > "$WORK/dev-server.log" 2>&1 &
```

作業場所のパスは、引数（`sh "$WORK"` の `$1`）で内側のシェルに渡す。

macOS には `setsid` コマンドがない。`command -v setsid` で確かめ、なければ `setsid` を次の形に置き換える（以下の例も同じ）。

```sh
perl -MPOSIX -e 'setsid(); exec @ARGV' sh -c 'echo $$ > "$1/dev.pid"; exec npm run dev' sh "$WORK" > "$WORK/dev-server.log" 2>&1 &
```

複数のツリー（作業ツリー、ベース、修正案のコピー）を起動するときは、PID ファイルとログをツリーごとに分け、ポートも明示して分ける。

```sh
setsid sh -c 'echo $$ > "$1/dev-head.pid"; exec npm run dev -- --port 5311 --strictPort' sh "$WORK" > "$WORK/dev-head.log" 2>&1 &
(cd "$(cat "$WORK/base.path")" && setsid sh -c 'echo $$ > "$1/dev-base.pid"; exec npm run dev -- --port 5312 --strictPort' sh "$WORK" > "$WORK/dev-base.log" 2>&1 &)
```

別のツリーは作業ツリーの外の一時ディレクトリに置く。`$WORK`（`.git` の中）に置いた worktree では、Vite がファイルを扱えない。

`--port` と `--strictPort` は Vite の引数。他のサーバーではそのツールの指定方法に合わせる。ポートを固定すると、どのツリーがどのポートかを取り違えない。

- **ポートとホストはログから読む。** 指定したポートが使用中だと、多くのサーバーは次の空きポートに移る。`localhost` と `127.0.0.1` のどちらで待ち受けているかもログに従う。
- 応答するまで待つ（`curl -sf <url>` が成功するまで、最大 60 秒程度）。
- 環境変数や外部 API が必要で起動できないときは、プロジェクトのモック手段（MSW、モックサーバー、`.env.example`）を探す。なければ、起動できなかった理由を利用者に伝えて止まる。
- Storybook があり、変更がコンポーネント単体に閉じているなら、Storybook で確かめてもよい。その場合は「アプリ全体では未確認」と書く。

### サーバーの状態を確かめる

サーバーが動いているかは、PID ファイルとポート（URL）だけで確かめる。

```sh
kill -0 "$(cat "$WORK/dev.pid")" 2>/dev/null && echo "プロセスあり" || echo "プロセスなし"
curl -sf -o /dev/null <url> && echo "応答あり" || echo "応答なし"
```

- `kill -0` はシグナルを送らず、プロセスがあるかだけを返す。プロセスがあっても応答するとは限らないので、確認スクリプトを流せるかは `curl -sf` の成否で決める。
- **コマンドラインや環境変数を表示する方法は使わない。** `ps` の `e` オプション（`ps eww`、`ps -E` など）、`pgrep -fl` / `pgrep -a`、`/proc/<pid>/environ` や `/proc/<pid>/cmdline` の読み出しがこれに当たる。コマンドラインや環境変数には、アクセストークンや API キーが入っていることがある。出力はエージェントのログや会話に残り、消せない（実例：生存確認に `ps eww` を使い、シェルの環境にあった GitHub のアクセストークンがサブエージェントのログに残った。利用者はトークンを作り直した）。
- プロセスを名前で探さない。PID が分からなくなったら、そのサーバーは止めずに別のポートで起動し直し、残ったことを利用者に伝える。

確認スクリプトを 1 本流す前に、`curl -sf` でサーバーが応答することを確かめる。応答しなければ、ログの末尾（`tail -n 50 "$WORK/dev-server.log"`）を読んで理由を確かめてから、上の手順で起動し直す。応答しないまま流すと、すべての項目がサーバーの不在で落ち、製品の不合格と区別できない。

確認スクリプトのタスクを途中で止めたときは、止めた後にサーバーが応答するかを確かめ直す。止める操作が、同じタスクやプロセスグループにいたサーバーまで止めることがある（実例：止まった確認スクリプトのタスクを止めたら開発サーバーも止まり、その後の確認が、サーバーが落ちていると気づくまで失敗し続けた）。サーバーは確認スクリプトとは別に、上の `setsid` の形で起動しておく。

### サーバーを止める

終わったら、PID ファイルの PID を使って、起動したグループだけを止め、止まったことを確かめる。

```sh
kill -- -"$(cat "$WORK/dev.pid")" 2>/dev/null; sleep 1
curl -sf <url> >/dev/null && echo "まだ動いている" || echo stopped
```

`pkill -f vite` のように名前で止めない。プロセスの一覧から探して止めることもしない。同じマシンで動いている無関係のサーバーまで止めてしまう。

複数のツリーを見比べるときは、それぞれ同じ方法で別のポートに起動する。

### 開発サーバーがないとき（ブラウザ拡張機能）

ブラウザ拡張機能は、ビルドした出力（`manifest.json` のあるディレクトリ）を Chromium に読み込ませて開く。`chrome.bookmarks` などの拡張機能の API も実物が動くので、モックでは再現しない API の規則まで確かめられる。

`browser.mjs start` に `--extension <ディレクトリ>` を渡すと、拡張機能を読み込んだブラウザを起動する。ほかの対象と同じく、確認スクリプトは `runner.mjs` の `run` で書く。

```sh
npm run build                                                         # dist/ に書き出す（プロジェクトのビルドのしかたに合わせる）
node $AJIMI/scripts/browser.mjs start --work "$WORK" --extension dist # 複数なら --extension を繰り返す
node $AJIMI/scripts/browser.mjs status --work "$WORK"                 # responding: true と extensions[].id を確かめる
```

`items.json` の `target.baseUrl` は、ID の代わりに `{extension}` を書く。

```json
"target": { "baseUrl": "chrome-extension://{extension}/newtab.html", "start": "npm run build", "auth": false }
```

```js
// $WORK/browser-check.mjs。baseUrl を渡さなければ、run は items.json の target.baseUrl の {extension} を ID に置き換えて使う
await run({
  handlers: {
    'T-001': async ({ page, act, step, baseUrl }) => {
      await act(1, '拡張機能のページを開く', baseUrl, () => page.goto(baseUrl)); // chrome-extension://<ID>/newtab.html
      ...
    },
    'T-002': async ({ page, act, step, extensions }) => {
      // 新しいタブを置き換える拡張機能（chrome_url_overrides.newtab）。chrome://newtab/ を開くと chrome-extension://<ID>/newtab.html に移る
      await act(1, '新しいタブを開く', 'chrome://newtab/', () => page.goto('chrome://newtab/'));
      await page.waitForURL(/^chrome-extension:\/\//);
      step(1, new URL(page.url()).host === extensions[0].id, page.url());
    },
  },
});
```

- `{extension}` は、読み込んだ拡張機能が 1 つのときに使う。複数のときは `{extension:<ディレクトリの名前>}`（`browser.json` の `extensions[].name`）で選ぶ。読み込んでいない名前や、拡張機能を読み込まずに起動したブラウザでは、`run` は流さずに終了コード 2 で終わる。
- `browser.mjs` は、Chromium の決まり（`manifest.json` の `key`、なければディレクトリの絶対パス）から ID を求め、起動したブラウザでその ID の `manifest.json` が開けることを確かめてから `browser.json` に書く（`extensions[].verified`）。確かめられなければ、終了コード 1 で終わる。
- 新しいタブを置き換える拡張機能は、`chrome://newtab/` を開いて、拡張機能のページに置き換わることを確かめる。拡張機能のページの URL を直接開くだけでは、置き換わることを確かめたことにならない。
- ポップアップやオプションのページは、`new URL('popup.html', baseUrl)` のように `baseUrl` から作った URL を直接開く。`page.goto` に渡す URL の `{extension}` は置き換わらない。
- プロファイルは、ほかの対象と同じく使い捨てで、`browser.mjs stop` で消える。同じブラウザで流す項目どうしでは、ブックマークや `chrome.storage` が共有される。前の項目が作ったデータに頼らない。
- 製品版の Google Chrome と Edge は `--load-extension` を受け付けない。`--extension` を渡すと、`browser.mjs` は Playwright 同梱の Chromium で起動する（`AJIMI_CHROMIUM` も使わない）。`--attach` とは組み合わせない。
- 拡張機能のページは CSP が厳しく、ページへのスクリプトの差し込み（`page.addScriptTag`）は拒否される。`page.evaluate` は使える。
- 確認に使うデータ（ブックマーク、履歴）は、`page.evaluate` から拡張機能の API を呼んで作る。

## 3. 確認スクリプトを書く

確認スクリプトを `$WORK/browser-check.mjs` に書き、`scripts/runner.mjs` の `run` を呼ぶ。手作業の確認ではなくスクリプトにするのは、次の回や、範囲を変えた回に、同じ確認を流し直せるようにするため。条件ごとに分けるなら `browser-check-<名前>.mjs` にする。

`run` は、`browser.mjs start` で起動したブラウザにつなぎ、範囲内の項目を、条件ごとに 1 つずつ新しいタブで流す。範囲外の項目、処理のない項目は呼ばない。ブラウザを閉じずに接続だけを切るので、ログインは次のスクリプトにも残る。

下は形を示す例。URL、ルーティングの方式、要素の名前は対象に合わせて書き換える。要素は役割と名前（`getByRole(role, { name })`）で探す（下の「要素の指定」）。

```js
// $WORK/browser-check.mjs
// 実行: timeout -k 10 600 env WORK="$WORK" SCOPE=R BASE_URL=<url> AJIMI=<ajimi のディレクトリ> node "$WORK/browser-check.mjs"
const { run } = await import(`${process.env.AJIMI}/scripts/runner.mjs`);
const BASE = process.env.BASE_URL;

await run({
  baseUrl: BASE,
  // 条件。指定がなければデスクトップ幅だけ。theme: 'dark' でダークにする
  conditions: [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }],
  // ログインが要る対象だけ。項目のあとに呼ばれ、true ならセッション切れとして止まる
  isLoggedOut: async (page) => new URL(page.url()).pathname.startsWith('/login'),
  handlers: {
    // キーは items.json の項目の id。手順の番号は items.json の steps[].n に合わせる
    'T-001': async ({ page, act, step, shot }) => {
      await act(1, '検索の画面を開く', '/#/search', () => page.goto(`${BASE}/#/search`));
      // 遷移や操作の後は、期待する要素が現れるのを待ってから値を読む。待たずに読むと、描画前の状態を読んで偽の不合格になる
      const button = page.getByRole('button', { name: '検索' });
      await button.waitFor();
      step(1, await button.isDisabled(), `disabled=${await button.isDisabled()}`);
      await page.getByRole('textbox', { name: 'キーワード' }).fill('りんご');
      await act(2, '検索を押す', '検索', () => button.click());
      const results = page.getByRole('list', { name: '検索結果' }).getByRole('listitem');
      await results.first().waitFor();
      step(2, (await results.allTextContents()).join(' | ').includes('りんご'), await results.allTextContents());
      await shot('results');
    },
    'T-002': async ({ page, act, step, expectErrors, finding }) => {
      await act(1, '検索の画面を開く', '/#/search', () => page.goto(`${BASE}/#/search`));
      await page.getByRole('textbox', { name: 'キーワード' }).fill('りんご');
      // 失敗を意図して起こす。意図して起こした失敗は consoleErrors / failedRequests に数えない
      expectErrors(true);
      await page.route('**/api/items*', (route) => route.fulfill({ status: 500, body: '{}' }));
      await act(2, '検索を押す', '検索', () => page.getByRole('button', { name: '検索' }).click());
      const shown = await page.getByRole('alert').filter({ hasText: '検索に失敗しました' }).waitFor({ timeout: 3000 }).then(() => true, () => false);
      step(2, shown, shown ? '「検索に失敗しました」が出た' : 'エラーの表示が出なかった');
      // 横方向のはみ出しのように、項目の手順にない発見は finding に残す（合否には混ぜない）
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (overflow) finding({ kind: 'layout', summary: '検索の画面で横スクロールが出る' });
    },
  },
});
```

項目の処理に渡されるもの：

| 名前 | 役割 |
|---|---|
| `page` | 項目ごとに新しく開いたタブ。条件の幅と高さ、テーマが付いている |
| `act(n, 操作, 対象, fn)` | 手順 n の操作。`fn` の間に出た通信を `actions[]` に記録し、通信から CRUD を付ける。止めた通信は、この手順のものとして `blockedRequests` に残る |
| `step(n, 合否, 見えたもの)` | 手順 n の判定。見えたもの（文字、件数、測った値）を必ず渡す。`observed` に残る |
| `shot(名前, options)` | スクリーンショット。`runs/<runId>/shots/` に保存し、証跡に足す。既定は `fullPage: true`。環境変数 `SHOTS_DIR` を渡すと、そこに保存する（dokumi から呼ばれたときは `$WORK/shots`）。`runs/<runId>/` の外に置くときは、ファイル名の先頭に `runId` が付く |
| `save(種類, 名前, 値, 注記)` | 測った値、DOM、コンソールの出力などを証跡として保存する。種類は `measurement`、`dom`、`console`、`network` |
| `axe(状態の名前)` | axe による検査（`references/axe.md`）。結果を `runs/<runId>/axe/` に保存する |
| `finding({ kind, summary, evidence })` | 項目の手順の外で気づいたことを `findings[]` に残す |
| `expectErrors(true)` | この後に出るコンソールエラーと失敗した通信を数えない |
| `notReached(理由)` | 前提が整わない（データがない、権限が足りない）ときに呼ぶ。項目は `not-reached` になる |
| `condition`、`item`、`baseUrl` | 今の条件、`items.json` の項目、渡した URL |

- **手順の番号は `items.json` と合わせる。** `step` を呼ばなかった手順は `not-run` になり、項目は `fail`（「手順 n の結果が記録されていない」）になる。
- **`act` の操作と対象、`shot` と `save` の名前は、空でない文字列で渡す。** 手順の番号は 1 以上の整数で渡す。合わない値（取れなかった `href` の `undefined` など）を渡すと、`run` はその手順を不合格にして項目を止め、`observed` と `detail` に「act の target が文字列でない（undefined）」のように残す。`act` の `fn` は実行せず、`actions[]` にも残さない。実行全体は止めない（終了コード 2 にしない）。この不合格は確認側の誤りなので、確認スクリプトを直して流し直す。`step` の見えたものは、JSON にできない値でも文字にして残す。
- **送信を伴う操作は `act` で包む。** 包まない操作の通信は `actions[]` に残らない。範囲が R だけの回では、包まなくても通信は止まる。
- **項目の処理に、その項目の手順にない操作を書かない。** 範囲に C / U / D を含む回では、通信を止めない。範囲外の操作を処理に書くと、そのまま実行される。
- **前の項目が残した状態に頼らない。** 項目は新しいタブで開くが、ログインと、サーバーのデータは前の項目のものが残る。前の項目が消したデータを、次の項目で使わない。

### 前の回のスクリプトを流し直すとき

範囲を変えた回や、仕様が変わった後の回では、前の回の `browser-check.mjs` を流し直す。`RUN_ID` を変えて流すので、前の回の結果は残る。

- 確認スクリプトを直すなら、直す前のものを `$WORK/browser-check.<前の runId>.mjs` に写してから直す。
- 直すのは要素の探し方だけにする。項目の `id`、手順の番号、期待する結果は変えない。期待する結果を変えるなら、それは確認の直しではなく、仕様の読み替え。`items.json` を直す（`references/items.md` の「既にある一覧を直す」）。
- 不合格が、確認側の前提が変わったためか、本当に壊れたためかを決めるのは、結果を読む側（dokumi から呼ばれたときは dokumi）。ajimi は、流した結果をそのまま返す。

### 止まらない確認スクリプトにする

確認が途中で止まると、利用者もエージェントも、終わったのか止まったのか遅いだけなのかを見分けられない（実例：既存の確認スクリプト 3 本と今回の確認を 1 つのコマンドにまとめて流し、結果が返らないまま約 1 時間半が過ぎた。利用者が「まだやってる？」と 2 回尋ねた。下の形に直すと、どれも 2 分以内に終わった）。操作がページのスクリプトを止める不具合（終わらないループなど）もある。Playwright の `page.evaluate` には上限がないので、そのまま待つと戻ってこない。

`runner.mjs` の `run` は、次をはじめから守る。自分で確認スクリプトの土台を書くとき（WebKit や Firefox で確かめるときなど）も、同じ形にする。

- **項目ごとに上限時間を付ける。** 目安は項目ごとに 60 秒（`SECTION_MS`）、ブラウザへの 1 回の命令（待つ、押す、閉じる）ごとに 5 秒（`STEP_MS`、`page.setDefaultTimeout`）。上限を過ぎた項目は `timeout` にして、次の項目に進む。ほかの項目の結果は捨てない。重い操作を繰り返す項目（ページ送りを 8 回押す、など）は、繰り返しごとの時間も `save('measurement', ...)` で残す。
- **項目の始まりと結果を 1 行ずつ標準エラー出力に書く。** `[3/12] desktop T-007 複数選択して一括移動 …` で始め、`[3/12] desktop T-007 複数選択して一括移動 … ok 2.1s` で終える。結果は `ok`、`NG <件数> 件`、`時間切れ`、`blocked`、`not-reached` のどれか。止まったときに、どの項目で止まったかが出力から分かる。
- **外側からも `timeout` を掛ける。** スクリプトの中の上限が効かない止まり方（Node 自身が止まる、など）に備える。秒数の目安は、範囲内の項目の数 × 条件の数 × 項目ごとの上限に、起動と後片付けの分（60 秒程度）を足したもの。`timeout -k 10 <秒>` とし、`TERM` で止まらなければ 10 秒後に `KILL` で止める。
- **確認スクリプトは 1 本ずつ実行する。** 1 本終わるごとに、合格・不合格・時間切れの数を利用者に返してから次に進む。複数のスクリプトを 1 つのコマンドにまとめて流さない。前の回のスクリプト（流し直すもの）も同じ。
- **長くかかる確認は、始める前に見込みを伝える。** 何を（スクリプトの名前と項目の数、条件の数）、どれくらいの時間（外側の `timeout` の秒数）流すかを、流す前に利用者に書く（SKILL.md の流れの 5）。

項目が時間切れになったときは、`run` が止まったタブだけを閉じ、ブラウザが応答するかを確かめる。応答すれば、ログインを保ったまま次の項目に進む。応答しない（`run` が終了コード 4 で終わった）か、外側の `timeout` で止まったときは、次のスクリプトに進む前に後片付けをする。

```sh
# ブラウザが応答するか。PID は browser.mjs start が書いたもの
node $AJIMI/scripts/browser.mjs status --work "$WORK"
# 応答しなければ、そのブラウザのプロセスグループだけを止め、プロファイルを消す（stopped と profileRemoved を確かめる）
node $AJIMI/scripts/browser.mjs stop --work "$WORK"
# サーバーがまだ応答するか（止める操作がサーバーまで止めていないか）
curl -sf -o /dev/null <url> && echo "応答あり" || echo "応答なし"
```

- ブラウザは `browser.mjs start` が、確認スクリプトとは別のプロセスグループで起動する。確認スクリプトが `KILL` で止まっても、ブラウザは残る（ログインも保たれる）。PID は `$WORK/browser.pid` にあり、`browser.mjs` はそれで確かめて止める。プロセスの一覧から名前で探さない（「サーバーの状態を確かめる」と同じ理由）。
- ログインが要る回でブラウザを止めたら、起動し直して利用者にログインし直してもらってから、残りの項目を流す。
- サーバーが応答しなければ、ログの末尾を読んでから、「サーバーを起動する」の手順で起動し直す。
- WebKit や Firefox で確かめるとき（`webkit.launch()` など）は、スクリプトの中でブラウザを起動するので、`browser.mjs` の PID を使えない。外側の `timeout` は `TERM` で止め（Playwright がブラウザを閉じる）、残っていないことを確かめられなかったら、利用者に伝える。

時間切れになった項目は、まず確認側を疑う（待つ要素の誤り、URL の誤り）。その項目だけを上限を延ばして（`SECTION_MS`）流し直し、操作の直後に `Promise.race([page.evaluate(() => true), new Promise((r) => setTimeout(r, 5000, 'timeout'))])` が `true` を返すかを見る。返らなければ、ページのスクリプトが止まっている。それを証拠に、その項目の `timeout` を不具合として返す。返るなら、待ち方か要素の指定が誤っている。確認スクリプトを直して流し直す。

時間切れになった項目では、止まった後の手順は行われない（`steps[].status` が `not-run`）。それらの手順を確かめたければ、別の項目に分けて流す。

### 読み方と待ち方

確認側の誤りで偽の不合格が出やすいのは、次のもの（実例：本番に当てた 26 項目の回では、不合格と届かずの 11 件のうち 10 件が、確認スクリプトの書き方の誤りだった。この節と「操作の落とし穴」の、送信、一覧、行、必須の欄の型がそれにあたる）。

- **内容が差し替わる画面は、要素ではなく内容を待つ。** 条件を変えると同じ場所の要素が再計算で入れ替わる画面（一覧、提案、検索結果）では、「要素が現れるまで待つ」はすぐ通ってしまい、古い内容を読む。操作の前に内容を控え、変わるまで待つ。

  ```js
  // locator は読むたびに探し直すので、要素が入れ替わっても新しい内容を読む
  const first = page.getByRole('list', { name: '提案' }).getByRole('listitem').first();
  const before = await first.textContent();
  await page.getByRole('button', { name: 'イタリア流' }).click();
  for (const end = Date.now() + 5000; Date.now() < end && (await first.textContent()) === before;) await page.waitForTimeout(100);
  // 変わらないのが正しい場合もあるので、ここでは落とさず、後のアサーションで判定する
  ```

  再計算に遅延（デバウンス、`setTimeout`）がある画面では、その間に要素が一時的に消えることもある。位置や文字を読む直前に、要素があることをもう一度待つ。
- **閉じた `<details>` や非表示の要素の文字は `innerText` に出ない。** `innerText` は表示されている文字だけを返す。折りたたまれた中身を読むなら `textContent` を使うか、開いてから読む。ユーザーに見えていることを確かめたいときは `innerText`、内容が正しいことを確かめたいときは `textContent`、と使い分ける。

- **送信の後は、応答か画面の変化を待ってから、再読み込みや移動をする。** 送信の応答が来る前に再読み込みや移動をすると、ブラウザが送信を途中で切る。サーバーに届かないまま切れると、データは変わらず、偽の不合格になる。

  ```js
  // 誤り：要素が消えるのを待っただけで再読み込みする。削除の POST の応答が来ないまま切れ、ファイルが残る
  await act(2, '削除を確定する', '削除', () => dialog.getByRole('button', { name: '削除' }).click());
  await row.waitFor({ state: 'detached', timeout: 10000 });
  await page.reload();

  // 正しい：送信の応答を待ってから進む。応答を待てないときは、画面の変化（ダイアログが閉じる、件数が変わる）を待つ
  await act(2, '削除を確定する', '削除', () => Promise.all([
    page.waitForResponse((res) => res.request().method() !== 'GET' && res.url().includes('/api/files')),
    dialog.getByRole('button', { name: '削除' }).click(),
  ]));
  await page.reload(); // 再読み込みで確かめるのは、応答が来た後
  ```

  送信の応答は `act` の中で待つ。`act` は、操作の間と直後の 200 ミリ秒に出た通信と、その間に来た応答の `status` を `actions[].requests` に残す。
- **一覧は、描かれてから読む。** 追加して一覧に戻った直後に行を探すと、一覧が描かれる前の状態を読み、行が見つからない。

  ```js
  // 誤り：一覧に戻った直後に数える。描かれる前なら 0 件になる
  const found = await page.getByRole('link').filter({ hasText: '新しい曲' }).count();

  // 正しい：探す行を待ってから読む
  const row = page.getByRole('link').filter({ hasText: '新しい曲' });
  await row.waitFor();

  // 「ない」ことを確かめるとき：一覧が描かれたこと（見出しや、ほかの行）を待ってから数える
  await page.getByRole('heading', { name: '曲の一覧' }).waitFor();
  await page.getByRole('link').filter({ hasText: '既にある曲' }).waitFor();
  const left = await page.getByRole('link').filter({ hasText: '消した曲' }).count();
  ```
- **行は、行を表す手がかりで絞ってから数える。** 一覧の中のリンクをすべて数えると、「曲を追加」のような行でないリンクも行に数える。

  ```js
  // 誤り：一覧の中のリンクをすべて行として数える。「曲を追加」も 1 行に数える
  const count = await list.getByRole('link').count();

  // 正しい：行だけが持つ手がかりで絞る。リンクなら詳細の URL の形（/songs/<id>）。追加の URL（/songs/new）は除く
  const rows = list.locator('a[href^="/songs/"]:not([href="/songs/new"])');
  // 表なら role=row。見出しの行も role=row なので、見出しの行を除いて数える
  const dataRows = page.getByRole('table', { name: '曲' }).getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
  ```

### 操作の落とし穴

確認側の誤りは、待ち方のほかに、操作の組み立てでも起きる（実例：最初に出た不合格 18 件のうち 12 件が、確認スクリプト側の誤りだった）。

- **状態を作ったら、検査の前に、その状態になっていることを確かめる。** 「複数選択した状態で〜」を確かめるなら、選択された要素の数を先に読む。作ったつもりの状態ができていないと、その後の確認は別の状態を見たまま全部通る。
- **修飾キーつきクリックの意味は、アプリごとに違う。** Cmd / Ctrl + クリックが複数選択とは限らない（「バックグラウンドで開く」の実装もある）。仕様かコードで確かめてから使う。
- **macOS では Ctrl + クリックが右クリックになる。** Ctrl を使う操作は macOS では確かめられない。確かめていないと書く。
- **`dragTo` は、ドラッグの途中でページをスクロールして、掴む対象がずれることがある。** viewport を縦に広げてスクロールをなくし、`page.mouse.move` / `down` / `up` で組み立てる。移動は `{ steps: 10 }` のように 2 回以上に分ける（1 回の移動では `dragover` が出ないブラウザがある）。
- **スクロールの直後に開いたメニューは、すぐ閉じることがある。** スクロールでメニューを閉じる実装だと、要素を画面に入れるためのスクロールが、直後の右クリックで開いたメニューを閉じる。スクロールが止まるのを待ってから開く。
- **送信の前に、必須の欄を確かめて入れる。** 必須の欄を空のまま送信を押すと、ブラウザやアプリの検証で送信されず、画面が移らない。その後の確認は全部落ちる。

  ```js
  // 誤り：「練習日」を入れずに「記録する」を押す。送信されず、画面が移らない
  await act(2, '記録する', '記録する', () => page.getByRole('button', { name: '記録する' }).click());

  // 正しい：送信の前に必須の欄を入れる。送信の後に画面が移らなければ、検証の表示を観察に残す
  await page.getByRole('textbox', { name: /練習日/ }).fill('2026-12-01');
  await act(2, '記録する', '記録する', () => page.getByRole('button', { name: '記録する' }).click());
  const moved = await page.waitForURL(/\/records\//, { timeout: 3000 }).then(() => true, () => false);
  if (!moved) {
    const messages = await page.locator('input, select, textarea').evaluateAll((els) => els.filter((e) => e.validationMessage).map((e) => `${e.name || e.id}: ${e.validationMessage}`));
    const alerts = await page.getByRole('alert').allTextContents();
    step(2, false, { validationMessage: messages, alert: alerts });
  }
  ```
- **必須かどうかは、`required` 属性だけで見ない。** ラベルに `*` があるのに `required` 属性がない欄もある（アプリが送信のときに自分で検証する）。属性だけで必須の欄を集めると、その欄を入れ漏らす。

  ```js
  // 誤り：required 属性だけで必須の欄を集める。ラベルに * がある「楽器」を見落とす
  const required = await page.locator('[required]').all();

  // 正しい：required、aria-required、ラベルの * のどれかで見る。迷う欄は、空で送信したときの検証の表示（validationMessage、role=alert）で確かめる
  const requiredNames = await page.locator('input, select, textarea').evaluateAll((els) => els
    .filter((e) => e.required || e.getAttribute('aria-required') === 'true' || [...(e.labels ?? [])].some((l) => l.textContent.includes('*')))
    .map((e) => e.name || e.id));
  ```
- **前の確認の失敗は、次の確認に持ち越される。** 開いたままのダイアログ、選択されたままの項目、消えなかったデータが残る。確認ごとにデータを作り直すか、ページを読み直す。

### 配置を測るとき

位置、高さ、折り返し、はみ出しは、表示される中身で結果が変わる。1 つの条件で「収まる」と確かめても、文字が数文字長い別の条件では収まらないことがある（実例：状態行に足したリンクが、隣のラベルが「厚手でよさそう」なら同じ行に収まり、「ふつうの厚さでよさそう」なら次の行に折り返して、下の内容を 24px 押し下げた。同じ変更を別々に検証して、結論が分かれた）。

- その領域に出る文字列や要素のうち、長さや数が変わるものを挙げる（状態で変わるラベル、API から来る値、選択肢の名前、件数）。
- **短い場合と長い場合の両方**で測る。日付、入力、設定、`page.route()` の応答を変えて作る。追加した要素自身の表示が変わる場合（選択後にラベルが長くなる、など）も含める。
- **API をモックするときは、モックが選んだ値が結果を決めていないか疑う。** 少なくとも 1 回は、モックなしの実際の応答でも測る（外に出られる環境なら）。
- 前の版と比べる仕様（「今より下がらない」）は、同じ条件で前の版も測り、条件ごとに並べる。
- **比べるのは、2 つの版で同じ内容が表示された組だけ。** 実際の API は、回数制限や一時的な失敗で、2 回の呼び出しに別の応答を返すことがある（片方は予報、片方はエラー表示）。測った値と一緒に、その領域に表示された文字列を記録し、一致した組だけを比較に使う。一致しなかった組は「比較できず」として残し、不合格にも合格にも数えない。実際の応答が安定しないときは、モックした条件を主にして、実際の応答は取れた分だけ添える。
- 「今日」で変わる表示（季節、曜日）は、`page.clock.setFixedTime()` で日付を固定して作る。折り返しはフォントでも変わるので、測った環境のフォントを結果に残す。
- 結果には、測った条件と値をすべて残す（`save('measurement', ...)`）。「375px で確認」だけでは、どの内容で測ったのかが分からない。

1 つでも仕様に反する条件があれば、その条件を添えて不合格にする。一部の条件だけで起きるなら、どの条件で起きるかを `observed` に書く。

### 要素の指定

要素は、役割と名前（`page.getByRole(role, { name })`）で探すのを基本にする。役割と名前は、利用者（支援技術を使う人も含む）が要素を見分ける手がかりそのもの。見つかれば「その名前でその役割の要素が見えている」ことの確認にもなる。修正でタグやクラス名が変わっても、仕様が同じなら変わりにくい。

- 範囲を絞るときも、役割と名前でたどる（`page.getByRole('list', { name: 'メモ' }).getByRole('listitem')`）。
- 役割を持たない要素（ただの段落など）は、見える文字列（`getByText`）で探す。
- クラス名、タグ、DOM の位置（`nth-child`、別の要素の `first()`）で探すのは、役割と名前でも見える文字列でも特定できないときだけにする。そのときは、理由をスクリプトの注釈に書く。再検証で真っ先に壊れるのは、この探し方をした項目。
- 役割と名前で特定できないこと自体が、アクセシビリティの問題であることが多い（名前のないボタン、見出しの形をした `div`）。axe の結果と突き合わせる。

不合格が出たら、まず確認側を疑う（待機の不足、URL やセレクタの誤り）。確認方法が正しいと確かめてから、`fail` として返す。

### デスクトップアプリのウィンドウのサイズで測る

デスクトップアプリ（Tauri、Electron）の画面は、利用者のウィンドウのサイズで開く。モバイル幅とデスクトップ幅の 2 条件は Web アプリ向けの既定で、どちらも縦に 800px 前後ある。それより低いウィンドウでは、2 条件で収まっても、実機では開いた直後からスクロールが出る（実例：設定ウィンドウの中身は約 546px で、ウィンドウは `.inner_size(520.0, 520.0)` だった。375×812 と 1280×800 では収まり、利用者が実機で開いて見つけた）。

ウィンドウのサイズは、呼び出しの条件として渡される（dokumi から呼ばれたときは `project.json` の `desktop`）。渡されたら、次を足す。ほかの条件の確認はそのまま残す。

1. ウィンドウの一覧から、確かめる画面を表示するウィンドウを選ぶ。ラベル（`settings` など）と、そのウィンドウが開く URL（`WebviewUrl::App("index.html#/settings")`、`loadURL` / `loadFile`）で対応を取る。`source` が「未特定」のウィンドウは、コードを読んで値を決める。決められなければ、そのウィンドウのサイズでの確認をしなかったと利用者に伝える。
2. ウィンドウの `width` と `height` を条件（`conditions` の 1 つ。`window` にラベルと設定の場所を書く）にして、その画面を開く。Tauri の `inner_size` と、Electron の既定（`useContentSize: false`）の `width` / `height` の違いに注意する。Electron の既定はタイトルバーと枠を含む外側のサイズなので、中身はそれより小さい。外側のサイズで測って収まっても、収まるとは言えない。タイトルバーと枠の分（OS で違う）を引いた値でも測るか、測った値が外側のサイズであることを書く。`useContentSize: true` なら、値は中身のサイズなのでそのまま使う。
3. 開いた直後に、ページ全体のはみ出しを測る。下は測り方だけを示す断片。実際は、`run` の `conditions` にウィンドウのサイズを足し、項目の処理の中で測る。

   ```js
   // conditions: [{ name: 'window-settings', width: 520, height: 520, window: 'settings（src-tauri/src/settings_window.rs:4）' }]
   'T-010': async ({ page, act, step, shot, save, condition }) => {
     await act(1, '設定を開く', '#/settings', () => page.goto(`${BASE}/#/settings`));
     await page.getByRole('heading', { name: '設定' }).waitFor();
     const m = await page.evaluate(() => {
       const s = document.scrollingElement;
       return { scrollHeight: s.scrollHeight, clientHeight: s.clientHeight, scrollWidth: s.scrollWidth, clientWidth: s.clientWidth };
     });
     save('measurement', 'scroll', m, `${condition.window} で開いた直後`);
     step(1, m.scrollHeight <= m.clientHeight && m.scrollWidth <= m.clientWidth, m);
     await shot('window', { fullPage: false }); // fullPage にしない。ウィンドウに見える範囲を撮る
   },
   ```

   ページ全体ではなく、中の要素（`main` など）がスクロールする作りなら、その要素でも同じ値を測る。
4. 中身の量が変わる条件（知らせが 1 行増える、一覧が長い、エラーが出る）でも同じように測る。「配置を測るとき」と同じく、短い場合と長い場合の両方で測る。
5. 最小サイズ（`minWidth` / `minHeight`）が決まっていれば、その大きさでも測る。利用者はそこまで縮められる。

はみ出していれば、測った値（`scrollHeight` と `clientHeight`、`scrollWidth` と `clientWidth`）と、設定の値とその場所を証跡にする。「ウィンドウのサイズで開くとスクロールが出る」と、値つきで `observed` に書く。

### 日本語入力の変換中の Enter を再現する

入力欄で Enter を「決定」に使う画面を確かめるときに使う。Playwright の `keyboard.press` や `fill` では、変換中の状態を作れない。Chromium の CDP で、変換中の文字を置き、変換を確定する Enter を送る。変換を確定する Enter は、Chrome では `isComposing: true`、`keyCode: 229` の `keydown` として届く。下は形を示す断片。実際は項目の処理の中に書く（`step` の番号は項目の手順に合わせる）。

```js
// 確認側の前提を確かめるため、届いた keydown を記録する
await page.evaluate(() => {
  window.__keys = [];
  document.addEventListener('keydown', (e) => window.__keys.push({ key: e.key, isComposing: e.isComposing, keyCode: e.keyCode }), true);
});
const input = page.getByRole('textbox', { name: '品名' });
const items = page.getByRole('list', { name: 'メモ' }).getByRole('listitem');
await input.focus();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Input.imeSetComposition', { text: 'しょうゆ', selectionStart: 4, selectionEnd: 4 });
await cdp.send('Input.dispatchKeyEvent', {
  type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, // nativeVirtualKeyCode は付けない
});
await cdp.send('Input.insertText', { text: 'しょうゆ' }); // 変換の確定
const keys = await page.evaluate(() => window.__keys);
// 変換中の Enter として届いていなければ、確認の前提が崩れている。項目を not-reached にする
if (!keys.some((k) => k.key === 'Enter' && k.isComposing && k.keyCode === 229)) notReached(`変換中の Enter を作れなかった: ${JSON.stringify(keys)}`);
step(2, (await items.count()) === 0, await items.allTextContents()); // 変換を確定しただけでは一覧に足されない
await page.keyboard.press('Enter'); // 確定した後のふつうの Enter
step(3, (await items.count()) === 1, await items.allTextContents()); // 確定した後の Enter で一覧に足される
```

- **届いた `keydown` を先に確かめる。** `isComposing: true` と `keyCode: 229` で届いていなければ、変換中の状態を作れていない。その後の結果は、変換中の Enter についての証拠にならない（「操作の落とし穴」の 1 つ目と同じ）。
- **確定の後のふつうの Enter も確かめる。** 変換中の Enter を除く修正で、Enter での決定そのものが壊れていないことを示す。
- **`nativeVirtualKeyCode: 229` を付けない。** macOS では Chrome のショートカットとして解釈され、タブが `chrome://settings/help` に移ったことがある。製品の不具合に見えるが、確認方法の誤りである。`windowsVirtualKeyCode` だけを付ける。ページの URL が変わっていないことも確かめる。
- CDP は Chromium だけで使える。WebKit と Firefox では確かめられない。

### アプリの操作では出せない状態を確かめる

props やデータ次第の状態（0 件、大量、長い文字列）が、アプリの画面からは作れないことがある。次の順で試す。

1. **API の応答を差し替える。** `page.route()` で空配列、大量のデータ、エラー、遅延を返す。データが API から来るなら、これが実際の経路に最も近い。
2. **検証用のページでコンポーネントを描画する。** 対象のソースが手元にあり、開発サーバーを自分で起動したときだけ使える。開発サーバーはプロジェクト直下のファイルを配信するので、作業ツリーの中の一時置き場 `.ajimi/review/` に HTML と小さなエントリを置けば、アプリのビルド設定のままコンポーネントを任意の props で描画できる。`$WORK`（作業ツリーの外）に置いたファイルは配信されない。置く前に `.ajimi/` を `git rev-parse --git-path info/exclude` が指すファイルに足してローカルでだけ無視し、確かめ終わったら HTML を `$WORK/review/` に移して `.ajimi/` を消す。作業ツリーに書くのはこの一時置き場だけで、使い終わったら残さない。

   ```html
   <!-- .ajimi/review/empty.html → <url>/.ajimi/review/empty.html で開く -->
   <div id="root"></div>
   <script type="module">
     import { createElement } from 'react';
     import { createRoot } from 'react-dom/client';
     import '/src/styles.css';
     import { HomePage } from '/src/pages/HomePage';
     createRoot(document.getElementById('root')).render(createElement(HomePage, { items: [] }));
   </script>
   ```

   この方法で確かめたものは「コンポーネント単体で確認。アプリの経路では到達しない」と書く。
3. ソースを一時的に書き換えて状態を作ることはしない（確かめる対象を変えてしまう）。

## 4. 項目と一緒に見るもの

項目ごとの確認に加えて、項目で開いた画面で次を見る。仕様に書かれていなくても、気づいたものは `finding` で `findings[]` に残す（項目の合否には混ぜない）。

| 項目 | 確かめ方 |
|---|---|
| コンソールエラー、未処理例外 | `run` が項目ごとに `consoleErrors` に残す。意図して起こした失敗は `expectErrors(true)` の後に起こす |
| 失敗したリクエスト、4xx / 5xx | `run` が項目ごとに `failedRequests` に残す。歯止めで止めた通信は `blockedRequests` に分けて残る |
| 横方向のはみ出し | `scrollWidth > clientWidth` |
| デスクトップアプリのウィンドウのサイズ（条件として渡されたとき） | 画面のウィンドウのサイズと最小サイズを条件にして開き、`document.scrollingElement` の `scrollHeight > clientHeight` と `scrollWidth > clientWidth` を測る（3 の「デスクトップアプリのウィンドウのサイズで測る」） |
| キーボード操作 | `Tab` で操作要素に到達でき、`Enter` / `Space` で動き、フォーカスが見える（フォーカス時のスクリーンショット） |
| 日本語入力（Enter で決定する入力欄） | CDP で変換中の状態を作り、変換を確定する Enter で決定されないこと、確定した後の Enter で決定されることを確かめる（3 の「日本語入力の変換中の Enter を再現する」） |
| 状態の表示 | ローディング、空、エラーを実際に出す。`page.route()` で応答を遅らせる、空配列を返す、500 を返す |
| アクセシビリティ違反 | 項目の処理の中で `axe(状態の名前)` を呼ぶ（`references/axe.md`）。プロジェクトにも環境になければ、作業場所の `tools/` に取得して使う。取得もできないとき（ネットワークに出られない）だけ、`result.json` の `axe.ran` が false になり、理由が `axe.reason` に残る |
| 長い文字列、大量データ | 入力や `page.route()` の応答で与え、崩れないかをスクリーンショットで確認 |
| 文字の拡大（仕様が文字の大きさに触れるとき） | モバイル幅で、その要素の `font-size` を測ってから `page.addStyleTag({ content: 'html { font-size: 200% !important }' })` で拡大し、もう一度測ってスクリーンショットを撮る。値が増えなければ `px` で固定されている。切れ（`overflow` が `visible` でない要素で `scrollHeight > clientHeight` か `scrollWidth > clientWidth`。縦だけでなく横も見る）、重なり、横方向のはみ出しをスクリーンショットと値で確かめる。切れは拡大の前後の両方で測り、拡大して初めて出たものだけを数える（100% で既に切れているなら別の指摘で、エンジンによって出たり出なかったりする） |
| ほかのブラウザのエンジン（利用者が求めたとき） | `browser.mjs` は Chromium だけを起動する。WebKit や Firefox で確かめるときは、1 本のスクリプトの中で `webkit.launch()` か `firefox.launch()` で起動して閉じる（ログインが要る対象には使えない）。ブラウザがなければ `npx playwright install webkit`（プロジェクトの依存は変わらないが、ダウンロードが要る）。取得できなければ、確かめなかったと利用者に伝える。Playwright の WebKit は Safari そのものではないので、結果には使ったエンジンとバージョンを書く。WebKit は macOS の Safari の既定と同じく、`Tab` でボタンやリンクに止まらない。フォーカスの確認は `locator.focus()` で行い、WebKit で `Tab` が届かないことを不具合にしない |

全部を毎回やる必要はない。仕様と項目に関係するものを選ぶ。

## 5. スクリーンショットを自分で見る

撮っただけで終わらせない。画像を開いて読み、次を確かめる。

- 項目の画面が実際に表示されているか（エラー画面、空白、ログイン画面でないか）
- レイアウトの崩れ、重なり、切れた文字がないか
- モバイル幅で操作要素が押せる大きさか

「スクリーンショットを撮った」は証拠ではなく、「スクリーンショットに○○が表示されている」が証拠。
