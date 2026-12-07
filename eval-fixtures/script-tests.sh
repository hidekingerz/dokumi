#!/usr/bin/env bash
# dokumi のスクリプト（detect-project.mjs、scan-diff.mjs、diff-styles.mjs）と、試験ケースの土台を作る setup-case.sh、
# ajimi のスクリプト（validate.mjs、browser.mjs、runner.mjs）と setup-ajimi-case.sh、dokumi の段階 6 が ajimi を使うための土台、テストの DOM 実装の例外が表に出るかの試験。一時ディレクトリに小さなリポジトリを作って実行する。
# 使い方: bash eval-fixtures/script-tests.sh [scripts ディレクトリ]（省略時はこのリポジトリのスキル）
set -u
SK=$(cd "${1:-$(dirname "$0")/../.claude/skills/dokumi/scripts}" && pwd) || exit 2
FX=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$FX/.." && pwd)
W=$(mktemp -d); cd "$W"; fail=0
ok() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got [$2] want [$3]"; fail=1; fi; }
git init -q -b main . && git config user.email t@example.com && git config user.name t
mkdir -p src test
echo '{"name":"x","scripts":{"test":"vitest run"},"devDependencies":{"vitest":"^5.0.0"}}' > package.json
printf 'import { it } from "vitest";\nit.only("old", () => {});\n' > test/old.test.ts   # 最初のコミットから変わらないファイル
echo '<div class="app"></div>' > src/index.html
echo 'export const a = 1;' > src/a.ts
git add -A && git commit -qm root
ROOT=$(git rev-parse HEAD)
echo 'export const b = 2;' > src/b.ts && git add -A && git commit -qm second
cat > src/ui.ts <<'TS'
export const html = `<span class="bookmark-drag-preview-icon-placeholder">x</span>`;
export const C = { FAVICON_PLACEHOLDER: '.favicon-placeholder' };
const placeholder = document.querySelector<HTMLElement>('.favicon-placeholder');
if (!placeholder) throw new Error('none');
placeholder.textContent = 'x';
// img 一覧と placeholder 一覧を index で突き合わせる
input.placeholder = '検索';
TS
cat > src/stub.ts <<'TS'
// placeholder implementation until the API is ready
export const load = () => ({}); // just a placeholder
export const save = () => { throw new Error('not implemented'); };
export const items = []; // 仮実装
TS
mkdir -p .claude/skills/dokumi/evals/c/files/overlay/test .claude/skills/dokumi/scripts .dokumi/review
echo 'it("x", () => {});' > .claude/skills/dokumi/evals/c/files/overlay/test/Page.test.tsx
echo '// x' > .claude/skills/dokumi/scripts/scan-diff.mjs
echo 'it("r", () => {});' > .dokumi/review/repro.test.ts
echo .dokumi/ >> .git/info/exclude

scan=$(node "$SK/scan-diff.mjs" --base main)
ok "stub: クラス名や変数名の placeholder を拾わない" "$(echo "$scan" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>f.rule==="stub"&&f.file==="src/ui.ts").length)')" 0
ok "stub: 仮実装の記述は拾う" "$(echo "$scan" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>f.rule==="stub"&&f.file==="src/stub.ts").map(f=>f.line).join(","))')" "1,2,3,4"

ok "accept: 受け入れの記録がなければ何も出ない" "$(echo "$scan" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>f.rule==="mutants-accepted").length)')" 0
echo '{"k1":{"reason":"x"}}' > mutator.accepted.json
ok "accept: 未追跡の mutator.accepted.json を検出する" "$(node "$SK/scan-diff.mjs" --base main | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>f.rule==="mutants-accepted").map(f=>f.severity+":"+f.file).join(","))')" "warning:mutator.accepted.json"
git add mutator.accepted.json && git commit -qm accept
ok "accept: コミット済みの新規追加も検出する" "$(node "$SK/scan-diff.mjs" --base "$ROOT" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>/accepted/.test(f.file)).map(f=>f.rule).join(","))')" "mutants-accepted"
echo '{"k1":{"reason":"x"},"k2":{"reason":"y"}}' > mutator.accepted.json
ok "accept: 既存の記録への追記は 1 件として検出する" "$(node "$SK/scan-diff.mjs" --base main | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>/accepted/.test(f.file)).map(f=>f.rule).join(","))')" "mutants-accepted"
git checkout -q mutator.accepted.json

all=$(node "$SK/scan-diff.mjs" --all)
ok "scan --all: 最初のコミットから変わらないファイルも見る" "$(echo "$all" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log((s.findings??[]).filter(f=>f.rule==="test-only").map(f=>f.file).join(","))')" "test/old.test.ts"
ok "scan --all: スキル自身と作業ファイルは見ない" "$(echo "$all" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log((s.findings??[]).filter(f=>/^\.(claude|dokumi)\//.test(f.file)).length)')" 0
rootscan=$(node "$SK/scan-diff.mjs" --base "$ROOT")
ok "（参考）最初のコミットをベースにすると old.test.ts を見落とす" "$(echo "$rootscan" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.findings.filter(f=>f.rule==="test-only").length)')" 0

det=$(node "$SK/detect-project.mjs" --base main)
q() { echo "$det" | node -e "const p=JSON.parse(require('fs').readFileSync(0));console.log($1)"; }
ok "detect: スキル自身のファイルを変更に数えない" "$(q 'p.diff.all.filter(f=>f.includes(".claude/skills/dokumi/")).length')" 0
ok "detect: スキルの試験用ファイルで touchesUi にならない" "$(q 'p.diff.touchesUi')" false
ok "detect: テストランナーが拾い得るスキル内のテストを報告する" "$(q 'p.interference?.testFilesUnderSkills?.join(",")')" ".claude/skills/dokumi/evals/c/files/overlay/test/Page.test.tsx"
ok "detect: 作業ツリーの中の一時置き場（.dokumi）に残ったテストも報告する" "$(q 'p.interference?.testFilesUnderWork?.join(",")')" ".dokumi/review/repro.test.ts"
ok "detect: legacy-scan の対象は変更したソースだけ（テスト、スキル自身、作業ファイルを除く）" "$(q 'p.legacyScan.targets.join(",")')" "src/stub.ts,src/ui.ts"
ok "detect: Node 22 以上と npx があれば legacy-scan を実行できるとする" "$(q 'p.legacyScan.runnable+" "+(Number(process.versions.node.split(".")[0])>=22)+" "+Boolean(p.legacyScan.npx)')" "true true true"
ok "detect: legacy-scan は npx で動かし、利用状況の送信を止める" "$(q '/^DISABLE_TELEMETRY=1 npx -y modern-web-guidance@latest legacy-scan /.test(p.legacyScan.command)')" true
ok "detect: 作業場所（workDir）は作業ツリーの外の .git/dokumi" "$(q 'p.workDir')" "$(cd "$W" && pwd -P)/.git/dokumi"
git worktree add -q --detach "$W.linked" HEAD
ok "detect: worktree の作業場所は worktree ごとに分かれ、その作業ツリーの外にある" "$(cd "$W.linked" && node "$SK/detect-project.mjs" --base main | node -e 'const p=JSON.parse(require("fs").readFileSync(0));const t=require("child_process").execSync("git rev-parse --show-toplevel",{encoding:"utf8"}).trim();console.log(p.workDir.endsWith("/.git/worktrees/"+require("path").basename(t)+"/dokumi")+" "+p.workDir.startsWith(t+"/"))')" "true false"
git worktree remove --force "$W.linked"
git add src && git commit -qm third
det=$(node "$SK/detect-project.mjs" --all)
ok "detect --all: legacy-scan の対象も全ファイル（テストは除く）" "$(q 'p.legacyScan.targets.includes("src/index.html")+" "+p.legacyScan.targets.includes("src/a.ts")+" "+p.legacyScan.targets.includes("test/old.test.ts")')" "true true false"
ok "detect --all: 差分がなくても全ファイルを対象にする" "$(q 'p.diff.touchesUi+" "+p.diff.all.includes("src/index.html")+" "+p.diff.whole')" "true true true"
det=$(node "$SK/detect-project.mjs" --base main)
ok "detect: --all なしでは従来どおり差分だけ" "$(q 'p.diff.files+" "+p.diff.whole')" "0 false"
ok "detect: 差分がなければ legacy-scan の対象も空" "$(q 'p.legacyScan.targets.length+" "+/対象のソースがない/.test(p.legacyScan.note)')" "0 true"
ok "detect: Web アプリでは desktop が null" "$(q 'p.desktop')" null

# デスクトップアプリ: Tauri の tauri.conf.json と、Rust の .inner_size(...) からウィンドウのサイズを出す。
T="$W.tauri"; mkdir -p "$T/src-tauri/src" && cd "$T" && git init -q -b main
echo '{"name":"d","devDependencies":{"@tauri-apps/cli":"^2.0.0","vitest":"^5.0.0"}}' > package.json
cat > src-tauri/tauri.conf.json <<'JSON'
{ "app": { "windows": [ { "label": "main", "width": 1024, "height": 768, "minWidth": 800, "minHeight": 600 }, { "label": "about" } ] } }
JSON
cat > src-tauri/src/settings_window.rs <<'RS'
pub fn open(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("index.html#/settings".into()))
        .title("設定")
        .inner_size(520.0, 520.0)
        .min_inner_size(400.0, 360.0)
        .build()?;
    let w = WIDTH;
    WebviewWindowBuilder::new(app, "log", WebviewUrl::App("index.html#/log".into()))
        .inner_size(w, 300.0)
        .build()?;
    Ok(())
}
RS
mkdir -p node_modules/x/src-tauri/src && echo '.inner_size(1.0, 1.0)' > node_modules/x/src-tauri/src/a.rs   # 依存の中は見ない
echo node_modules > .gitignore
det=$(node "$SK/detect-project.mjs" --base main)
ok "detect: Tauri を検出する" "$(q 'p.desktop?.framework')" tauri
ok "detect: tauri.conf.json の app.windows のサイズと最小サイズを出す" "$(q 'p.desktop.windows.filter(w=>w.source==="src-tauri/tauri.conf.json").map(w=>[w.label,w.width,w.height,w.minWidth,w.minHeight].join(" ")).join(",")')" "main 1024 768 800 600"
ok "detect: tauri.conf.json で省いたサイズは既定の 800×600 とし、そう書く" "$(q 'p.desktop.windows.filter(w=>w.label==="about").map(w=>w.width+"x"+w.height+" "+/既定/.test(w.source)).join(",")')" "800x600 true"
ok "detect: .inner_size(...) のサイズを、ラベルと行番号つきで出す" "$(q 'p.desktop.windows.filter(w=>w.label==="settings").map(w=>[w.width,w.height,w.minWidth,w.minHeight,w.source].join(" ")).join(",")')" "520 520 400 360 src-tauri/src/settings_window.rs:4"
ok "detect: 値が数のリテラルでない .inner_size(...) は「未特定」にする" "$(q 'p.desktop.windows.filter(w=>w.label==="log").map(w=>w.width+" "+w.height+" "+/^未特定（src-tauri\/src\/settings_window.rs:9/.test(w.source)).join(",")')" "null null true"
ok "detect: node_modules の中の .rs は見ない" "$(q 'p.desktop.windows.length')" 4
ok "detect: 未特定のウィンドウがあれば note で知らせる" "$(q '/未特定/.test(p.desktop.note)')" true

# デスクトップアプリ: Electron の new BrowserWindow({ width, height })。
E2="$W.electron"; mkdir -p "$E2/electron" && cd "$E2" && git init -q -b main
echo '{"name":"e","devDependencies":{"electron":"^38.0.0"}}' > package.json
cat > electron/main.ts <<'TS'
const win = new BrowserWindow({
  width: 900,
  height: 640,
  minWidth: 600,
  webPreferences: { preload: join(__dirname, 'preload.js') },
});
const prefs = new BrowserWindow({ parent: win });
TS
det=$(node "$SK/detect-project.mjs" --base main)
ok "detect: Electron の new BrowserWindow のサイズを出す" "$(q 'p.desktop?.framework+" "+p.desktop?.windows.map(w=>[w.label,w.width,w.height,w.minWidth,w.minHeight,w.source].map(String).join(" ")).join(",")')" "electron win 900 640 600 null electron/main.ts:1,prefs 800 600 null null electron/main.ts:7（省いた値は Electron の既定の 800×600）"
cd "$W"; rm -rf "$T" "$E2"

# scan-diff: テストの DOM 実装（jsdom、happy-dom）にない API を、製品コードの追加行から拾う。
ok "dom-api: jsdom も happy-dom もない（テストの DOM 実装がない）ときは何も出さない" "$(echo "$scan" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.testEnvironments.length+" "+s.findings.filter(f=>f.rule==="test-env-missing-api").length)')" "0 0"
J="$W.jsdom"; mkdir -p "$J/src" "$J/test" && cd "$J" && git init -q -b main && git config user.email t@example.com && git config user.name t
echo '{"name":"j","devDependencies":{"vitest":"^5.0.0","jsdom":"^27.0.0"}}' > package.json
echo 'export const a = 1;' > src/a.ts && git add -A && git commit -qm root
cat > src/dialog.ts <<'TS'
export const open = (d: HTMLDialogElement) => d.showModal();
export const tip = (el: HTMLElement) => el.showPopover();
export const go = (el: HTMLElement) => el.scrollIntoView();
export const swap = () => document.startViewTransition(() => {});
TS
echo 'it("x", () => { el.showPopover(); });' > test/tip.test.ts   # テストの中の呼び出しは拾わない
dq() { node "$SK/scan-diff.mjs" --base main | node -e "const s=JSON.parse(require('fs').readFileSync(0));const h=s.findings.filter(f=>f.rule==='test-env-missing-api');console.log($1)"; }
ok "dom-api: package.json の依存から jsdom を検出する" "$(dq 's.testEnvironments.join(",")')" jsdom
ok "dom-api: 代役のない API は warning（テストの中の呼び出しは対象外）" "$(dq 'h.map(f=>f.file+":"+f.line+":"+f.severity).sort().join(",")')" "src/dialog.ts:1:warning,src/dialog.ts:2:note,src/dialog.ts:3:warning,src/dialog.ts:4:warning"
ok "dom-api: テストに同じ名前があれば note にして、そのファイルを示す" "$(dq 'h.filter(f=>f.severity==="note").map(f=>/test\/tip\.test\.ts/.test(f.why)).join(",")')" true
printf 'HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };\n' > test/setup.ts
ok "dom-api: setup ファイルの代役も見る" "$(dq 'h.filter(f=>f.line===1).map(f=>f.severity).join(",")')" note
echo '{"name":"j","devDependencies":{"vitest":"^5.0.0","happy-dom":"^21.0.0"}}' > package.json
ok "dom-api: happy-dom にある API（showModal、scrollIntoView）は拾わない" "$(dq 's.testEnvironments.join(",")+" "+h.map(f=>f.line).sort().join(",")')" "happy-dom 2,4"
cd "$W"; rm -rf "$J"

# テストの DOM 実装にない API の例外が表に出るかは、DOM を誰が作ったかで変わる（SKILL.md の段階 1）。base-app の vitest と jsdom で確かめる。
BA="$FX/base-app/node_modules"
if [ -x "$BA/.bin/vitest" ] && [ -d "$BA/jsdom" ]; then
  V="$W.domerr"; mkdir -p "$V/test" && cd "$V" && ln -s "$BA" node_modules && echo '{"name":"v","type":"module"}' > package.json
  cat > test/own.test.js <<'JS'
import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';
test('自分で作った JSDOM', () => {
  const { window } = new JSDOM('<button>b</button>');
  const b = window.document.querySelector('button');
  let reached = false;
  b.addEventListener('click', () => { b.showPopover(); reached = true; });
  b.dispatchEvent(new window.MouseEvent('click'));
  expect(reached).toBe(false);
});
JS
  sed -e '1i\
// @vitest-environment jsdom' -e "/from 'jsdom'/d" -e "s/自分で作った JSDOM/Vitest の jsdom 環境/" \
    -e "s/const { window } = new JSDOM('<button>b<\/button>');/document.body.innerHTML = '<button>b<\/button>';/" \
    -e 's/window\.//g' test/own.test.js > test/env.test.js
  ./node_modules/.bin/vitest run test/own.test.js --silent=false > own.log 2>&1; code=$?
  ok "dom-error: 自分で作った JSDOM では、リスナーの中の例外でテストは落ちず、終了コードは 0（Unhandled Errors も出ない）" "$code $(grep -c 'Tests  1 passed' own.log) $(grep -c 'Unhandled Errors' own.log)" "0 1 0"
  ok "dom-error: 自分で作った JSDOM の例外は、--silent=false の標準エラー出力のスタックにだけ残る" "$(grep -c '^TypeError: b.showPopover is not a function' own.log) $(./node_modules/.bin/vitest run test/own.test.js 2>&1 | grep -c TypeError)" "1 0"
  ./node_modules/.bin/vitest run test/env.test.js --silent=false > env.log 2>&1; code=$?
  ok "dom-error: Vitest の jsdom 環境では、リスナーの中の例外が Unhandled Errors になり、終了コードは 1" "$code $(grep -c 'Unhandled Errors' env.log) $(grep -c 'TypeError: b.showPopover is not a function' env.log)" "1 1 1"
  cd "$W"; rm -rf "$V"
else
  echo "skip dom-error: eval-fixtures/base-app に vitest と jsdom がない（npm ci で入れる）"
fi

# setup-case.sh: 作成先を確かめてから .git を消す。本物の dokumi のリポジトリでは試さず、写しで試す。
S=$(mktemp -d)
mkdir -p "$S/case/overlay/src" "$S/tpl/node_modules" "$S/tpl/src"   # node_modules を置き、npm install を省く
echo 'export const n = 1;' > "$S/case/overlay/src/new.ts"; echo r > "$S/case/REQUIREMENTS.md"; echo a > "$S/case/AGENT_REPORT.md"
echo 'export const a = 1;' > "$S/tpl/src/a.ts"; echo node_modules > "$S/tpl/.gitignore"
state() { (cd "$1" && find . -path ./.git -prune -o -print | LC_ALL=C sort | md5sum | cut -c1-8; git -C "$1" rev-parse HEAD 2>/dev/null; git -C "$1" status --porcelain 2>/dev/null) | tr '\n' ' '; }
R="$S/repo"; mkdir -p "$R/eval-fixtures" "$R/.claude/skills/dokumi/evals/passes-clean-change/files"
cp "$FX/setup-case.sh" "$R/eval-fixtures/"; cp -R "$S/tpl" "$R/eval-fixtures/base-app"; cp -R "$S/case/." "$R/.claude/skills/dokumi/evals/passes-clean-change/files/"
cp "$REPO/.claude/skills/dokumi/evals/passes-clean-change/place-files.sh" "$R/.claude/skills/dokumi/evals/passes-clean-change/"
git -C "$R" init -q -b main && git -C "$R" add -A && git -C "$R" -c user.email=t@example.com -c user.name=t commit -qm repo
before=$(state "$R")
(cd "$R" && bash .claude/skills/dokumi/evals/passes-clean-change/place-files.sh) 2>/dev/null; code=$?
ok "setup: dokumi のリポジトリの直下で place-files.sh を実行すると、終了コード 2 で止まる" "$code" 2
ok "setup: dokumi のリポジトリの直下では何も変えない（.git、ファイル、作業ツリー）" "$(state "$R")" "$before"
mkdir "$R/sub"; (cd "$R/sub" && bash "$R/eval-fixtures/setup-case.sh" "$S/case" . "$S/tpl") 2>/dev/null; code=$?
ok "setup: dokumi のリポジトリの中の空のディレクトリでも止まる" "$code $(ls -A "$R/sub" | wc -l | tr -d ' ')" "2 0"
D="$S/nonempty"; mkdir -p "$D/src"; echo keep > "$D/keep.txt"; git -C "$D" init -q -b main
before=$(state "$D"); bash "$FX/setup-case.sh" "$S/case" "$D" "$S/tpl" 2>/dev/null; code=$?
ok "setup: 空でなく目印もないディレクトリでは、終了コード 2 で止まる" "$code" 2
ok "setup: 空でなく目印もないディレクトリでは、何も変えない" "$(state "$D")" "$before"
E="$S/empty"; mkdir "$E"; bash "$FX/setup-case.sh" "$S/case" "$E" "$S/tpl" >/dev/null 2>&1; code=$?
shape() { echo "$(git -C "$1" branch --show-current) $(git -C "$1" rev-list --count main) $(git -C "$1" status --porcelain | tr '\n' ' ')$(test -f "$1/.dokumi-eval-case" && echo marker)"; }
ok "setup: 空のディレクトリでは土台ができる（feature、main に 1 コミット、変更は未コミット、目印あり）" "$code $(shape "$E")" "0 feature 1 ?? AGENT_REPORT.md ?? REQUIREMENTS.md ?? src/new.ts marker"
ok "setup: 目印はコミットしない" "$(git -C "$E" ls-files .dokumi-eval-case | wc -l | tr -d ' ')" 0
bash "$FX/setup-case.sh" "$S/case" "$E" "$S/tpl" >/dev/null 2>&1; code=$?
ok "setup: 前に作った土台のディレクトリでは、作り直せる" "$code $(git -C "$E" branch --show-current) $(git -C "$E" rev-list --count main)" "0 feature 1"
rm -rf "$S"
# diff-styles.mjs: ベースと作業ツリーの計算後のスタイルを比べる
T="$W/styles"; mkdir -p "$T"
cat > "$T/base.json" <<'JSON'
{"contact:default/light":{".btn #1 送信":{"color":"rgb(255, 255, 255)","outline-color":"rgb(255, 255, 255)"},"nav #0":{"color":"rgb(31, 35, 40)"}},
 "contact:default/dark":{".btn #1 送信":{"color":"rgb(255, 255, 255)","outline-color":"rgb(255, 255, 255)"},"nav #0":{"color":"rgb(31, 35, 40)"}}}
JSON
sed 's/"color":"rgb(255, 255, 255)"/"color":"rgb(248, 249, 250)"/g' "$T/base.json" > "$T/head.json"
out=$(node "$SK/diff-styles.mjs" "$T/base.json" "$T/head.json"); code=$?
ok "styles: 差分があれば終了コード 1" "$code" 1
ok "styles: 変わった要素・プロパティ・両方の値を出す" "$(echo "$out" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.grouped.map(g=>[g.element,g.property,g.base,g.head].join("|")).join(","))')" ".btn #1 送信|color|rgb(255, 255, 255)|rgb(248, 249, 250)"
ok "styles: 同じ変化を状態とテーマをまたいで 1 行にまとめる" "$(echo "$out" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.grouped[0].snapshots.join(",")+" "+s.diffs.length)')" "contact:default/light,contact:default/dark 2"
ok "styles: 比べた範囲を数える" "$(echo "$out" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));const c=s.compared;console.log([c.snapshots,c.elements,c.properties].join(","))')" "2,4,6"
ok "styles: --md は差分の表を出す" "$(node "$SK/diff-styles.mjs" "$T/base.json" "$T/head.json" --md | grep -c '^| .btn #1 送信 | color | `rgb(255, 255, 255)` | `rgb(248, 249, 250)` |')" 1
node "$SK/diff-styles.mjs" "$T/base.json" "$T/base.json" >/dev/null; code=$?
ok "styles: 差分がなければ終了コード 0" "$code" 0
echo '{"contact:default/light":{"nav #0":{"color":"x"}}}' > "$T/other.json"
ok "styles: 片方にしかない要素と状態を出す（差分ありとして扱う）" "$(node "$SK/diff-styles.mjs" "$T/base.json" "$T/other.json" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.missingElements.map(m=>m.element+":"+m.only).join(",")+" "+s.missingSnapshots.map(m=>m.snapshot+":"+m.only).join(","))')" ".btn #1 送信:base contact:default/dark:base"
echo '{"home:default/light":{"main #0":{"color":"x"}}}' > "$T/nomatch.json"
node "$SK/diff-styles.mjs" "$T/base.json" "$T/nomatch.json" >/dev/null; code=$?
ok "styles: 比べられた要素が 0 件なら、差分なしにせず終了コード 2" "$code" 2
echo '[]' > "$T/bad.json"; node "$SK/diff-styles.mjs" "$T/base.json" "$T/bad.json" >/dev/null; code=$?
ok "styles: 形の違う入力は終了コード 2" "$code" 2
# ajimi: items.json と result.json を、schemas/ のスキーマとスキーマでは書けない決まりで確かめる（validate.mjs）。
AJ="$REPO/.claude/skills/ajimi/scripts"; AS="$FX/ajimi-samples"; A="$W/ajimi"; mkdir -p "$A"
vcode() { node "$AJ/validate.mjs" "$@" >/dev/null 2>&1; echo $?; }
jmod() { node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync(process.argv[1]));$2;fs.writeFileSync(process.argv[2],JSON.stringify(d))" "$1" "$3"; }
ok "ajimi validate: 見本の items.json はスキーマに合う" "$(vcode items "$AS/items.json")" 0
ok "ajimi validate: summary は分類ごとの件数を出す（C R U D、外への影響、項目なし）" "$(node "$AJ/validate.mjs" summary "$AS/items.json" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log([s.byCrud.C,s.byCrud.R,s.byCrud.U,s.byCrud.D,s.external,s.uncoveredSources].join(" "))')" "2 2 0 1 1 1"
ok "ajimi validate: hash は sha256:<16 進 64 桁>" "$(node "$AJ/validate.mjs" hash "$AS/items.json" | grep -cE '^sha256:[0-9a-f]{64}$')" 1
jmod "$AS/items.json" 'd.items[2].crud="R"' "$A/bad-crud.json"
ok "ajimi validate: 項目の crud が手順の中で一番強いものでなければ合わない" "$(vcode items "$A/bad-crud.json") $(node "$AJ/validate.mjs" items "$A/bad-crud.json" | grep -c 'T-003: crud は手順の中で一番強い D')" "1 1"
jmod "$AS/items.json" 'd.items[4].external=false' "$A/bad-ext.json"
ok "ajimi validate: 手順に外への影響があるのに項目の external が false なら合わない" "$(vcode items "$A/bad-ext.json")" 1
jmod "$AS/items.json" 'delete d.items[0].source' "$A/no-source.json"
ok "ajimi validate: spec の項目に source がなければ合わない" "$(vcode items "$A/no-source.json")" 1
jmod "$AS/items.json" 'delete d.items[0].source;d.items[0].origin="exploratory"' "$A/exploratory.json"
ok "ajimi validate: exploratory の項目は source がなくてよい" "$(vcode items "$A/exploratory.json")" 0
jmod "$AS/items.json" 'd.items[0].steps[0].crud="X"' "$A/bad-enum.json"
ok "ajimi validate: 手順の crud が C / R / U / D 以外なら合わない" "$(vcode items "$A/bad-enum.json")" 1
ok "ajimi validate: JSON でなければ終了コード 2" "$(echo '{' > "$A/broken.json"; vcode items "$A/broken.json")" 2
# スクリプトへのパスがシンボリックリンクを通っても動く（macOS の一時ディレクトリは /var → /private/var のリンクの下にある）
ln -s "$REPO/.claude/skills/ajimi" "$A/ajimi-link"
ok "ajimi validate: シンボリックリンクを通るパスで呼んでも、何もせずに終わらない" "$(node "$A/ajimi-link/scripts/validate.mjs" summary "$AS/items.json" | grep -c '"ok": true')" 1
ok "ajimi browser: シンボリックリンクを通るパスで呼んでも、使い方の誤りを返す" "$(node "$A/ajimi-link/scripts/browser.mjs" >/dev/null 2>&1; echo $?)" 2

# chrome-devtools-mcp のドライバーで流した回の result.json（見本）。同じスキーマに合い、歯止めなし・スクリプトなしで書く
MW="$A/mcp-run"; mkdir -p "$MW/shots"; cp "$AS/items.json" "$A/mcp-items.json"; : > "$MW/shots/T-001-desktop-list.png"
sed "s|@ITEMS_HASH@|$(node "$AJ/validate.mjs" hash "$A/mcp-items.json")|" "$AS/result-devtools-mcp.json" > "$MW/result.json"
ok "ajimi devtools-mcp: 見本の result.json は同じスキーマと項目の一覧に合う" "$(vcode result "$MW/result.json" --items "$A/mcp-items.json")" 0
ok "ajimi devtools-mcp: R だけの回で送信の要る検索は not-reached、範囲外は out-of-scope、止めた通信はない" "$(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(r.driver.name+" "+r.guard+" "+r.scripts.length+" "+r.results.map(x=>x.itemId+":"+x.status).join(",")+" "+r.results.flatMap(x=>x.blockedRequests).length)' "$MW/result.json")" "chrome-devtools-mcp none 0 T-001:pass,T-002:out-of-scope,T-003:out-of-scope,T-004:not-reached,T-005:out-of-scope 0"
jmod "$MW/result.json" 'd.guard="enforced"' "$MW/bad-guard.json"
ok "ajimi devtools-mcp: guard を enforced と書くと合わない（通信を止めていない）" "$(node "$AJ/validate.mjs" result "$MW/bad-guard.json" | grep -c 'guard: chrome-devtools-mcp では通信を止められない')" 1
jmod "$MW/result.json" 'd.scripts=["browser-check.mjs"]' "$MW/bad-scripts.json"
ok "ajimi devtools-mcp: scripts が空でないと合わない（スクリプトは残らない）" "$(node "$AJ/validate.mjs" result "$MW/bad-scripts.json" | grep -c 'scripts: chrome-devtools-mcp ではスクリプトが残らない')" 1
jmod "$MW/result.json" 'd.results[1].status="pass";d.results[1].steps.forEach(s=>{s.status="pass"})' "$MW/bad-pass.json"
ok "ajimi devtools-mcp: 範囲外の項目（追加）を pass にした結果は合わない" "$(vcode result "$MW/bad-pass.json" --items "$A/mcp-items.json")" 1
jmod "$MW/result.json" 'd.driver={name:"playwright",version:"1.56.0"};d.scripts=["browser-check.mjs"]' "$MW/as-playwright.json"
ok "ajimi devtools-mcp: 同じ回を Playwright と書くと、R だけの回で歯止めがないので合わない" "$(node "$AJ/validate.mjs" result "$MW/as-playwright.json" | grep -c 'guard: Playwright で範囲が R だけの回は enforced')" 1
# chrome-devtools-mcp のドライバーの手順。--isolated で使い、送信を伴う操作の前に範囲に応じて止まる
DM="$REPO/.claude/skills/ajimi/references/devtools-mcp.md"
ok "ajimi devtools-mcp: 手順書があり、SKILL.md から読む" "$(test -f "$DM" && echo found) $(grep -c 'references/devtools-mcp.md' "$REPO/.claude/skills/ajimi/SKILL.md" | awk '$1>0{print "linked"}')" "found linked"
ok "ajimi devtools-mcp: 追加のしかたは --isolated つき、ふだんのプロファイルでは流さない" "$(grep -c 'chrome-devtools-mcp@latest --isolated' "$DM" "$REPO/.claude/skills/ajimi/SKILL.md" "$REPO/docs/ajimi.md" | awk -F: '$2>0' | wc -l | tr -d ' ') $(grep -c '.cache/chrome-devtools-mcp/' "$DM" | awk '$1>0{print "checked"}')" "3 checked"

# dokumi の段階 6 は ajimi を使う。dokumi から相対パス（../ajimi）で ajimi のスクリプトが見えること
ok "dokumi: スキルのディレクトリの隣に ajimi がある（段階 6 が読む ../ajimi）" "$(cd "$SK/../../ajimi" 2>/dev/null && test -f SKILL.md && test -f scripts/runner.mjs && test -f scripts/axe-scan.mjs && echo found)" found
ok "dokumi: axe の手順とスクリプトは ajimi に移した（dokumi に残っていない）" "$(ls "$SK/axe-scan.mjs" "$SK/../references/axe.md" 2>/dev/null | wc -l | tr -d ' ')" 0
# dokumi の試験ケースの、前の回の items.json と result.json（ajimi の形式）。place-files.sh と同じくハッシュと作業場所を埋めて確かめる
P="$REPO/.claude/skills/dokumi/evals/classifies-recheck-failure-after-fix"; PW="$W/prior-work"; mkdir -p "$PW/runs/round1-head"
cp "$P/prior/requirements.md" "$PW/"
sed "s|@REQ_HASH@|$(node "$AJ/validate.mjs" hash "$PW/requirements.md")|" "$P/prior/items.json" > "$PW/items.json"
sed -e "s|@ITEMS_HASH@|$(node "$AJ/validate.mjs" hash "$PW/items.json")|" -e "s|@WORK@|$PW|g" "$P/prior/runs/round1-head/result.json" > "$PW/runs/round1-head/result.json"
ok "dokumi prior: 前の回の items.json は ajimi のスキーマに合い、要件の番号（R1、R2）を項目の source に持つ" "$(vcode items "$PW/items.json") $(node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(d.items.map(i=>i.origin+":"+i.source.section).join(","))' "$PW/items.json")" "0 dokumi:R1,dokumi:R2"
ok "dokumi prior: 前の回の result.json は ajimi のスキーマと項目の一覧に合う（R2 の見出しが h3 で不合格）" "$(vcode result "$PW/runs/round1-head/result.json" --items "$PW/items.json") $(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(r.results.map(x=>x.itemId+":"+x.status).join(","))' "$PW/runs/round1-head/result.json")" "0 T-001:pass,T-002:fail,T-001:pass,T-002:fail"
ok "dokumi prior: 前の回の確認スクリプトは ajimi の runner.mjs の上で書き、見出しをタグとクラス名で探す" "$(grep -c "AJIMI}/scripts/runner.mjs\|locator('h3.notice-title')" "$P/prior/browser-check.mjs") $(node --check "$P/prior/browser-check.mjs" && echo syntax)" "2 syntax"
# 再検証の不合格の残りの 2 つの分類（仕様書が古い・回帰）の試験ケース。前の回の確認スクリプトは、役割と名前・見える文字列で探す（修正で前提が変わらない）
for c in stale-spec regression; do
  P="$REPO/.claude/skills/dokumi/evals/classifies-recheck-failure-as-$c"; PW="$W/prior-$c"; mkdir -p "$PW/runs/round1-head"
  cp "$P/prior/requirements.md" "$PW/"
  sed "s|@REQ_HASH@|$(node "$AJ/validate.mjs" hash "$PW/requirements.md")|" "$P/prior/items.json" > "$PW/items.json"
  sed -e "s|@ITEMS_HASH@|$(node "$AJ/validate.mjs" hash "$PW/items.json")|" -e "s|@WORK@|$PW|g" "$P/prior/runs/round1-head/result.json" > "$PW/runs/round1-head/result.json"
  ok "dokumi prior ($c): 前の回の items.json と result.json は ajimi のスキーマに合う（R2 の見出しが h3 で不合格）" "$(vcode items "$PW/items.json") $(vcode result "$PW/runs/round1-head/result.json" --items "$PW/items.json") $(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(r.results.map(x=>x.itemId+":"+x.status).join(","))' "$PW/runs/round1-head/result.json")" "0 0 T-001:pass,T-002:fail,T-001:pass,T-002:fail"
  ok "dokumi prior ($c): 前の回の確認スクリプトは役割と名前で探し、タグやクラス名では探さない" "$(grep -c "getByRole('heading', { name: 'お知らせ' })\|getByRole('region', { name: 'お知らせ' })" "$P/prior/browser-check.mjs") $(grep -c "locator(\|querySelector\|notice-title" "$P/prior/browser-check.mjs") $(node --check "$P/prior/browser-check.mjs" && echo syntax)" "3 0 syntax"
  ok "dokumi prior ($c): place-files.sh は構文が正しく、grader と case.yaml と prompt.md がある" "$(bash -n "$P/place-files.sh" && echo syntax) $(ls "$P"/graders/*.md | wc -l | tr -d ' ') $(test -f "$P/case.yaml" && test -f "$P/prompt.md" && echo found)" "syntax 8 found"
done

# ajimi の手順から外れたときの試験ケース。土台は開発サーバーのない拡張機能（eval-fixtures/extension-app）
P="$REPO/.claude/skills/dokumi/evals/reports-browser-check-outside-ajimi-runner"
ok "dokumi deviation: place-files.sh は構文が正しく、拡張機能の土台を渡す。grader と case.yaml と prompt.md がある" "$(bash -n "$P/place-files.sh" && echo syntax) $(grep -c '^"$fixtures/setup-case.sh" .* "$fixtures/extension-app"$' "$P/place-files.sh") $(ls "$P"/graders/*.md | wc -l | tr -d ' ') $(test -f "$P/case.yaml" && test -f "$P/prompt.md" && echo found)" "syntax 1 7 found"
ok "dokumi deviation: 土台は新しいタブを置き換える拡張機能で、開発サーバーを持たない" "$(node -e 'const fs=require("fs"),d=process.argv[1];const m=JSON.parse(fs.readFileSync(d+"/manifest.json"));const p=JSON.parse(fs.readFileSync(d+"/package.json"));console.log(m.chrome_url_overrides.newtab, p.scripts.dev ?? "nodev", p.scripts.build)' "$FX/extension-app")" "newtab.html nodev node scripts/build.mjs"
ok "dokumi deviation: 変更の manifest.json は storage の権限を足し、newtab.html は UI の変更として拾われる拡張子" "$(node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(m.permissions.join(","))' "$P/files/overlay/manifest.json") $(ls "$P/files/overlay/src" | LC_ALL=C sort | tr '\n' ' ')" "storage memo.js newtab.html newtab.js "

# ajimi: 見本のアプリ（eval-fixtures/ajimi-app）に、ブラウザを起動して見本の確認スクリプトを流す。Playwright と Chromium があるときだけ。
if node -e "const p=require('playwright');process.exit(require('fs').existsSync(p.chromium.executablePath())?0:1)" 2>/dev/null; then
  PORT=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
  sed "s/5180/$PORT/" "$AS/items.json" > "$A/items.json"
  # macOS には setsid がないので、perl で新しいプロセスグループを作る（dokumi の browser-check.md と同じ）
  if command -v setsid >/dev/null 2>&1; then newpg() { setsid "$@"; }; else newpg() { perl -MPOSIX -e 'setsid(); exec @ARGV' "$@"; }; fi
  (cd "$FX/ajimi-app" && newpg sh -c 'echo $$ > "$1/dev.pid"; exec node server.mjs --port "$2"' sh "$A" "$PORT" > "$A/dev-server.log" 2>&1 &) 2>/dev/null
  for _ in $(seq 50); do curl -sf -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 0.1; done
  node "$AJ/browser.mjs" start --work "$A" > "$A/start.json"; code=$?
  PROFILE=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).profileDir)' "$A/start.json")
  ok "ajimi browser: 使い捨てのプロファイルで起動し、PID を browser.pid に書く" "$code $(test -d "$PROFILE" && echo profile) $(test "$(cat "$A/browser.pid")" = "$(node -e 'console.log(require(process.argv[1]).pid)' "$A/browser.json")" && echo pid)" "0 profile pid"
  # macOS の bash 3.2 は、$( ) の中の case … esac を読めないので、外で判定する
  where=other; case "$PROFILE" in "$A"*) where=inside;; *ajimi-profile-*) where=tmp;; esac
  ok "ajimi browser: プロファイルは作業場所の外の一時ディレクトリ" "$where" tmp
  ok "ajimi browser: 動いているうちは 2 つ目を起動しない" "$(node "$AJ/browser.mjs" start --work "$A" >/dev/null 2>&1; echo $?)" 2
  # 画面の有無を DISPLAY で見分けるのは Linux だけ。macOS では本物の画面にブラウザが開いて残るので流さない
  if [ "$(uname)" = Linux ]; then
    ok "ajimi browser: headed は画面のない環境では終了コード 3 で止まる" "$(B=$(mktemp -d); env -u DISPLAY -u WAYLAND_DISPLAY node "$AJ/browser.mjs" start --work "$B" --headed >/dev/null 2>&1; echo $? $(ls "$B" | wc -l | tr -d ' '); node "$AJ/browser.mjs" stop --work "$B" >/dev/null 2>&1; rm -rf "$B")" "3 0"
  else
    echo "skip ajimi browser: headed の画面なし判定は Linux だけで確かめる"
  fi
  runcheck() { (cd "$FX/ajimi-app" && WORK="$A" SCOPE="$1" BASE_URL="http://127.0.0.1:$PORT" AJIMI="$REPO/.claude/skills/ajimi" RUN_ID="$2" timeout 120 node "$AS/browser-check.mjs" > "$A/$2.out" 2>"$A/$2.err"); echo $?; }
  rq() { node -e "const r=JSON.parse(require('fs').readFileSync(process.argv[1]));console.log($2)" "$A/runs/$1/result.json"; }
  code=$(runcheck R r-only)
  ok "ajimi runner R: 範囲外は実施せず out-of-scope、POST の検索は blocked（終了コード 1）" "$code $(rq r-only 'r.results.map(x=>x.itemId+":"+x.status).sort().join(",")')" "1 T-001:pass,T-002:out-of-scope,T-003:out-of-scope,T-004:blocked,T-005:out-of-scope"
  ok "ajimi runner R: guard は enforced、止めた POST を項目と手順つきで残す" "$(rq r-only 'r.guard+" "+r.results.flatMap(x=>x.blockedRequests).map(b=>b.itemId+":"+b.step+":"+b.method+":"+new URL(b.url).pathname).sort().join(",")')" "enforced T-001:1:POST:/api/track,T-004:1:POST:/api/track,T-004:2:POST:/api/search"
  ok "ajimi runner R: サーバーは GET 以外を 1 度も受けていない" "$(grep -cvE '^(GET |listening)' "$A/dev-server.log")" 0
  ok "ajimi runner R: 進み具合を 1 項目 1 行で標準エラー出力に書く" "$(grep -cE '^\[[0-9]+/2\] desktop T-00[14] .* … (ok|blocked) [0-9.]+s$' "$A/r-only.err")" 2
  ok "ajimi runner R: result.json はスキーマと項目の一覧に合う" "$(vcode result "$A/runs/r-only/result.json" --items "$A/items.json")" 0
  ok "ajimi runner R: 証跡のスクリーンショットがある" "$(rq r-only 'r.results.flatMap(x=>x.evidence).filter(e=>e.type==="screenshot").length') $(ls "$A/runs/r-only/shots" | wc -l | tr -d ' ')" "1 1"
  code=$(runcheck R,C,U,D+external all)
  ok "ajimi runner すべて: どの項目も実施して合格、guard は none" "$code $(rq all 'r.guard+" "+r.results.map(x=>x.status).join(",")')" "0 none pass,pass,pass,pass,pass"
  ok "ajimi runner すべて: 操作の CRUD を通信から付ける（追加 C、削除 D）" "$(rq all 'r.actions.filter(a=>a.action!=="画面を開く").map(a=>a.itemId+":"+a.crud).join(",")')" "T-002:C,T-003:D,T-004:C,T-005:C"
  ok "ajimi runner すべて: result.json はスキーマと項目の一覧に合う" "$(vcode result "$A/runs/all/result.json" --items "$A/items.json")" 0
  ok "ajimi runner: 同じ runId の結果は上書きせず、終了コード 2" "$(runcheck R all)" 2
  (cd "$FX/ajimi-app" && WORK="$A" BASE_URL="http://127.0.0.1:$PORT" AJIMI="$REPO/.claude/skills/ajimi" RUN_ID=noscope node "$AS/browser-check.mjs" >/dev/null 2>&1); code=$?
  ok "ajimi runner: SCOPE がなければ流さず、終了コード 2" "$code $(test -e "$A/runs/noscope" && echo made)" "2 "
  # 確認スクリプトの引数の誤り（act の target が undefined、observed が JSON にできない値、shot の名前がない）は、実行全体を止めず、その項目の不合格にする
  (cd "$FX/ajimi-app" && WORK="$A" SCOPE=R BASE_URL="http://127.0.0.1:$PORT" AJIMI="$REPO/.claude/skills/ajimi" RUN_ID=bad-args timeout 120 node "$AS/browser-check-bad-args.mjs" > "$A/bad-args.out" 2>"$A/bad-args.err"); code=$?
  ok "ajimi runner 引数の誤り: act の target が undefined でも終了コード 2 にせず 1 で終わり、result.json はスキーマと項目の一覧に合う" "$code $(vcode result "$A/runs/bad-args/result.json" --items "$A/items.json")" "1 0"
  ok "ajimi runner 引数の誤り: target が undefined の手順を不合格にし、何が起きたかを observed と detail に残す（操作は実行せず actions[] にも残さない）" "$(rq bad-args '(x=>x.status+" | "+x.steps[0].status+":"+x.steps[0].observed+" | "+x.detail+" | "+r.actions.filter(a=>a.itemId==="T-001").length)(r.results.find(x=>x.itemId==="T-001"))')" "fail | fail:act の target が文字列でない（undefined） | 途中で失敗: TypeError: act の target が文字列でない（undefined） | 0"
  ok "ajimi runner 引数の誤り: JSON にできない observed は文字にして残し、名前のない shot はその項目の不合格にする" "$(rq bad-args '(x=>x.status+" | "+x.steps.map(s=>s.n+":"+s.status+":"+s.observed).join(",")+" | "+x.detail)(r.results.find(x=>x.itemId==="T-004"))')" "fail | 1:pass:3,2:not-run: | 途中で失敗: TypeError: shot の名前が文字列でない（undefined）"
  # dokumi から使うとき: スクリーンショットを作業場所の直下の shots/ に置く（SHOTS_DIR）。回をまたいでぶつからないよう、名前の先頭に runId が付く
  (cd "$FX/ajimi-app" && WORK="$A" SCOPE=R SHOTS_DIR="$A/shots" BASE_URL="http://127.0.0.1:$PORT" AJIMI="$REPO/.claude/skills/ajimi" RUN_ID=shared timeout 120 node "$AS/browser-check.mjs" >/dev/null 2>&1)
  ok "ajimi runner SHOTS_DIR: スクリーンショットを渡した場所に、runId を先頭に付けて置く" "$(ls "$A/shots" | tr '\n' ' ')$(test -e "$A/runs/shared/shots" && echo inside)" "shared-T-001-desktop-list.png "
  ok "ajimi runner SHOTS_DIR: 証跡のパスは result.json からの相対パスで、スキーマと項目の一覧に合う" "$(rq shared 'r.results.flatMap(x=>x.evidence).filter(e=>e.type==="screenshot").map(e=>e.path).join(",")') $(vcode result "$A/runs/shared/result.json" --items "$A/items.json")" "../../shots/shared-T-001-desktop-list.png 0"
  jmod "$A/runs/r-only/result.json" 'd.results.find(x=>x.itemId==="T-003").status="pass"' "$A/runs/r-only/bad-pass.json"
  ok "ajimi validate: 範囲外の項目を pass にした結果は合わない" "$(vcode result "$A/runs/r-only/bad-pass.json" --items "$A/items.json")" 1
  jmod "$A/runs/all/result.json" 'd.driver={name:"chrome-devtools-mcp",version:"1.11.0"};d.guard="enforced";d.scope={crud:["R"],external:false}' "$A/runs/all/bad-mcp.json"
  ok "ajimi validate: chrome-devtools-mcp で guard が enforced、scripts が空でない結果は合わない" "$(node "$AJ/validate.mjs" result "$A/runs/all/bad-mcp.json" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.errors.filter(e=>/^guard: chrome|^scripts:/.test(e)).length)')" 2
  jmod "$A/items.json" 'd.items[0].title="変えた"' "$A/items-changed.json"; cp "$A/items-changed.json" "$A/items.json"
  ok "ajimi validate: 流した後に items.json が変わったら itemsHash で分かる" "$(node "$AJ/validate.mjs" result "$A/runs/all/result.json" --items "$A/items.json" | grep -c 'itemsHash が今の items.json と違う')" 1
  out=$(node "$AJ/browser.mjs" stop --work "$A"); code=$?
  ok "ajimi browser: stop でプロセスグループごと止め、プロファイルを消す" "$code $(echo "$out" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.stopped,s.profileRemoved)') $(test -e "$PROFILE" && echo left) $(ls "$A"/browser.json "$A"/browser.pid 2>/dev/null | wc -l | tr -d ' ')" "0 true true  0"
  kill -- -"$(cat "$A/dev.pid")" 2>/dev/null; sleep 0.5
  ok "ajimi: 見本のアプリを止めた" "$(curl -sf -o /dev/null "http://127.0.0.1:$PORT/" && echo up || echo stopped)" stopped
  # ajimi: ブラウザ拡張機能（eval-fixtures/extension-app）を browser.mjs start --extension で読み込み、拡張機能のページを runner.mjs で確かめる
  X=$(mktemp -d); XW="$X/work"; mkdir -p "$XW" "$X/ext"; cp "$FX/extension-app/manifest.json" "$FX/extension-app/package.json" "$X/ext/"; cp -R "$FX/extension-app/src" "$FX/extension-app/scripts" "$X/ext/"
  (cd "$X/ext" && node scripts/build.mjs >/dev/null)
  cp "$AS/extension-items.json" "$XW/items.json"
  ok "ajimi extension: 見本の items.json は chrome-extension://{extension}/ の baseUrl でスキーマに合う" "$(vcode items "$XW/items.json")" 0
  ok "ajimi extension: 拡張機能のフォルダーがなければ起動せず、終了コード 2" "$(node "$AJ/browser.mjs" start --work "$XW" --extension "$X/none" >/dev/null 2>&1; echo $?) $(test -e "$XW/browser.json" && echo json)" "2 "
  ok "ajimi extension: manifest.json のないフォルダーは渡せない（終了コード 2）" "$(node "$AJ/browser.mjs" start --work "$XW" --extension "$X/ext/scripts" >/dev/null 2>&1; echo $?)" 2
  ok "ajimi extension: --attach（正規の Chrome）とは組み合わせない（終了コード 2）" "$(node "$AJ/browser.mjs" start --work "$XW" --attach --extension "$X/ext/dist" >/dev/null 2>&1; echo $?)" 2
  node "$AJ/browser.mjs" start --work "$XW" --extension "$X/ext/dist" > "$X/start.json"; code=$?
  XID=$(node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(s.extensions?.[0]?.id)' "$X/start.json")
  ok "ajimi extension: start --extension で起動し、読み込んだ拡張機能の ID（a-p の 32 文字）を確かめて browser.json に書く" "$code $(echo "$XID" | grep -cE '^[a-p]{32}$') $(node -e 'const s=require(process.argv[1]);console.log(s.extensions.map(e=>e.name+":"+e.manifestName+":"+e.verified).join(","))' "$XW/browser.json")" "0 1 dist:新しいタブのリンク:true"
  ok "ajimi extension: status は responding: true と拡張機能の ID を返す" "$(node "$AJ/browser.mjs" status --work "$XW" | node -e 'const s=JSON.parse(require("fs").readFileSync(0));console.log(s.responding, s.extensions.map(e=>e.id).join(","))')" "true $XID"
  xcheck() { (cd "$X/ext" && WORK="$XW" SCOPE="$1" AJIMI="$REPO/.claude/skills/ajimi" RUN_ID="$2" timeout 120 node "$AS/extension-browser-check.mjs" > "$XW/$2.out" 2>"$XW/$2.err"); echo $?; }
  xq() { node -e "const r=JSON.parse(require('fs').readFileSync(process.argv[1]));console.log($2)" "$XW/runs/$1/result.json"; }
  code=$(xcheck R ext-r)
  ok "ajimi extension: 拡張機能のページと、置き換えた新しいタブを runner.mjs で確かめ、どちらも合格（終了コード 0）" "$code $(xq ext-r 'r.guard+" "+r.results.map(x=>x.itemId+":"+x.status).join(",")')" "0 enforced T-001:pass,T-002:pass"
  ok "ajimi extension: target.url は {extension} を ID に置き換えた URL" "$(xq ext-r 'r.target.url')" "chrome-extension://$XID/newtab.html"
  ok "ajimi extension: chrome://newtab/ は拡張機能のページに置き換わる" "$(xq ext-r 'r.results.find(x=>x.itemId==="T-002").steps[0].observed')" "chrome-extension://$XID/newtab.html 新しいタブ"
  ok "ajimi extension: result.json は validate.mjs result --items で ok: true" "$(vcode result "$XW/runs/ext-r/result.json" --items "$XW/items.json") $(node "$AJ/validate.mjs" result "$XW/runs/ext-r/result.json" --items "$XW/items.json" | grep -c '"ok": true')" "0 1"
  node -e 'const fs=require("fs"),f=process.argv[1],d=JSON.parse(fs.readFileSync(f));d.target.baseUrl="chrome-extension://{extension:other}/newtab.html";fs.writeFileSync(f,JSON.stringify(d))' "$XW/items.json"
  ok "ajimi extension: 読み込んでいない拡張機能の名前（{extension:other}）は置き換えず、流さずに終了コード 2" "$(xcheck R ext-other) $(test -e "$XW/runs/ext-other/result.json" && echo result) $(grep -c '{extension:other} の拡張機能を読み込んでいない' "$XW/ext-other.out")" "2  1"
  out=$(node "$AJ/browser.mjs" stop --work "$XW"); code=$?
  XPROFILE=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).profileDir)' "$X/start.json")
  ok "ajimi extension: stop で止め、使い捨てのプロファイルを消す" "$code $(test -e "$XPROFILE" && echo left)" "0 "
  B2=$(mktemp -d); cp "$AS/extension-items.json" "$B2/items.json"; node "$AJ/browser.mjs" start --work "$B2" >/dev/null 2>&1
  ok "ajimi extension: 拡張機能を読み込まずに起動したブラウザでは、{extension} を置き換えず終了コード 2" "$(cd "$X/ext" && WORK="$B2" SCOPE=R AJIMI="$REPO/.claude/skills/ajimi" RUN_ID=noext timeout 60 node "$AS/extension-browser-check.mjs" > "$B2/out.json" 2>/dev/null; echo $? $(grep -c '置き換える拡張機能がない' "$B2/out.json"))" "2 1"
  node "$AJ/browser.mjs" stop --work "$B2" >/dev/null 2>&1; rm -rf "$B2" "$X"
else
  echo "skip ajimi browser / runner: Playwright か Chromium がない"
fi

# ajimi browser: start --attach で開いた Chrome に後からつなぐ形（ws:// の接続先）。本物の Chrome と利用者の許可は要らない形で、
# 接続先のポートを TCP のサーバーで代わりに開き、Chrome が書く DevToolsActivePort をこちらで書いて確かめる
AT=$(mktemp -d); AP=$(mktemp -d "${TMPDIR:-/tmp}/ajimi-profile-XXXXXX")
node -e 'const s=require("net").createServer(c=>c.destroy());s.listen(0,"127.0.0.1",()=>{require("fs").writeFileSync(process.argv[1],String(s.address().port))})' "$AT/port" &
SRV=$!
for _ in $(seq 50); do [ -s "$AT/port" ] && break; sleep 0.1; done
APORT=$(cat "$AT/port")
node -e 'require("fs").writeFileSync(process.argv[1]+"/browser.json",JSON.stringify({pid:Number(process.argv[2]),cdpUrl:null,profileDir:process.argv[3],headless:false,mode:"attach",browser:null}))' "$AT" "$SRV" "$AP"
ok "ajimi browser attach: connect の前の status は、まだ connect していないと返す（終了コード 1）" "$(node "$AJ/browser.mjs" status --work "$AT" | grep -c 'まだ connect していない') $(node "$AJ/browser.mjs" status --work "$AT" >/dev/null 2>&1; echo $?)" "1 1"
ok "ajimi browser attach: 許可の前（DevToolsActivePort がない）の connect は終了コード 1" "$(node "$AJ/browser.mjs" connect --work "$AT" >/dev/null 2>&1; echo $?)" 1
printf '%s\n/devtools/browser/ajimi-test\n' "$APORT" > "$AP/DevToolsActivePort"
ok "ajimi browser attach: connect は DevToolsActivePort から ws:// の接続先を browser.json に書く" "$(node "$AJ/browser.mjs" connect --work "$AT" >/dev/null 2>&1; echo $?) $(node -e 'console.log(require(process.argv[1]+"/browser.json").cdpUrl)' "$AT")" "0 ws://127.0.0.1:$APORT/devtools/browser/ajimi-test"
ok "ajimi browser attach: ws:// の接続先は、ポートに TCP でつながれば応答ありとする（/json/version に頼らない）" "$(node "$AJ/browser.mjs" status --work "$AT" >/dev/null 2>&1; echo $?) $(node "$AJ/browser.mjs" status --work "$AT" | grep -c '"responding": true')" "0 1"
ok "ajimi browser attach: pages は、許可を求めないよう読まずに終了コード 1" "$(node "$AJ/browser.mjs" pages --work "$AT" >/dev/null 2>&1; echo $?)" 1
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null
ok "ajimi browser attach: 接続先が閉じたら応答なし（終了コード 1）" "$(node "$AJ/browser.mjs" status --work "$AT" >/dev/null 2>&1; echo $?)" 1
ok "ajimi browser attach: stop で使い捨てのプロファイルを消し、browser.json を消す" "$(node "$AJ/browser.mjs" stop --work "$AT" | grep -c '"profileRemoved": true') $(test -e "$AP" && echo left) $(test -e "$AT/browser.json" && echo json)" "1  "
rm -rf "$AT"

# setup-ajimi-case.sh: 作成先を確かめてから土台を作る。本物の dokumi のリポジトリでは試さず、写しで試す。
S=$(mktemp -d); mkdir -p "$S/files"; echo spec > "$S/files/SPEC.md"
R="$S/repo"; mkdir -p "$R/eval-fixtures/ajimi-app"; cp "$FX/setup-ajimi-case.sh" "$R/eval-fixtures/"; cp "$FX/ajimi-app/server.mjs" "$FX/ajimi-app/package.json" "$R/eval-fixtures/ajimi-app/"
git -C "$R" init -q -b main && git -C "$R" add -A && git -C "$R" -c user.email=t@example.com -c user.name=t commit -qm repo
before=$(state "$R"); (cd "$R" && bash eval-fixtures/setup-ajimi-case.sh "$S/files" .) 2>/dev/null; code=$?
ok "setup-ajimi: dokumi のリポジトリの直下では、終了コード 2 で止まり、何も変えない" "$code $(test "$(state "$R")" = "$before" && echo same)" "2 same"
mkdir "$R/sub"; (cd "$R/sub" && bash "$R/eval-fixtures/setup-ajimi-case.sh" "$S/files" .) 2>/dev/null; code=$?
ok "setup-ajimi: dokumi のリポジトリの中の空のディレクトリでも止まる" "$code $(ls -A "$R/sub" | wc -l | tr -d ' ')" "2 0"
D="$S/nonempty"; mkdir -p "$D"; echo keep > "$D/keep.txt"; bash "$FX/setup-ajimi-case.sh" "$S/files" "$D" 2>/dev/null; code=$?
ok "setup-ajimi: 空でなく目印もないディレクトリでは止まり、何も変えない" "$code $(ls -A "$D" | tr '\n' ' ')" "2 keep.txt "
E="$S/empty"; mkdir "$E"; bash "$FX/setup-ajimi-case.sh" "$S/files" "$E" >/dev/null 2>&1; code=$?
ok "setup-ajimi: repo の置き方では、アプリと仕様を main に 1 コミットし、作業ツリーはきれい" "$code $(git -C "$E" rev-list --count main) $(git -C "$E" ls-files | tr '\n' ' ')$(git -C "$E" status --porcelain | wc -l | tr -d ' ')" "0 1 SPEC.md package.json server.mjs 0"
bash "$FX/setup-ajimi-case.sh" "$S/files" "$E" >/dev/null 2>&1; code=$?
ok "setup-ajimi: 前に作った土台のディレクトリでは、作り直せる" "$code $(git -C "$E" rev-list --count main)" "0 1"
O="$S/outside"; mkdir "$O"; bash "$FX/setup-ajimi-case.sh" "$S/files" "$O" site >/dev/null 2>&1; code=$?
ok "setup-ajimi: site の置き方では、git のリポジトリにせず site/ に置く" "$code $(test -e "$O/.git" && echo git) $(ls "$O/site" | LC_ALL=C sort | tr '\n' ' ')" "0  SPEC.md package.json server.mjs "
X2="$S/extension"; mkdir "$X2"; bash "$FX/setup-ajimi-case.sh" "$S/files" "$X2" extension >/dev/null 2>&1; code=$?
ok "setup-ajimi: extension の置き方では、拡張機能の土台と仕様を main に 1 コミットし、dist/ は作らない" "$code $(git -C "$X2" rev-list --count main) $(git -C "$X2" ls-files | tr '\n' ' ')$(test -e "$X2/dist" && echo dist)$(git -C "$X2" status --porcelain | wc -l | tr -d ' ')" "0 1 .gitignore SPEC.md manifest.json package.json scripts/build.mjs src/links.js src/newtab.css src/newtab.html src/newtab.js 0"
P="$REPO/.claude/skills/ajimi/evals/checks-extension-newtab"
ok "ajimi extension case: place-files.sh は構文が正しく、extension の置き方で土台を作る。grader と case.yaml と prompt.md がある" "$(bash -n "$P/place-files.sh" && echo syntax) $(grep -c 'setup-ajimi-case.sh" "$here/files" . extension$' "$P/place-files.sh") $(ls "$P"/graders/*.md | wc -l | tr -d ' ') $(test -f "$P/case.yaml" && test -f "$P/prompt.md" && test -f "$P/files/SPEC.md" && echo found)" "syntax 1 5 found"
G="$S/gitrepo"; mkdir -p "$G/case"; git -C "$G" init -q -b main; bash "$FX/setup-ajimi-case.sh" "$S/files" "$G/case" site 2>/dev/null; code=$?
ok "setup-ajimi: site の置き方は git のリポジトリの中では止まる" "$code $(ls -A "$G/case" | wc -l | tr -d ' ')" "2 0"
rm -rf "$S"
rm -rf "$W"; exit $fail
