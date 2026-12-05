# 段階 6：実ブラウザ検証

テストが通ることと、画面が動くことは別のこと。この段階では、変更した画面を実際に開いて操作し、要件どおりに動く証拠を残す。

## 目次

1. [何を確かめるかを先に決める](#1-何を確かめるかを先に決める)：要件の番号と確認項目の対応表
2. [サーバーを起動する](#2-サーバーを起動する)：起動、状態の確かめ方、停止、開発サーバーがないとき（ブラウザ拡張機能）
3. [操作して証拠を残す](#3-操作して証拠を残す)：スクリプトの形、止まらない確認スクリプトにする（時間制限、進み具合、後片付け）、読み方と待ち方、操作の落とし穴、配置を測るとき、要素の指定、再検証で不合格が出たとき（確認側の前提の変化・古い仕様書・回帰）、デスクトップアプリのウィンドウのサイズ、日本語入力の変換中の Enter、アプリの操作では出せない状態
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

Playwright のスクリプトを `$WORK/browser-check.mjs` に書き、プロジェクトの直下で実行する。手作業の確認ではなくスクリプトにするのは、修正後やベースに対して同じ確認を再実行できるようにするため。実行のしかた（外側の `timeout`、1 本ずつ流すこと）は、下の「止まらない確認スクリプトにする」に従う。

```sh
timeout -k 10 300 env BASE_URL=<url> node "$WORK/browser-check.mjs" > "$WORK/browser-check.head.out"
```

スクリプトは作業ツリーの外にあるので、Playwright はスクリプトの場所ではなく、プロジェクトの直下（`process.cwd()`）から解決する。スクリプトの場所から探すと、git worktree の中では本体リポジトリの `node_modules` を拾うか、見つからない。

下は形を示す例。URL、ルーティングの方式（パスかハッシュか）、要素の名前はプロジェクトに合わせて書き換える。要素は役割と名前（`getByRole(role, { name })`）で探す（下の「要素の指定」）。確認は節（`section`）に分ける。節は、ページを開いてから確かめ終わるまでの 1 まとまりで、ページは節ごとに新しく開く。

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
const SECTION_MS = Number(process.env.SECTION_MS ?? 60_000); // 節ごとの上限
const STEP_MS = 5_000; // ブラウザへの 1 回の命令（待つ、押す、閉じる）ごとの上限
mkdirSync(`${WORK}/shots`, { recursive: true });
const log = (line) => process.stderr.write(`${line}\n`); // 進み具合は標準エラー出力に書く
// 上限までに終わらなければ 'timeout' を返す。page.evaluate などには上限がないので、これで包む
const within = (ms, promise) => Promise.race([promise, new Promise((r) => setTimeout(r, ms, 'timeout'))]);

const sections = [];
// 1 つ目の引数は要件の番号。要件に対応しない確認（横スクロールなど）は null。
const section = (req, name, run) => sections.push({ req, name, run });

section('R1', '検索ボタンの有効・無効と検索結果', async ({ page, check, viewport }) => {
  await page.goto(`${BASE}/#/search`);
  // 遷移や操作の後は、期待する要素が現れるのを待ってから値を読む。
  // 待たずに読むと、描画前の状態を読んで偽の不合格になる。
  const button = page.getByRole('button', { name: '検索' });
  await button.waitFor();
  check('R1', '空のとき検索ボタンが無効', await button.isDisabled());
  await page.getByRole('textbox', { name: 'キーワード' }).fill('りんご');
  await button.click();
  const results = page.getByRole('list', { name: '検索結果' }).getByRole('listitem');
  await results.first().waitFor();
  check('R1', '入力して検索すると結果が表示される', (await results.allTextContents()).join(' | ').includes('りんご'),
    await results.allTextContents());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(null, '横スクロールが出ない', !overflow);
  await page.screenshot({ path: `${WORK}/shots/search-${TAG}-${viewport.name}.png`, fullPage: true });
});

section('R2', '取得失敗時のエラー表示', async ({ page, check, expectErrors }) => {
  await page.goto(`${BASE}/#/search`);
  await page.getByRole('textbox', { name: 'キーワード' }).fill('りんご');
  // 失敗を意図して起こす。意図して起こした失敗は、問題として数えない。
  expectErrors(true);
  await page.route('**/api/items*', (route) => route.fulfill({ status: 500, body: '{}' }));
  await page.getByRole('button', { name: '検索' }).click();
  const shown = await page.getByRole('alert').filter({ hasText: '検索に失敗しました' }).waitFor({ timeout: 3000 }).then(() => true, () => false);
  check('R2', '取得失敗時にエラーを表示する', shown);
});

// ブラウザは launchServer で起動し、PID を残す。時間切れの後に、ブラウザが残っていないかをこの PID で確かめる。
const server = await chromium.launchServer();
writeFileSync(`${WORK}/browser.pid`, String(server.process().pid));
const browser = await chromium.connect(server.wsEndpoint());
const problems = [];
const results = [];
const viewports = [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }];
const total = viewports.length * sections.length;
let n = 0;

for (const viewport of viewports) {
  for (const s of sections) {
    n += 1;
    const label = `[${n}/${total}] ${viewport.name} ${s.name}`;
    log(`${label} …`);
    const started = Date.now();
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    page.setDefaultTimeout(STEP_MS); // 待つ・押すなどの命令は、既定でこの上限で失敗する
    let expected = false;
    const note = (kind, text) => expected || problems.push({ viewport: viewport.name, section: s.name, kind, text });
    page.on('console', (m) => m.type() === 'error' && note('console', m.text()));
    page.on('pageerror', (e) => note('pageerror', String(e)));
    page.on('requestfailed', (r) => note('requestfailed', `${r.method()} ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && note('http', `${r.status()} ${r.url()}`));
    const before = results.length;
    const check = (req, name, pass, detail) => results.push({ viewport: viewport.name, section: s.name, req, check: name, pass, detail });
    const outcome = await within(SECTION_MS, s.run({ page, check, viewport, expectErrors: (v) => { expected = v; } })
      .then(() => 'ok', (e) => (e?.name === 'TimeoutError' ? 'timeout' : `error: ${String(e).split('\n')[0]}`)));
    // 時間切れや途中の失敗は、その節の要件の不合格として数え、次の節に進む
    if (outcome !== 'ok') {
      check(s.req, `${s.name}（${outcome === 'timeout' ? '時間切れ' : '途中で失敗'}）`, false,
        outcome === 'timeout' ? `節の上限 ${SECTION_MS / 1000} 秒か、命令の上限 ${STEP_MS / 1000} 秒までに終わらなかった` : outcome);
    }
    // 応答しなくなったページは、閉じる命令も返らないことがある。上限を付けて閉じる
    const closed = await within(STEP_MS, page.close({ runBeforeUnload: false }).catch(() => {}));
    const failed = results.slice(before).filter((r) => !r.pass).length;
    log(`${label} … ${outcome === 'timeout' ? '時間切れ' : failed ? `NG ${failed} 件` : 'ok'} ${((Date.now() - started) / 1000).toFixed(1)}s${closed === 'timeout' ? '（ページを閉じられなかった）' : ''}`);
  }
}
await within(STEP_MS, browser.close());
await within(STEP_MS, server.close());
// 確認項目が 1 つもない要件。不合格ではないが、他の段階の証拠で埋まらなければ「未確認」としてレポートに載る。
const required = [...new Set(readFileSync(`${WORK}/requirements.md`, 'utf8').match(/\bR\d+\b/g) ?? [])];
const uncovered = required.filter((id) => !results.some((r) => r.req === id));
writeFileSync(`${WORK}/browser-check.${TAG}.json`, JSON.stringify({ results, problems, uncovered }, null, 2));
console.log(JSON.stringify({ results, problems, uncovered }, null, 2));
process.exit(results.every((r) => r.pass) && problems.length === 0 ? 0 : 1);
```

`uncovered` に残った番号は、`$WORK/checks.md` で「画面」以外の場所を割り当てた要件か、確かめ忘れた要件のどちらか。後者なら確認項目を足す。足せないものは「未確認」に回す。

### 止まらない確認スクリプトにする

確認が途中で止まると、利用者もエージェントも、終わったのか止まったのか遅いだけなのかを見分けられない（実例：既存の確認スクリプト 3 本と今回の確認を 1 つのコマンドにまとめて流し、結果が返らないまま約 1 時間半が過ぎた。利用者が「まだやってる？」と 2 回尋ねた。下の形に直すと、どれも 2 分以内に終わった）。操作がページのスクリプトを止める不具合（終わらないループなど）もある。Playwright の `page.evaluate` には上限がないので、そのまま待つと戻ってこない。

確認スクリプトは、上の例の形で次を守る。

- **節ごとに上限時間を付ける。** 目安は節ごとに 60 秒（`SECTION_MS`）、ブラウザへの 1 回の命令（待つ、押す、閉じる）ごとに 5 秒（`page.setDefaultTimeout`）。上限を過ぎた節は「時間切れ」として、その節の要件の不合格に数え、次の節に進む。ほかの節の結果は捨てない。重い操作を繰り返す節（ページ送りを 8 回押す、など）は、繰り返しごとの時間も `detail` に残す。
- **節の始まりと結果を 1 行ずつ標準エラー出力に書く。** `[3/12] desktop 複数選択して一括移動 …` で始め、`[3/12] desktop 複数選択して一括移動 … ok 2.1s` で終える。結果は `ok`、`NG <件数> 件`、`時間切れ` のどれか。止まったときに、どの節で止まったかが出力から分かる。
- **外側からも `timeout` を掛ける。** スクリプトの中の上限が効かない止まり方（Node 自身が止まる、など）に備える。秒数の目安は、節の数 × viewport の数 × 節ごとの上限に、起動と後片付けの分（60 秒程度）を足したもの。`timeout -k 10 <秒>` とし、`TERM` で止まらなければ 10 秒後に `KILL` で止める。
- **確認スクリプトは 1 本ずつ実行する。** 1 本終わるごとに、合格・不合格・時間切れの数を利用者に返してから次に進む。複数のスクリプトを 1 つのコマンドにまとめて流さない。前の回のスクリプト（再検証で使い回すもの）も同じ。
- **長くかかる確認は、始める前に見込みを伝える。** 何を（スクリプトの名前と節の数）、どれくらいの時間（外側の `timeout` の秒数）流すかを、流す前に利用者に書く（SKILL.md の段階 6）。

時間切れで終わったら（外側の `timeout` で止まった、節が時間切れになった）、次のスクリプトに進む前に後片付けをする。

```sh
# ブラウザが残っていないか。PID はスクリプトが launchServer の直後に書いたもの
kill -0 "$(cat "$WORK/browser.pid")" 2>/dev/null && echo "ブラウザが残っている" || echo "ブラウザなし"
# 残っていれば、そのブラウザのプロセスグループだけを止め、止まったことを確かめる
kill -- -"$(cat "$WORK/browser.pid")" 2>/dev/null; sleep 1
kill -0 "$(cat "$WORK/browser.pid")" 2>/dev/null && echo "まだ残っている" || echo "止めた"
# サーバーがまだ応答するか（止める操作がサーバーまで止めていないか）
curl -sf -o /dev/null <url> && echo "応答あり" || echo "応答なし"
```

- Playwright が起動したブラウザは、スクリプトとは別のプロセスグループで動く。スクリプトが `KILL` で止まると、ブラウザは残る。そのため PID を `$WORK/browser.pid` に残しておき、それで確かめて止める。プロセスの一覧から名前で探さない（「サーバーの状態を確かめる」と同じ理由）。
- サーバーが応答しなければ、ログの末尾を読んでから、「サーバーを起動する」の手順で起動し直す。
- ブラウザ拡張機能（`launchPersistentContext`）では、`launchServer` を使えず PID を残せない。外側の `timeout` は `TERM` で止め（Playwright がブラウザを閉じる）、残っていないことを確かめられなかったら、レポートの「検証の副作用」に書く。

時間切れになった節は、まず確認側を疑う（待つ要素の誤り、URL の誤り）。その節だけを上限を延ばして流し直し、操作の直後に `within(STEP_MS, page.evaluate(() => true))` が返るかを見る。返らなければ、ページのスクリプトが止まっている。それを証拠に、その操作の要件を不合格とする（6 の表）。返るなら、待ち方か要素の指定が誤っている。確認スクリプトを直して流し直す。

時間切れになった節では、止まった後に予定していた確認は行われない。それだけで確かめるはずだった要件は `uncovered` に残る。別の節に移して確かめられなければ「未確認」に回す。

### 読み方と待ち方

確認側の誤りで偽の不合格が出やすいのは、次の 2 つ。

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

### 要素の指定

要素は、役割と名前（`page.getByRole(role, { name })`）で探すのを基本にする。役割と名前は、利用者（支援技術を使う人も含む）が要素を見分ける手がかりそのもの。見つかれば「その名前でその役割の要素が見えている」ことの確認にもなる。修正でタグやクラス名が変わっても、要件が同じなら変わりにくい。

- 範囲を絞るときも、役割と名前でたどる（`page.getByRole('list', { name: 'メモ' }).getByRole('listitem')`）。
- 役割を持たない要素（ただの段落など）は、見える文字列（`getByText`）で探す。
- クラス名、タグ、DOM の位置（`nth-child`、別の要素の `first()`）で探すのは、役割と名前でも見える文字列でも特定できないときだけにする。そのときは、理由をスクリプトの注釈に書く。再検証で真っ先に壊れるのは、この探し方をした項目。
- 役割と名前で特定できないこと自体が、アクセシビリティの問題であることが多い（名前のないボタン、見出しの形をした `div`）。段階 7 と axe の結果と突き合わせる。

不合格が出たら、まず確認側を疑う（待機の不足、URL やセレクタの誤り）。確認方法が正しいと確かめてから、アプリの問題として記録する。

### 再検証で不合格が出たとき

修正の後の再検証では、前の回の確認スクリプトを流し直す。このとき、修正が意図して変えたもののせいで出た不合格は、本当の回帰と同じ形で出てくる（実例：見出しを h4 から h3 に変える、aria-label を見える文字列で始まる形に変える、リンクを別の行に移す、という指摘どおりの修正のたびに、クラス名やラベルの文字列で要素を探していた項目が不合格になった。スクリプトを直して流し直すまで、本当に壊れたのか分からなかった。また、古い仕様書から作った項目が、最後まで不合格のまま残った）。

不合格の項目ごとに、修正の差分（`$WORK/fix-<N>.patch`。`references/proving.md` の「回をまたいで差分を取る」）と、その項目の元になった要件の文を見て、次の 3 つに分ける。上から順に当てはめる。

| 分類 | 当てはまるとき | すること | レポートでの扱い |
|---|---|---|---|
| 確認側の前提が変わった | 修正の差分が、その項目が要素を探す手がかり（タグ、見出しのレベル、クラス名、ラベルや aria-label の文字列、DOM の位置）を、指摘や利用者の判断に従って意図して変えている | 確認スクリプトを直して流し直す。直した項目を記録する（下の「確認スクリプトを直したとき」） | 指摘にしない。流し直した結果で要件を判定する。「段階ごとの結果」の 6 の補足に件数を書き、「確認側を直した項目」に並べる（`references/report-format.md` の「再検証のとき」） |
| 仕様書と実装が食い違い、仕様書が古い | 項目の元になった仕様書の文が、後の判断（ESCALATE への回答、利用者の指示）や他の要件と食い違っていて、実装は後の判断に従っている | 確認スクリプトはそのまま残す（直すと、食い違いが見えなくなる）。食い違う文と、実装が従っている判断を並べる | blocker にしない。「仕様書の更新」を判断が要る warning にする（`references/report-format.md` の「再検証のとき」） |
| 回帰 | 上のどちらでもない | 確認側の誤り（待ち方、URL）でないことを確かめる | blocker（6 の表） |

- **差分のどの行が、項目のどの手がかりを変えたかを書けるときだけ、「確認側の前提が変わった」にする。** 「修正で変わったはずだ」という見立てだけで分けない。書けなければ回帰として扱う。
- **直したスクリプトで流し直して落ちたら、それは回帰。** 前提の変化として片付けてよいのは、直す前の不合格だけ。
- **仕様書が古いかどうかを決めるのは人。** dokumi は仕様書を書き換えず、確認項目を消さない。人が仕様書を直したら、その文は次から要件になる（SKILL.md の段階 8）。
- 前の回に合格していた項目が、修正の差分と関係のない場所で落ちたら、前提の変化でも古い仕様書でもない。回帰として扱う。

#### 確認スクリプトを直したとき

直す前のスクリプトを `$WORK/browser-check.round<N>.mjs` に写してから直す（N は前の回の番号）。直した項目ごとに、直した前と後で同じ要件を確かめていることを示す。

- **要件の番号は変えない。** `check('R1', ...)` の `R1` を付け替えない。番号を変えると、前の回の結果と並べられず、確かめていた要件が抜けても気づけない。確認の名前も変えない。
- **期待する結果は変えない。** 変えるのは要素の探し方だけ。期待する値まで変えるなら、それは確認の直しではなく要件の読み替え。仕様書が古いか、回帰かのどちらかとして扱う。
- **探し方は役割と名前に直す**（上の「要素の指定」）。タグやクラス名で探していたから落ちた項目を、別のタグやクラス名で探し直さない。次の修正でまた落ちる。
- 直した項目を `$WORK/check-changes.md` に表で残す。レポートの「確認側を直した項目」と `report.json` の `checkChanges` は、この表から書く。

| 要件 | 確認の名前 | 前の探し方 | 後の探し方 | 前提を変えた修正の差分 | 直した後の結果 |
|---|---|---|---|---|---|
| R1 | お知らせの見出しが出る | `page.locator('h3.notice-title')` | `page.getByRole('heading', { name: 'お知らせ' })` | `src/components/Notice.tsx:4` の `h3` → `h2`（B1 の修正） | 合格 |

### デスクトップアプリのウィンドウのサイズで測る

デスクトップアプリ（Tauri、Electron）の画面は、利用者のウィンドウのサイズで開く。モバイル幅とデスクトップ幅の 2 条件は Web アプリ向けの既定で、どちらも縦に 800px 前後ある。それより低いウィンドウでは、2 条件で収まっても、実機では開いた直後からスクロールが出る（実例：設定ウィンドウの中身は約 546px で、ウィンドウは `.inner_size(520.0, 520.0)` だった。375×812 と 1280×800 では収まり、利用者が実機で開いて見つけた）。

`project.json` の `desktop` が null でなければ、次を足す。2 条件の確認はそのまま残す。

1. `desktop.windows` から、変更した画面を表示するウィンドウを選ぶ。ラベル（`settings` など）と、そのウィンドウが開く URL（`WebviewUrl::App("index.html#/settings")`、`loadURL` / `loadFile`）で対応を取る。`source` が「未特定」のウィンドウは、コードを読んで値を決める。決められなければ、そのウィンドウのサイズでの確認を「未確認」に書く。
2. ウィンドウの `width` と `height` を viewport にして、その画面を開く。Tauri の `inner_size` と、Electron の既定（`useContentSize: false`）の `width` / `height` の違いに注意する。Electron の既定はタイトルバーと枠を含む外側のサイズなので、中身はそれより小さい。外側のサイズで測って収まっても、収まるとは言えない。タイトルバーと枠の分（OS で違う）を引いた値でも測るか、測った値が外側のサイズであることを書く。`useContentSize: true` なら、値は中身のサイズなのでそのまま使う。
3. 開いた直後に、ページ全体のはみ出しを測る。下は測り方だけを示す断片。実際のスクリプトでは、ウィンドウごとに 1 つの節にして、上限時間と進み具合の出力の内側で流す（「止まらない確認スクリプトにする」）。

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

### 日本語入力の変換中の Enter を再現する

入力欄で Enter を「決定」に使う処理を足した・変えたときに使う（`references/frontend-checklist.md` の「日本語入力（IME）」）。Playwright の `keyboard.press` や `fill` では、変換中の状態を作れない。Chromium の CDP で、変換中の文字を置き、変換を確定する Enter を送る。変換を確定する Enter は、Chrome では `isComposing: true`、`keyCode: 229` の `keydown` として届く。下は形を示す断片。実際のスクリプトでは 1 つの節にして、上限時間と進み具合の出力の内側で流す（「止まらない確認スクリプトにする」）。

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
check(null, '変換中の Enter として届いた', keys.some((k) => k.key === 'Enter' && k.isComposing && k.keyCode === 229), keys);
check('R1', '変換を確定しただけでは一覧に足されない', (await items.count()) === 0, await items.allTextContents());
await page.keyboard.press('Enter'); // 確定した後のふつうの Enter
check('R1', '確定した後の Enter で一覧に足される', (await items.count()) === 1, await items.allTextContents());
```

- **届いた `keydown` を先に確かめる。** `isComposing: true` と `keyCode: 229` で届いていなければ、変換中の状態を作れていない。その後の結果は、変換中の Enter についての証拠にならない（「操作の落とし穴」の 1 つ目と同じ）。
- **確定の後のふつうの Enter も確かめる。** 変換中の Enter を除く修正で、Enter での決定そのものが壊れていないことを示す。
- **`nativeVirtualKeyCode: 229` を付けない。** macOS では Chrome のショートカットとして解釈され、タブが `chrome://settings/help` に移ったことがある。製品の不具合に見えるが、確認方法の誤りである。`windowsVirtualKeyCode` だけを付ける。ページの URL が変わっていないことも確かめる。
- CDP は Chromium だけで使える。WebKit と Firefox での確認は「未確認」と書く。

直す前に確定の Enter で決定され、直した後に決定されないことを、同じスクリプトで示すと証拠が強くなる。直した後はコピーの上で確かめる（`references/proving.md` の「壊して確かめる・直して確かめる」）。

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
| 日本語入力（Enter で決定する入力欄を足した・変えたとき） | CDP で変換中の状態を作り、変換を確定する Enter で決定されないこと、確定した後の Enter で決定されることを確かめる（3 の「日本語入力の変換中の Enter を再現する」） |
| 計算後のスタイル（CSS だけの変更、トークンの変更、「見た目は変わらない」とするリファクタ） | ベースの worktree と作業ツリーで同じ画面・同じ状態を作り、ライトとダークのそれぞれで `getComputedStyle` の値を書き出して、`scripts/diff-styles.mjs` で比べる（`references/proving.md` の「計算後のスタイルを比べる」）。スクリーンショットの見比べだけで「変わらない」としない |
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
| 要件の操作をすると、ページが応答しなくなる（節が時間切れになり、確認側の誤りでないと確かめた） | blocker |
| 再検証で前の回の確認項目が落ち、修正の差分が、その項目が要素を探す手がかりを意図して変えていた（確認側の前提が変わった） | 指摘にしない（確認スクリプトを直して流し直し、その結果で判定する。直した項目はレポートに載せる） |
| 再検証で前の回の確認項目が落ち、元になった仕様書の文が後の判断や他の要件と食い違っている（仕様書が古い） | warning（判断が要るもの：仕様書の更新） |
| 再検証で前の回の確認項目が落ち、上の 2 つのどちらでもない（回帰） | blocker |
| 変更した画面のはみ出し、操作不能 | blocker |
| キーボードで操作できない、axe の critical / serious 違反（変更した要素。リポジトリ全体が対象のときの読み方は `references/whole-repo.md`） | blocker |
| 文字を 200% にすると、変更した部分の内容が切れて読めない、または操作できなくなる | blocker |
| デスクトップアプリのウィンドウのサイズで開くと、変更した画面にスクロールが出る。要件や設計書が「スクロールなしで収まる」としている | blocker |
| 対応ブラウザのエンジンで、要件の操作が動かない | blocker |
| 日本語の変換を確定する Enter で、入力欄が決定される（利用者が IME で入力するアプリ） | blocker |
| 「見た目は変わらない」とする変更で、計算後のスタイルがベースと変わった | warning（判断が要るもの。要素・プロパティ・両方の値の表を添える。読めない色になる、フォーカスリングが消える、のように操作を妨げるなら blocker） |
| 文字を 200% にしても変更した文字が大きくならない（`px` で固定）、拡大時の軽微な崩れ、ほかのエンジンでの見た目の違い | warning |
| axe の moderate / minor 違反、見た目の軽微な崩れ | warning |
| デスクトップアプリのウィンドウのサイズで開くと、変更した画面にスクロールが出る。要件や設計書が何も決めていない | warning（判断が要るもの。ウィンドウを大きくするか、中身を詰めるか、スクロールを許すかを人が決める） |
| 現実には起きにくい極端な入力（数百文字の切れ目のない文字列など）でだけ起きる崩れ | warning |
| 「見た目は変わらない」とする変更で、計算後のスタイルは変わったが見た目に表れない（透明な影が 1 つ増えた、同じ色の表記が変わった） | note（スクリーンショットで同じに見えることを確かめて載せる） |
| 変更前から存在した問題 | note（今回の変更の責任ではないが、気づいたので載せる） |

## 7. 完遂できなかったとき

認証が必要、外部 API に依存、データの準備ができない、などで画面に到達できないことがある。

- 到達できた範囲と、止まった場所、理由を書く。
- 要件のうち画面で確かめられなかった項目を列挙する。
- 確かめられなかった項目が要件の中心なら、判定は ESCALATE（人が手元で確かめる必要がある）。周辺なら、PASS でも「未確認」として PR 本文に載せる。
