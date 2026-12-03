# 証明の定型

「実行で証明する」ための、段階をまたいで使う手順。段階 1、3、4、5、6 と、差し戻し前の修正案の確認で使う。

共通の前提：**作業ツリーの検証対象のファイルは書き換えない。** 壊して確かめたい、直して確かめたいときは、コピーの上で行う。作業ツリーを直接いじって戻す方法は、戻し忘れや、未コミットの変更の取り違えが起きる（`git stash` は未コミットの変更を退避するので特に危ない）。

## 再現テストを書いて実行する

再現用のテストは、作業ツリーの中の一時置き場 `.dokumi/review/` に置く。プロジェクトの設定（プラグイン、環境、エイリアス、依存の解決）のまま動かすためで、作業場所の `$WORK`（`.git` の中）では Vite と Vitest がファイルを扱えない（`Cannot find module` で落ちる）。`.dokumi/` はローカルの除外設定に入っているので、コミットにも差分にも入らない。ただしプロジェクトのテストランナーや lint からは見えるので、置くのは実行する間だけにする（下の「使い終わったら片付ける」）。

プロジェクトのテストランナーの `include` はたいてい `test/**` や `src/**` に限られていて、そのままでは拾われない。専用の設定を書いて指定する。

```ts
// .dokumi/review/vitest.config.ts
import { defineConfig } from 'vitest/config';
import base from '../../vite.config'; // プロジェクトの設定（プラグイン、環境、エイリアス）を引き継ぐ

// mergeConfig は使わない。配列を連結するので、プロジェクト本来の include も残って全テストが走る。
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    root: new URL('../..', import.meta.url).pathname,
    include: ['.dokumi/review/*.test.{ts,tsx}'], // 直下だけ。`**` にするとコピーしたツリーの中のテストまで拾う
  },
});
```

```sh
mkdir -p "$WORK/review"   # ログは最初から作業場所に書く
npx vitest run --config .dokumi/review/vitest.config.ts <ファイル名の一部> 2>&1 | tee "$WORK/review/<名前>.log"
```

再現テストが増えると設定の `include` が全部拾うので、ファイル名で絞って実行する。値を見比べたいときは、`console.log` ではなくアサーションに入れるかファイルに書き出す（通過したテストの出力はログに出ないことがある）。

`defineConfig` の型によっては `base.test` が型エラーになる。そのときは `(base as { test?: object }).test` のように読む（テスト用の設定なので、型を緩めてよい）。

重いテスト（実データで全組み合わせを計算する、多数の条件を回す）は、既定の 5 秒で打ち切られる。そのテストだけ `it('...', () => { ... }, 120_000)` のように時間を延ばす。打ち切られても途中までの出力がファイルに残ることがあり、完了したように見えるので、ログの `Tests` の行で通過を確かめる。

プロジェクトの設定が関数形式だったり `vitest.config.*` が別にあるときは、それに合わせて読み込み元を変える。Jest なら `--rootDir . --testMatch '<rootDir>/.dokumi/review/*.test.*'`。

テストは、ユーザーに見える振る舞いで書く（「クリアを押しても送信されない」）。期待値は要件や変更前の挙動から決める。

### 使い終わったら片付ける

実行が終わったら、証拠になるファイル（テスト、設定、ログ）を `$WORK/review/` に移し、作業ツリーから `.dokumi/` を消す。次の回に同じテストを流すときは、`$WORK/review/` から `.dokumi/review/` に戻して実行し、また片付ける。

```sh
mkdir -p "$WORK/review" && find .dokumi/review -maxdepth 1 -type f -exec cp {} "$WORK/review/" \; && rm -rf .dokumi
test ! -e .dokumi && echo "一時置き場なし"
```

ソースのコピー（下の `base/`、`variant-a/`）は証拠にならないので、移さずに消してよい（上の `find` は `review/` の直下のファイルだけを移す）。消し忘れると、プロジェクトの `npm test` や lint、CI が拾う（実例：再現テストを Vitest が拾い、利用者がプロジェクトの設定に除外を足して PR に含めることになった）。段階 1 を流す前と、段階 8 の終わりに、`.dokumi/` がないことを確かめる。

## ベースと比べる

「今回の変更で壊れた」と言うには、ベースでは壊れていないことを示す必要がある。

ベースでテスト一式や開発サーバーを動かすときは、ベースの状態を worktree で用意する。置き場所は作業ツリーの外の一時ディレクトリにする。作業ツリーの中に置くとプロジェクトのテストランナーや lint が拾い、`$WORK`（`.git` の中）に置くと Vite と Vitest が動かない。

```sh
BASE=$(mktemp -d "${TMPDIR:-/tmp}/dokumi-base.XXXXXX"); echo "$BASE" > "$WORK/base.path"
git worktree add --detach "$BASE" <mergeBase>
ln -s "$PWD/node_modules" "$BASE/node_modules"   # 依存が変わっていない場合。変わっていれば base 側で install する
```

`git worktree add` は、本体リポジトリの `.git/worktrees/` に管理情報を書く（対象のリポジトリ自体が worktree のときも、書き込み先は本体）。作業ツリーやコミットには影響しないが、片付けを忘れると残るので、最後に `git worktree list` で消えたことを確かめる。

同じ再現テストを 2 つの状態に当てるには、テスト対象の読み込み元を切り替えられるようにしておく。Vitest は、プロジェクトの外（上の `$BASE`）にあるソースを読み込めない。ベースのソースは、一時置き場の中に取り出して読む。

```sh
mkdir -p .dokumi/review/base && git archive <mergeBase> src | tar -x -C .dokumi/review/base
```


```tsx
// .dokumi/review/contact-clear.test.tsx
const src = process.env.SRC ?? '../../src';
const { ContactPage } = await import(/* @vite-ignore */ `${src}/pages/ContactPage`);
```

```sh
npx vitest run --config .dokumi/review/vitest.config.ts                          > "$WORK/review/x.head.log" 2>&1
SRC=./base/src npx vitest run --config .dokumi/review/vitest.config.ts           > "$WORK/review/x.base.log" 2>&1
```

`SRC` はテストファイル（`.dokumi/review/`）からの相対パス。`src` の外（`mock/` の JSON など）も読むなら、`git archive` に足す。

**両方に同じ入力を渡す。** 入力データ（取り込んだ JSON、生成したフィクスチャ）をツリーごとに別々に読み込むと、読み込み処理が呼ぶたびに違う値を付ける場合（生成した id、タイムスタンプ、乱数）に、変更と無関係な不一致が全件に出る。入力は 1 回だけ作ってファイルに書き出し、両方の実行でそのファイルを読む。出力を比べる前に、ベース同士を 2 回実行して一致することを確かめておくと、比較方法の誤りを先に潰せる。

作業ツリーで失敗し、ベースで通れば、今回の変更が原因だと示せる。両方で失敗するなら既存の問題（note）。

この切り替えが使えるのは、ベースにも存在するモジュールを読むテストだけ。今回新しく追加されたファイルを import するテストは、ベースでは読み込みに失敗する。既存の画面への影響を比べるテストは、新規ファイルを読むテストと別のファイルに分ける。

画面で比べるときは、ベースの worktree でも開発サーバーを別のポートで起動し、同じ `browser-check.mjs` を両方に当てる（`references/browser-check.md`）。2 つ起動するとポートを取り合うので、ログから読んだポートがどちらのツリーのものか、変更したファイルを取得して確かめる（例：`curl -s <url>/src/components/Button.tsx | grep submit`）。

終わったら片付ける。

```sh
git worktree remove --force "$(cat "$WORK/base.path")" && rm -f "$WORK/base.path"
rm -rf .dokumi                                  # 証拠は先に $WORK/review/ へ移しておく
```

## 壊して確かめる・直して確かめる

テストが振る舞いの破壊に気づくか（段階 4 の代替手順）、考えた修正で本当に直るか（FIX を出す前）を確かめるときは、ソースのコピーの上で行う。

```sh
mkdir -p .dokumi/review/variant-a
cp -R src .dokumi/review/variant-a/src
# .dokumi/review/variant-a/src を編集する（壊す、または直す）
SRC=./variant-a/src npx vitest run --config .dokumi/review/vitest.config.ts
```

終わったら、上の「使い終わったら片付ける」のとおりに `.dokumi/` を消す。

既存のテスト一式をコピーに当てたいときは、ツリーごと複製する。置き場所は、ベースと同じく作業ツリーの外の一時ディレクトリにする。

```sh
VARIANT=$(mktemp -d "${TMPDIR:-/tmp}/dokumi-variant.XXXXXX"); echo "$VARIANT" > "$WORK/variant.path"
git worktree add --detach "$VARIANT" <mergeBase>
git diff <mergeBase> -- . ':!.dokumi' | (cd "$VARIANT" && git apply)        # 追跡済みファイルの変更
git ls-files --others --exclude-standard | grep -v '^\.dokumi/' | while read -r f; do   # 未追跡の新規ファイル
  mkdir -p "$VARIANT/$(dirname "$f")" && cp "$f" "$VARIANT/$f"
done
ln -s "$PWD/node_modules" "$VARIANT/node_modules"
# $VARIANT の中を編集し、その中で npm test や npx mutator を実行する
# 終わったら git worktree remove --force "$VARIANT"
```

変更の中心が未追跡の新規ファイルにあることは多い。パッチだけでは再現されないので、未追跡ファイルのコピーを忘れない。

`node_modules` をリンクで共有した複数のツリーで開発サーバーを同時に起動すると、依存の事前バンドルのキャッシュを取り合うことがある。挙動がおかしければ 1 つずつ起動する。

修正案を試すのは、「直し方が明確か」を判定するためと、`fix` に書く内容を確かなものにするため。確かめた修正を作業ツリーに適用するのは、判定を出した後の、生成エージェントの仕事。

## 「出ない」テストの空振りを示す

存在しないことを確かめるテスト（`not.toBeInTheDocument()`、`queryBy*` が null、`toHaveCount(0)`、`not.toBeVisible()`、`toBeHidden()` など）は、探す文字列やセレクタが実装とずれていると、要素を出しても出さなくても通る。同じ条件を「出る」側のテストが検出するので、mutator の数字には表れにくい。次の順で、空振りを実行で示す。

1. 対象のテストと、そのテストが探しているもの（文字列、定数の値、ロールと名前、セレクタ）を書き出す。定数なら定義元の値を読む。
2. 探しているものが今の実装にあるかを grep で確かめる。結果は証拠として残す。

   ```sh
   grep -rnF '<探す文字列>' src/ | tee "$WORK/review/absence-grep.log"
   ```

3. 上の「壊して確かめる・直して確かめる」のとおり、ツリーごとのコピーを作る。コピーの上で、その要素を条件なしで常に描画するように書き換える（例：`{items !== null && items.length === 0 && <p>…</p>}` を `<p>…</p>` にする）。書き換えるのは要素の表示条件だけで、文言は実装のまま残す。
4. コピーの中で、対象のテストだけを実行する。

   ```sh
   (cd "$VARIANT" && npx vitest run <テストファイル> -t '<テスト名>') 2>&1 | tee "$WORK/review/absence-always-render.log"
   ```

5. 結果を読む。`Tests` の行で、対象のテストが 1 件実行されたことを先に確かめる（`-t` の名前が合わないと、全件 skip のまま成功で終わる）。
   - 落ちた：テストは「出ない」ことを確かめている。指摘にしない。
   - 通った：要素を常に出しても通るので、そのテストは何も確かめていない。空振りの証拠として、書き換えた箇所、コマンド、`Tests` の行を添えて blocker にする（新しく足したテストが何も検出しないのと同じ扱い）。2 の grep で探す文字列が実装に見つからなければ、原因（古い文言の定数など）も添える。

要素を常に描画すると、ほかのテストが落ちることがある。対象のテストの結果だけを見る。実行できなかった（コピーが作れない、テストが別の理由で落ちる）ときは、grep の結果を付けて warning にとどめる。

## 証拠として残すもの

- 実行したコマンド（そのまま再実行できる形）
- 出力の該当部分（失敗したアサーション、エラーメッセージ、件数）。全体はログファイルに保存し、場所を書く
- 再現に使ったファイル（`$WORK/review/` に移して残す。作業ツリーの `.dokumi/` には残さない）

「確認した」ではなく「このコマンドがこの出力を出した」と書く。

## 検証対象を変えていないことの確認

検証の最初と最後に差分を取り、一致を確かめる。

```sh
git diff <mergeBase> -- . ':!.dokumi' > "$WORK/before.patch"     # 最初
git diff <mergeBase> -- . ':!.dokumi' | diff - "$WORK/before.patch" && echo unchanged   # 最後
git status --short                                               # 未追跡ファイルが増えていないか
```

`git diff` は未追跡ファイルの中身を見ない。未追跡の新規ファイルが変更に含まれるときは、そのハッシュも最初に取って最後に比べる。

```sh
git ls-files --others --exclude-standard | grep -v '^\.dokumi/' | xargs sha1sum > "$WORK/before.untracked"   # 最初
git ls-files --others --exclude-standard | grep -v '^\.dokumi/' | xargs sha1sum | diff - "$WORK/before.untracked" && echo unchanged   # 最後
```

別エージェントに依頼した後にも行う（相手が既存ファイルを変えていないかの確認）。

## 回をまたいで差分を取る

再検証では、前の回に検証した状態から何が変わったか（修正の差分）を独立レビューに渡す。修正がコミットされているとは限らないので、回の終わりに作業ツリーの状態を tree として記録しておく。

```sh
# 作業ツリーの今の状態（追跡済みの変更と未追跡の新規ファイル）を tree にして、その id を返す。
# 一時的なインデックスを使うので、作業ツリーも、本来のインデックスも、コミットも変わらない。
snap() { GIT_INDEX_FILE="$WORK/snapshot.index" git add -A . && GIT_INDEX_FILE="$WORK/snapshot.index" git write-tree; }

snap > "$WORK/round-1.tree"                                    # 1 回目の最後（段階 8）
git diff "$(cat "$WORK/round-1.tree")" "$(snap)" > "$WORK/fix-1.patch"   # 2 回目の最初: 1 回目からの修正の差分
```

作業場所の `$WORK` は作業ツリーの外にあり、一時置き場の `.dokumi/` と `.mutator/` はローカルの除外設定に入っているので、どれも記録には入らない。記録した tree はどこからも参照されないが、git が掃除するのは既定で 2 週間より後なので、検証の間は残る。

差分が空なら、前の回から何も変わっていない。同じコードをもう一度検証することになるので、前の回と同じ確認を繰り返すのではなく、確認の範囲を広げる（`$WORK/checks.md` で「未確認」だった要件、前の回に作らなかった状態）。

ビルドの成果物（`dist/` など）は、gitignore 済みなら残してよい。追跡対象に成果物が出るプロジェクトでは、ビルド後に元へ戻す。

## PASS の状態を記録し、PR の直前に比べる

PASS が保証するのは、検証した状態だけ。PASS を出した後に変わった行は、どの段階も通っていない。PASS を出したら、その状態を記録しておき、PR を作る・push する直前に、PR に入る状態と比べる。`snap` は上の「回をまたいで差分を取る」で定義したもの。

```sh
snap > "$WORK/pass.tree"                     # PASS を出したとき（段階 8）
```

PR に入るのは、コミットした状態。コミットしてから、そのコミットと比べる。

```sh
git diff --name-status "$(cat "$WORK/pass.tree")" HEAD                         # PASS 後に変わったファイル
git diff "$(cat "$WORK/pass.tree")" HEAD > "$WORK/post-pass.patch"             # 再検証に渡す差分
```

まだコミットしていない（PR を作る手順の中でコミットする）なら、`HEAD` の代わりに `"$(snap)"` で今の作業ツリーと比べる。コミットした後に作業ツリーにだけ残った変更は PR に入らないので、比べる相手は `HEAD` にする。

`--name-status` の出力の読み方：

- **何も出ない**：検証した状態と PR の状態が一致している。そのまま PR を作る。
- **PR に混ぜないと知らせた入力ファイル（要件や完了報告）が `D` で出るだけ**：一致とみなす。消えたのは PR に入れないと決めたファイルで、コードは変わっていない。
- **それ以外の行がある**：PASS の後に変わったファイル。SKILL.md の「PASS のあと、PR を作る前」のとおりに再検証する。

再検証で PASS になったら、その状態を `$WORK/pass.tree` に記録し直す。もう一度変えたら、また比べる。
