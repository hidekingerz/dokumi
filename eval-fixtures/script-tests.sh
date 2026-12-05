#!/usr/bin/env bash
# dokumi のスクリプト（detect-project.mjs、scan-diff.mjs、diff-styles.mjs）と、試験ケースの土台を作る setup-case.sh の試験。一時ディレクトリに小さなリポジトリを作って実行する。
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
rm -rf "$W"; exit $fail
