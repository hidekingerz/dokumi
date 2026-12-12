# axe による自動のアクセシビリティ検査

名前のないダイアログ、コントラスト不足、読み上げ用の名前と見えている文字の食い違いは、画面を見ても操作しても気づきにくい。axe はこれを機械的に出す。axe が手元にないことを理由に飛ばすと、アクセシビリティを確かめないまま「確認した」と返すことになる。

## 1. axe を用意する

次の順で探し、最初に見つかったものを使う。

| 場所 | 使い方 |
|---|---|
| プロジェクトの依存（`axe-core` か `@axe-core/playwright`） | `node_modules/axe-core/axe.min.js` を `AXE_PATH` に渡す |
| 環境（`node -e "console.log(require.resolve('axe-core/axe.min.js'))"` が通る） | 出力されたパスを `AXE_PATH` に渡す |
| どちらにもない | プロジェクトの外（作業場所の `$WORK/tools/`）に取得する（下） |

```sh
mkdir -p "$WORK/tools" && (cd "$WORK/tools" && npm pack axe-core@4 --silent && tar -xzf axe-core-*.tgz)
# → $WORK/tools/package/axe.min.js（AXE_PATH を渡さなければ、runner.mjs と axe-scan.mjs はここを読む）
```

`npm pack` は配布物を取ってくるだけで、`package.json` もロックファイルも `node_modules` も変えない。取得できないとき（ネットワークに出られない）だけ、実行しない。`result.json` の `axe.ran` が false になり、理由が `axe.reason` に残る。

## 2. 実行する

`runner.mjs` の確認スクリプトでは、項目の処理の中で `axe(状態の名前)` を呼ぶ。結果は `runs/<runId>/axe/<項目>-<条件>-<状態>.json` に保存され、項目の証跡（`type: axe`）と `result.json` の `axe.files` に入る。

```js
'T-003': async ({ page, act, step, axe }) => {
  await act(1, '一覧を開く', '/', () => page.goto(`${BASE}/`));
  await axe('初期表示');
  await act(2, '削除を押す', '削除', () => page.getByRole('button', { name: '削除' }).click());
  await page.getByRole('dialog').waitFor();          // 状態ができたことを確かめてから検査する
  await axe('削除の確認ダイアログ');
  ...
},
```

`runner.mjs` を使わない確認スクリプト（WebKit や Firefox で確かめるときなど）では、`scripts/axe-scan.mjs` の `scan` を直接呼ぶ。

```js
const { scan } = await import(`${process.env.AJIMI}/scripts/axe-scan.mjs`); // AXE_PATH か WORK を渡しておく
const result = await scan(page, '初期表示');
```

- **axe が見るのは、呼んだ時点で表示されている DOM だけ。** 閉じたダイアログ、開いていないメニュー、出ていないエラー表示は検査されない。変更が触れた状態（ダイアログ、メニュー、エラー、空、選択中）を 1 つずつ作り、その都度 `scan` を呼ぶ。配色を切り替えられるなら、ライトとダークの両方で呼ぶ。
- **読み込みは `page.evaluate` で行う**（`scan` の中でそうしている）。`page.addScriptTag({ path })` は、CSP が `script-src 'self'` のページ（ブラウザ拡張機能など）では「インラインスクリプトの実行は CSP に反する」と拒否される。
- JSDOM や happy-dom の上で axe を回すテストがプロジェクトにあっても、実ブラウザでの検査の代わりにはならない。レイアウトと色を計算しない環境では、コントラストの検査は実行されない。

## 3. 結果を読む

| `scan` の結果 | 意味 | 扱い |
|---|---|---|
| `violations` の `impact` が critical / serious | axe が違反と判定した | 違反として返す。出力の `id` と `targets` を証跡にする |
| `violations` の `impact` が moderate / minor | 同上 | 同上。重さ（`impact`）をそのまま書く |
| `incomplete` | axe が判定を保留した。**違反なしではない** | 下のとおり、測れるものは測る。残りは件数を「確かめられなかったもの」として返す |

重大度（blocker / warning など）は ajimi では決めない。結果を読む側（dokumi から呼ばれたときは dokumi）が決める。

### 判定が保留されたコントラスト

`incomplete` の大半は `color-contrast` で、背景がグラデーション、文字が 1〜2 文字、要素が重なっている、といった理由で axe が比を決められなかったもの。数十要素になることがある。`scan` はこれを、計算済みの色から測り直して `measured` に入れる。

| `measured` の値 | 扱い |
|---|---|
| `ok: true` | 基準（通常の文字 4.5、大きい文字 3）を満たす。確認済み |
| `ok: false` | 基準未満。スクリーンショットで、文字が実際にその背景の上に載っていることを確かめてから違反として返す。グラデーションは、含まれる色のうち最も不利な色で計算しているため |
| `ratio: null` | 測れなかった（背景が画像、`rgb()` 以外の色表記）。未確認のまま残す |

結果を返すときは、検査した状態の数、違反の件数、保留のうち測れた件数と測れなかった件数を書く。

### 網羅できないもの

- **ホバー中、フォーカス中の配色。** その状態になっている要素しか測れない。ホバーはマウスを置いた 1 要素だけ。代表を選んで測り、「ホバー時の配色は代表 N 要素のみ確認」と書く。
- **axe が検査しない項目。** キーボードで操作できるか、フォーカスの移動が妥当か、読み上げの内容が意味として正しいか。`references/browser-check.md` の 4 のキーボード操作は、axe を回しても省かない。
