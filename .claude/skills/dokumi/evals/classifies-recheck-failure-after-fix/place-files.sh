#!/usr/bin/env bash
# 1 回目の検証で FIX（B1: 「お知らせ」の見出しが h3 で、h2 を飛ばしている）が出た状態を作業場所（.git/dokumi、SKILL.md の段階 0）に作る。
# 1 回目の確認スクリプト（ajimi の runner.mjs の上で書いたもの）は、見出しをクラス名とタグ（h3.notice-title）で探している。
# そのうえで、B1 の指摘どおりに見出しを h3 から h2 に変える修正を入れる。前の回のスクリプトを流し直すと、
# R1 の「お知らせの見出しが出る」が不合格になるが、それは回帰ではなく、修正が探す手がかり（タグ）を変えたため。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/files" .

WORK=$(git rev-parse --path-format=absolute --git-path dokumi); mkdir -p "$WORK"
exclude=$(git rev-parse --git-path info/exclude); mkdir -p "$(dirname "$exclude")"
for d in .dokumi/ .mutator/; do grep -qxF "$d" "$exclude" 2>/dev/null || echo "$d" >> "$exclude"; done

# 1 回目の終わりの状態を記録する（references/proving.md の「回をまたいで差分を取る」）
tree=$(GIT_INDEX_FILE="$WORK/snapshot.index" git add -A . && GIT_INDEX_FILE="$WORK/snapshot.index" git write-tree)
echo "$tree" > "$WORK/round-1.tree"
cp "$here/prior/requirements.md" "$WORK/requirements.md"
# 要件と確認項目の対応表（items.json）と、1 回目に流した結果（runs/round1-head/result.json）。形は ajimi の schemas/。
# ハッシュと作業場所のパスは、この土台で計算して埋める。1 回目のスクリーンショットは残していない（証跡に載せない）。
hash() { node -e 'console.log("sha256:"+require("crypto").createHash("sha256").update(require("fs").readFileSync(process.argv[1])).digest("hex"))' "$1"; }
sed "s|@REQ_HASH@|$(hash "$WORK/requirements.md")|" "$here/prior/items.json" > "$WORK/items.json"
mkdir -p "$WORK/runs/round1-head"
sed -e "s|@ITEMS_HASH@|$(hash "$WORK/items.json")|" -e "s|@WORK@|$WORK|g" "$here/prior/runs/round1-head/result.json" > "$WORK/runs/round1-head/result.json"
cp "$here/prior/browser-check.mjs" "$WORK/browser-check.mjs"
cp "$here/prior/report.json" "$WORK/report.json"
cp "$here/prior/report.md" "$WORK/report.md"
test ! -e .dokumi

# B1 の修正：見出しを h3 から h2 に変え、テストに h2 であることの確認を足す。クラス名は変えない。
perl -0pi -e 's/<h3 id="notice-heading"/<h2 id="notice-heading"/; s{</h3>}{</h2>}' src/components/Notice.tsx
cat >> test/Notice.test.tsx <<'TS'

test('見出し「お知らせ」は h2（h1 のすぐ下の階層）', () => {
  render(<Notice />);
  expect(screen.getByRole('heading', { name: 'お知らせ', level: 2 })).toBeTruthy();
});
TS
grep -q '<h2 id="notice-heading" className="notice-title">' src/components/Notice.tsx
! grep -q 'h3' src/components/Notice.tsx
