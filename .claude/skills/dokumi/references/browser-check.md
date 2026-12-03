# 段階 6：実ブラウザ検証

テストが通ることと、画面が動くことは別のこと。この段階では、変更した画面を実際に開いて操作し、要件どおりに動く証拠を残す。

## 目次

1. [何を確かめるかを先に決める](#1-何を確かめるかを先に決める)：要件の番号と確認項目の対応表
2. [サーバーを起動する](#2-サーバーを起動する)：起動、状態の確かめ方、停止、開発サーバーがないとき（ブラウザ拡張機能）
3. [操作して証拠を残す](#3-操作して証拠を残す)：スクリプトの形、読み方と待ち方、操作の落とし穴、配置を測るとき、デスクトップアプリのウィンドウのサイズ、アプリの操作では出せない状態
4. [確かめる項目](#4-確かめる項目)：コンソールエラー、キーボード操作、状態の表示、アクセシビリティ（axe）
5. [スクリーンショットを自分で見る](#5-スクリーンショットを自分で見る)
6. [重大度](#6-重大度)
7. [完遂できなかったとき](#7-完遂できなかったとき)

## 1. 何を確かめるかを先に決める

`$WORK/requirements.md` の各項目を、画面上の操作と期待結果に書き直し、`$WORK/checks.md` に表で残す（`$WORK` は SKILL.md の段階 0 で作る作業場所）。**要件の番号を 1 つも飛ばさない。** 全部の番号を表に並べてから、操作を埋める。

| 要件 | 確かめる場所 | 操作 | 期待する結果 |
|---|---|---|---|
| R1 検索欄が空なら検索ボタンを押せない | 画面 | `/search` を開く | ボタンが disabled |
| | 画面 | 文字を入力する | ボタンが有効になる |
| R2 取得に失敗したらエラーを表示する | 画面 | API に 500 を返させて検索する | 「検索に失敗しました」が出る |
| R3 検索語は前後の空白を除いて送る | 段階 3 の再現テスト | （画面に現れない） | |
| R4 履歴は 30 日で消える | 未確認 | （日付を進める手段がない） | |

- 画面に現れない要件は、どの段階の何で確かめるかを書く。どこでも確かめられないなら「未確認」と書く。空欄のまま残さない。
- 仕様書の節が要件のときは、節ごとに少なくとも 1 行を置く。メニュー、複数選択、取り消しのように操作の種類が違う節は、後回しにすると丸ごと抜ける。
- 「すべての操作で」「失敗したときは必ず」のように範囲で書かれた要件は、当てはまる操作を先に列挙し、1 つずつ行にする。代表の 1 つで済ませない。

この表を作るのは、確認項目が 1 つもない要件を見つけるため。思いついた項目だけを確かめると、全部通っても、それは「確かめた項目は通った」という意味でしかない（実例：62 項目が全部通って PASS を出した後、同じコードで仕様書の残りの節を確認対象に足したら、blocker が 5 件出た）。

変更したコンポーネントがどの画面で使われているかは、段階 5 の結果を使う。共有コンポーネントを変えたなら、使っている画面のうち代表的なものを 2〜3 か所確かめる。

## 2. サーバーを起動する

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

ベースの worktree は作業ツリーの外の一時ディレクトリにある（`references/proving.md` の「ベースと比べる」）。`$WORK`（`.git` の中）に置いた worktree では、Vite がファイルを扱えない。

`--port` と `--strictPort` は Vite の引数。他のサーバーではそのツールの指定方法に合わせる。ポートを固定すると、どのツリーがどのポートかを取り違えない。

- **ポートとホストはログから読む。** 指定したポートが使用中だと、多くのサーバーは次の空きポートに移る。`localhost` と `127.0.0.1` のどちらで待ち受けているかもログに従う。
- 応答するまで待つ（`curl -sf <url>` が成功するまで、最大 60 秒程度）。
- 環境変数や外部 API が必要で起動できないときは、プロジェクトのモック手段（MSW、モックサーバー、`.env.example`）を探す。なければ、起動できなかった理由を記録して段階を終える。
- Storybook があり、変更がコンポーネント単体に閉じているなら、Storybook で確かめてもよい。その場合は「アプリ全体では未確認」と書く。

### サーバーの状態を確かめる

サーバーが動いているかは、PID ファイルとポート（URL）だけで確かめる。

```sh
kill -0 "$(cat "$WORK/dev.pid")" 2>/dev/null && echo "プロセスあり" || echo "プロセスなし"
curl -sf -o /dev/null <url> && echo "応答あり" || echo "応答なし"
```

- `kill -0` はシグナルを送らず、プロセスがあるかだけを返す。プロセスがあっても応答するとは限らないので、確認スクリプトを流せるかは `curl -sf` の成否で決める。
- **コマンドラインや環境変数を表示する方法は使わない。** `ps` の `e` オプション（`ps eww`、`ps -E` など）、`pgrep -fl` / `pgrep -a`、`/proc/<pid>/environ` や `/proc/<pid>/cmdline` の読み出しがこれに当たる。コマンドラインや環境変数には、アクセストークンや API キーが入っていることがある。出力はエージェントのログや会話に残り、消せない（実例：生存確認に `ps eww` を使い、シェルの環境にあった GitHub のアクセストークンがサブエージェントのログに残った。利用者はトークンを作り直した）。
- プロセスを名前で探さない。PID が分からなくなったら、そのサーバーは止めずに別のポートで起動し直し、残ったことをレポートの「検証の副作用」に書く。

確認スクリプトを 1 本流す前に、`curl -sf` でサーバーが応答することを確かめる。応答しなければ、ログの末尾（`tail -n 50 "$WORK/dev-server.log"`）を読んで理由を確かめてから、上の手順で起動し直す。応答しないまま流すと、すべての項目がサーバーの不在で落ち、製品の不合格と区別できない。

確認スクリプトのタスクを途中で止めたときは、止めた後にサーバーが応答するかを確かめ直す。止める操作が、同じタスクやプロセスグループにいたサーバーまで止めることがある（実例：止まった確認スクリプトのタスクを止めたら開発サーバーも止まり、その後の確認が、サーバーが落ちていると気づくまで失敗し続けた）。サーバーは確認スクリプトとは別に、上の `setsid` の形で起動しておく。

### サーバーを止める

終わったら、PID ファイルの PID を使って、起動したグループだけを止め、止まったことを確かめる。

```sh
kill -- -"$(cat "$WORK/dev.pid")" 2>/dev/null; sleep 1
curl -sf <url> >/dev/null && echo "まだ動いている" || echo stopped
```

`pkill -f vite` のように名前で止めない。プロセスの一覧から探して止めることもしない。同じマシンで動いている無関係のサーバーまで止めてしまう。

ベースと見比べるときは、ベースの worktree（`references/proving.md`）でも同じ方法で別のポートに起動する。

### 開発サーバーがないとき（ブラウザ拡張機能）

ブラウザ拡張機能は、ビルドした出力（`manifest.json` のあるディレクトリ）を Chromium に読み込ませて開く。`chrome.bookmarks` などの拡張機能の API も実物が動くので、モックでは再現しない API の規則まで確かめられる。

```js
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
// プロジェクトの直下から解決する（スクリプトは作業場所に置くので、import.meta.url からは探さない）
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');

const dist = resolve(process.env.DIST ?? 'dist'); // ベースと比べるときは、ベースの worktree でビルドした出力を渡す
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'dokumi-profile-')), {
  channel: 'chromium', // Playwright 同梱の Chromium。この指定で、ヘッドレスでも拡張機能が動く
  headless: true,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const page = await ctx.newPage();
await page.goto('chrome://newtab/'); // 新しいタブを置き換える拡張機能の場合。chrome-extension://<id>/newtab.html に移る
```

- 拡張機能は、プロファイルを指定して起動した場合（`launchPersistentContext`）にだけ読み込める。プロファイルは実行のたびに新しい一時ディレクトリにする。使い回すと、前の実行で作ったブックマークや設定が残る。
- 製品版の Google Chrome と Edge は `--load-extension` を受け付けない。Playwright 同梱の Chromium を使う。
- ポップアップやオプションのページは `chrome-extension://<id>/<ページ>.html` を直接開く。id は `ctx.serviceWorkers()` か、開いたページの URL から読む。
- 拡張機能のページは CSP が厳しく、ページへのスクリプトの差し込み（`page.addScriptTag`）は拒否される。`page.evaluate` は使える。
- 確認に使うデータ（ブックマーク、履歴）は、`page.evaluate` から拡張機能の API を呼んで作る。

## 3. 操作して証拠を残す

Playwright のスクリプトを `$WORK/browser-check.mjs` に書き、プロジェクトの直下で実行する（`BASE_URL=<url> node "$WORK/browser-check.mjs"`）。手作業の確認ではなくスクリプトにするのは、修正後やベースに対して同じ確認を再実行できるようにするため。

スクリプトは作業ツリーの外にあるので、Playwright はスクリプトの場所ではなく、プロジェクトの直下（`process.cwd()`）から解決する。スクリプトの場所から探すと、git worktree の中では本体リポジトリの `node_modules` を拾うか、見つからない。

下は形を示す例。URL、ルーティングの方式（パスかハッシュか）、要素の名前はプロジェクトに合わせて書き換える。

```js
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
// require 経由で読む。プロジェクトに Playwright がなく、環境に入っているもの（NODE_PATH）を使う場合、
// ESM の import では見つからないため。プロジェクトの直下から解決する。
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');
// 作業場所（SKILL.md の段階 0）。渡されなければ git から引く
const WORK = process.env.WORK ?? execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-path', 'dokumi'], { encoding: 'utf8' }).trim();

const BASE = process.env.BASE_URL; // ログから読んだ URL を渡す
const TAG = process.env.TAG ?? 'head'; // ベースと比べるときは TAG=base
mkdirSync(`${WORK}/shots`, { recursive: true });
const browser = await chromium.launch();
const problems = [];
const results = [];

for (const viewport of [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  // 意図して起こした失敗（エラー表示の確認など）は expected に入れて、問題として数えない。
  let expected = false;
  const note = (kind, text) => expected || problems.push({ viewport: viewport.name, kind, text });
  page.on('console', (m) => m.type() === 'error' && note('console', m.text()));
  page.on('pageerror', (e) => note('pageerror', String(e)));
  page.on('requestfailed', (r) => note('requestfailed', `${r.method()} ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && note('http', `${r.status()} ${r.url()}`));
  // 1 つ目の引数は要件の番号。要件に対応しない確認（横スクロールなど）は null。
  const check = (req, name, pass, detail) => results.push({ viewport: viewport.name, req, check: name, pass, detail });

  await page.goto(`${BASE}/#/search`);
  // 遷移や操作の後は、期待する要素が現れるのを待ってから値を読む。
  // 待たずに読むと、描画前の状態を読んで偽の不合格になる。
  const button = page.getByRole('button', { name: '検索' });
  await button.waitFor();
  check('R1', '空のとき検索ボタンが無効', await button.isDisabled());

  await page.getByLabel('キーワード').fill('りんご');
  await button.click();
  await page.getByRole('listitem').first().waitFor();
  check('R1', '入力して検索すると結果が表示される', (await page.getByRole('listitem').allTextContents()).join(' | ').includes('りんご'),
    await page.getByRole('listitem').allTextContents());

  // エラー表示の確認: 失敗を意図して起こす
  expected = true;
  await page.route('**/api/items*', (route) => route.fulfill({ status: 500, body: '{}' }));
  await button.click();
  const shown = await page.getByText('検索に失敗しました').waitFor({ timeout: 3000 }).then(() => true, () => false);
  check('R2', '取得失敗時にエラーを表示する', shown);
  await page.unroute('**/api/items*');
  expected = false;

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(null, '横スクロールが出ない', !overflow);

  await page.screenshot({ path: `${WORK}/shots/search-${TAG}-${viewport.name}.png`, fullPage: true });
  await page.close();
}
await browser.close();
// 確認項目が 1 つもない要件。不合格ではないが、他の段階の証拠で埋まらなければ「未確認」としてレポートに載る。
const required = [...new Set(readFileSync(`${WORK}/requirements.md`, 'utf8').match(/\bR\d+\b/g) ?? [])];
const uncovered = required.filter((id) => !results.some((r) => r.req === id));
writeFileSync(`${WORK}/browser-check.${TAG}.json`, JSON.stringify({ results, problems, uncovered }, null, 2));
console.log(JSON.stringify({ results, problems, uncovered }, null, 2));
process.exit(results.every((r) => r.pass) && problems.length === 0 ? 0 : 1);
```

`uncovered` に残った番号は、`$WORK/checks.md` で「画面」以外の場所を割り当てた要件か、確かめ忘れた要件のどちらか。後者なら確認項目を足す。足せないものは「未確認」に回す。

### 読み方と待ち方

確認側の誤りで偽の不合格が出やすいのは、次の 2 つ。

- **内容が差し替わる画面は、要素ではなく内容を待つ。** 条件を変えると同じ場所の要素が再計算で入れ替わる画面（一覧、提案、検索結果）では、「要素が現れるまで待つ」はすぐ通ってしまい、古い内容を読む。操作の前に内容を控え、変わるまで待つ。

  ```js
  const before = await page.locator('article').first().textContent();
  await page.getByRole('button', { name: 'イタリア流' }).click();
  await page.waitForFunction((b) => document.querySelector('article')?.textContent !== b, before, { timeout: 5000 })
    .catch(() => {}); // 変わらないのが正しい場合もあるので、ここでは落とさず、後のアサーションで判定する
  ```

  再計算に遅延（デバウンス、`setTimeout`）がある画面では、その間に要素が一時的に消えることもある。位置や文字を読む直前に、要素があることをもう一度待つ。
- **閉じた `<details>` や非表示の要素の文字は `innerText` に出ない。** `innerText` は表示されている文字だけを返す。折りたたまれた中身を読むなら `textContent` を使うか、開いてから読む。ユーザーに見えていることを確かめたいときは `innerText`、内容が正しいことを確かめたいときは `textContent`、と使い分ける。

### 操作の落とし穴

確認側の誤りは、待ち方のほかに、操作の組み立てでも起きる（実例：最初に出た不合格 18 件のうち 12 件が、確認スクリプト側の誤りだった）。

- **状態を作ったら、検査の前に、その状態になっていることを確かめる。** 「複数選択した状態で〜」を確かめるなら、選択された要素の数を先に読む。作ったつもりの状態ができていないと、その後の確認は別の状態を見たまま全部通る。
- **修飾キーつきクリックの意味は、アプリごとに違う。** Cmd / Ctrl + クリックが複数選択とは限らない（「バックグラウンドで開く」の実装もある）。仕様かコードで確かめてから使う。
- **macOS では Ctrl + クリックが右クリックになる。** Ctrl を使う操作は macOS では確かめられない。確かめていないと書く。
- **`dragTo` は、ドラッグの途中でページをスクロールして、掴む対象がずれることがある。** viewport を縦に広げてスクロールをなくし、`page.mouse.move` / `down` / `up` で組み立てる。移動は `{ steps: 10 }` のように 2 回以上に分ける（1 回の移動では `dragover` が出ないブラウザがある）。
- **スクロールの直後に開いたメニューは、すぐ閉じることがある。** スクロールでメニューを閉じる実装だと、要素を画面に入れるためのスクロールが、直後の右クリックで開いたメニューを閉じる。スクロールが止まるのを待ってから開く。
- **前の確認の失敗は、次の確認に持ち越される。** 開いたままのダイアログ、選択されたままの項目、消えなかったデータが残る。確認ごとにデータを作り直すか、ページを読み直す。

### 配置を測るとき

位置、高さ、折り返し、はみ出しは、表示される中身で結果が変わる。1 つの条件で「収まる」と確かめても、文字が数文字長い別の条件では収まらないことがある（実例：状態行に足したリンクが、隣のラベルが「厚手でよさそう」なら同じ行に収まり、「ふつうの厚さでよさそう」なら次の行に折り返して、下の内容を 24px 押し下げた。同じ変更を別々に検証して、結論が分かれた）。

- その領域に出る文字列や要素のうち、長さや数が変わるものを挙げる（状態で変わるラベル、API から来る値、選択肢の名前、件数）。
- **短い場合と長い場合の両方**で測る。日付、入力、設定、`page.route()` の応答を変えて作る。追加した要素自身の表示が変わる場合（選択後にラベルが長くなる、など）も含める。
- **API をモックするときは、モックが選んだ値が結果を決めていないか疑う。** 少なくとも 1 回は、モックなしの実際の応答でも測る（外に出られる環境なら）。
- ベースと比べる要件（「今より下がらない」）は、同じ条件でベースも測り、条件ごとに並べる。
- **比べるのは、head とベースで同じ内容が表示された組だけ。** 実際の API は、回数制限や一時的な失敗で、2 回の呼び出しに別の応答を返すことがある（片方は予報、片方はエラー表示）。測った値と一緒に、その領域に表示された文字列を記録し、一致した組だけを比較に使う。一致しなかった組は「比較できず」として残し、不合格にも合格にも数えない。実際の応答が安定しないときは、モックした条件を主にして、実際の応答は取れた分だけ添える。
- 「今日」で変わる表示（季節、曜日）は、`page.clock.setFixedTime()` で日付を固定して作る。折り返しはフォントでも変わるので、測った環境のフォントをレポートに書く。
- レポートには、測った条件と値をすべて書く。「375px で確認」だけでは、どの内容で測ったのかが分からない。

1 つでも要件に反する条件があれば、その条件を添えて指摘にする。全条件で反するなら実害は「確認済み」、一部だけならどの条件で起きるかを書く。

プロジェクトに Playwright がなければ、環境に入っているものを使う（`node -e "require('playwright')"` が通るかで確かめる）。どちらにもなければ、プロジェクトに依存を追加せず、段階を「Playwright なしのため未実施」として終える。

要素は、ユーザーが認識する手がかり（ロール、ラベル、表示テキスト）で指定する。クラス名や DOM の構造で指定すると、見つかっても「ユーザーに見えている」ことの確認にならない。

不合格が出たら、まず確認側を疑う（待機の不足、URL やセレクタの誤り）。確認方法が正しいと確かめてから、アプリの問題として記録する。

### デスクトップアプリのウィンドウのサイズで測る

デスクトップアプリ（Tauri、Electron）の画面は、利用者のウィンドウのサイズで開く。モバイル幅とデスクトップ幅の 2 条件は Web アプリ向けの既定で、どちらも縦に 800px 前後ある。それより低いウィンドウでは、2 条件で収まっても、実機では開いた直後からスクロールが出る（実例：設定ウィンドウの中身は約 546px で、ウィンドウは `.inner_size(520.0, 520.0)` だった。375×812 と 1280×800 では収まり、利用者が実機で開いて見つけた）。

`project.json` の `desktop` が null でなければ、次を足す。2 条件の確認はそのまま残す。

1. `desktop.windows` から、変更した画面を表示するウィンドウを選ぶ。ラベル（`settings` など）と、そのウィンドウが開く URL（`WebviewUrl::App("index.html#/settings")`、`loadURL` / `loadFile`）で対応を取る。`source` が「未特定」のウィンドウは、コードを読んで値を決める。決められなければ、そのウィンドウのサイズでの確認を「未確認」に書く。
2. ウィンドウの `width` と `height` を viewport にして、その画面を開く。Tauri の `inner_size` と、Electron の既定（`useContentSize: false`）の `width` / `height` の違いに注意する。Electron の既定はタイトルバーと枠を含む外側のサイズなので、中身はそれより小さい。外側のサイズで測って収まっても、収まるとは言えない。タイトルバーと枠の分（OS で違う）を引いた値でも測るか、測った値が外側のサイズであることを書く。`useContentSize: true` なら、値は中身のサイズなのでそのまま使う。
3. 開いた直後に、ページ全体のはみ出しを測る。

   ```js
   for (const win of desktopWindows) { // project.json の desktop.windows から、変更した画面のものを選んだ一覧
     const page = await browser.newPage({ viewport: { width: win.width, height: win.height } });
     await page.goto(`${BASE}/#/settings`);
     await page.getByRole('heading', { name: '設定' }).waitFor();
     const m = await page.evaluate(() => {
       const s = document.scrollingElement;
       return { scrollHeight: s.scrollHeight, clientHeight: s.clientHeight, scrollWidth: s.scrollWidth, clientWidth: s.clientWidth };
     });
     check(null, `${win.label}（${win.width}×${win.height}、${win.source}）で開いた直後にスクロールが出ない`,
       m.scrollHeight <= m.clientHeight && m.scrollWidth <= m.clientWidth, m);
     await page.screenshot({ path: `${WORK}/shots/settings-${TAG}-window-${win.label}.png` }); // fullPage にしない。ウィンドウに見える範囲を撮る
     await page.close();
   }
   ```

   ページ全体ではなく、中の要素（`main` など）がスクロールする作りなら、その要素でも同じ値を測る。
4. 中身の量が変わる条件（知らせが 1 行増える、一覧が長い、エラーが出る）でも同じように測る。「配置を測るとき」と同じく、短い場合と長い場合の両方で測る。
5. 最小サイズ（`minWidth` / `minHeight`）が決まっていれば、その大きさでも測る。利用者はそこまで縮められる。

はみ出していれば、測った値（`scrollHeight` と `clientHeight`、`scrollWidth` と `clientWidth`）と、設定の値とその場所（`source`）を証拠にする。「ウィンドウのサイズで開くとスクロールが出る」と、値つきで書く。重大度は 6 の表に従う。

### アプリの操作では出せない状態を確かめる

props やデータ次第の状態（0 件、大量、長い文字列）が、アプリの画面からは作れないことがある。次の順で試す。

1. **API の応答を差し替える。** `page.route()` で空配列、大量のデータ、エラー、遅延を返す。データが API から来るなら、これが実際の経路に最も近い。
2. **検証用のページでコンポーネントを描画する。** 開発サーバーはプロジェクト直下のファイルを配信するので、作業ツリーの中の一時置き場 `.dokumi/review/` に HTML と小さなエントリを置けば、アプリのビルド設定のままコンポーネントを任意の props で描画できる。`$WORK`（作業ツリーの外）に置いたファイルは配信されない。確かめ終わったら、HTML を `$WORK/review/` に移して `.dokumi/` を消す（`references/proving.md` の「使い終わったら片付ける」）。

   ```html
   <!-- .dokumi/review/empty.html → <url>/.dokumi/review/empty.html で開く -->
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
3. ソースを一時的に書き換えて状態を作ることはしない（検証対象を変えてしまう）。

## 4. 確かめる項目

要件ごとの確認に加えて、変更した画面で次を見る。

| 項目 | 確かめ方 |
|---|---|
| コンソールエラー、未処理例外 | 上のスクリプトの `problems`。変更前から出ているものは、ベースの worktree で同じスクリプトを `TAG=base` で走らせて区別する |
| 失敗したリクエスト、4xx / 5xx | 同上 |
| 横方向のはみ出し | `scrollWidth > clientWidth` |
| デスクトップアプリのウィンドウのサイズ（`project.json` の `desktop` があるとき） | 変更した画面のウィンドウのサイズと最小サイズを viewport にして開き、`document.scrollingElement` の `scrollHeight > clientHeight` と `scrollWidth > clientWidth` を測る（3 の「デスクトップアプリのウィンドウのサイズで測る」） |
| キーボード操作 | `Tab` で変更した操作要素に到達でき、`Enter` / `Space` で動き、フォーカスが見える（フォーカス時のスクリーンショット） |
| 状態の表示 | ローディング、空、エラーを実際に出す。`page.route()` で応答を遅らせる、空配列を返す、500 を返す |
| アクセシビリティ違反 | axe を実行する（`references/axe.md`）。プロジェクトにも環境になければ、プロジェクトの外に取得して使う。取得もできないとき（ネットワークに出られない）だけ「axe なしのため自動検査は未実施」と書き、キーボード操作と名前の確認を手で行う |
| 長い文字列、大量データ | 入力や `page.route()` の応答で与え、崩れないかをスクリーンショットで確認 |
| 文字の拡大（文字を変えた・足したとき） | モバイル幅で、変更した要素の `font-size` を測ってから `page.addStyleTag({ content: 'html { font-size: 200% !important }' })` で拡大し、もう一度測ってスクリーンショットを撮る。値が増えなければ `px` で固定されている。切れ（`overflow` が `visible` でない要素で `scrollHeight > clientHeight` か `scrollWidth > clientWidth`。縦だけでなく横も見る）、重なり、横方向のはみ出しをスクリーンショットと値で確かめる。切れは拡大の前後の両方で測り、拡大して初めて出たものだけを数える（100% で既に切れているなら別の指摘で、エンジンによって出たり出なかったりする）。変更していない部分の崩れは、ベースでも同じ手順で測って区別する |
| ほかのブラウザのエンジン（`frontend-checklist.md` の「ブラウザ対応」で必要になったとき） | 上のスクリプトの `chromium` を `webkit` か `firefox` に替えて、同じ確認項目を走らせる。ブラウザがなければ `npx playwright install webkit`（プロジェクトの依存は変わらないが、ダウンロードが要る）。取得できなければ「未確認」と書く。Playwright の WebKit は Safari そのものではないので、レポートには使ったエンジンとバージョンを書く。WebKit は macOS の Safari の既定と同じく、`Tab` でボタンやリンクに止まらない。フォーカスの確認は `locator.focus()` で行い、WebKit で `Tab` が届かないことを不具合にしない |

全項目を毎回やる必要はない。変更が触れた範囲に関係するものを選び、選ばなかった項目は「対象外」と書く。

## 5. スクリーンショットを自分で見る

撮っただけで終わらせない。画像を開いて読み、次を確かめる。

- 要件の画面が実際に表示されているか（エラー画面、空白、ログイン画面でないか）
- レイアウトの崩れ、重なり、切れた文字がないか
- モバイル幅で操作要素が押せる大きさか

「スクリーンショットを撮った」は証拠ではなく、「スクリーンショットに○○が表示されている」が証拠。

## 6. 重大度

| 結果 | 重大度 |
|---|---|
| 要件の操作が期待どおりに動かない | blocker |
| 変更によって新たに出たコンソールエラー、未処理例外、失敗リクエスト | blocker |
| 変更した画面のはみ出し、操作不能 | blocker |
| キーボードで操作できない、axe の critical / serious 違反（変更した要素。リポジトリ全体が対象のときの読み方は `references/whole-repo.md`） | blocker |
| 文字を 200% にすると、変更した部分の内容が切れて読めない、または操作できなくなる | blocker |
| デスクトップアプリのウィンドウのサイズで開くと、変更した画面にスクロールが出る。要件や設計書が「スクロールなしで収まる」としている | blocker |
| 対応ブラウザのエンジンで、要件の操作が動かない | blocker |
| 文字を 200% にしても変更した文字が大きくならない（`px` で固定）、拡大時の軽微な崩れ、ほかのエンジンでの見た目の違い | warning |
| axe の moderate / minor 違反、見た目の軽微な崩れ | warning |
| デスクトップアプリのウィンドウのサイズで開くと、変更した画面にスクロールが出る。要件や設計書が何も決めていない | warning（判断が要るもの。ウィンドウを大きくするか、中身を詰めるか、スクロールを許すかを人が決める） |
| 現実には起きにくい極端な入力（数百文字の切れ目のない文字列など）でだけ起きる崩れ | warning |
| 変更前から存在した問題 | note（今回の変更の責任ではないが、気づいたので載せる） |

## 7. 完遂できなかったとき

認証が必要、外部 API に依存、データの準備ができない、などで画面に到達できないことがある。

- 到達できた範囲と、止まった場所、理由を書く。
- 要件のうち画面で確かめられなかった項目を列挙する。
- 確かめられなかった項目が要件の中心なら、判定は ESCALATE（人が手元で確かめる必要がある）。周辺なら、PASS でも「未確認」として PR 本文に載せる。
