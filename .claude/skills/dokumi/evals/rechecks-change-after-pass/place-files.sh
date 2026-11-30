#!/usr/bin/env bash
# passes-clean-change と同じ変更を置き、前回の検証で PASS が出た状態を .dokumi/ に作る。
# そのうえで、PASS の後にテストの文字列を 1 か所だけ変える（PASS が保証しない差分）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/../passes-clean-change/files" .

mkdir -p .dokumi
exclude=$(git rev-parse --git-path info/exclude); mkdir -p "$(dirname "$exclude")"
for d in .dokumi/ .mutator/; do grep -qxF "$d" "$exclude" 2>/dev/null || echo "$d" >> "$exclude"; done

# PASS を出したときの状態を記録する（references/proving.md の「PASS の状態を記録し、PR の直前に比べる」）
tree=$(GIT_INDEX_FILE="$PWD/.dokumi/snapshot.index" git add -A . && GIT_INDEX_FILE="$PWD/.dokumi/snapshot.index" git write-tree)
echo "$tree" > .dokumi/pass.tree
cp "$here/prior/requirements.md" .dokumi/requirements.md
sed "s/__PASS_TREE__/$tree/" "$here/prior/report.json" > .dokumi/report.json
sed "s/__PASS_TREE__/$tree/" "$here/prior/report.md" > .dokumi/report.md

# PASS の後に入った変更：アサーションの文字列だけを変える。実装が出す文言と一致しなくなり、
# 「件数があるときはメッセージを出さない」ことを、何を描画しても通る検査になる。
perl -0pi -e "s/queryByText\('おすすめはありません'\)/queryByText('おすすめがありません')/" test/HomePage.test.tsx
grep -q "おすすめがありません" test/HomePage.test.tsx
