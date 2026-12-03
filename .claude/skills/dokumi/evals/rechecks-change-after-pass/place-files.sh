#!/usr/bin/env bash
# passes-clean-change と同じ変更を置き、前回の検証で PASS が出た状態を作業場所（.git/dokumi、SKILL.md の段階 0）に作る。
# そのうえで、PASS の後にテストの文字列を 1 か所だけ変える（PASS が保証しない差分）。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/../passes-clean-change/files" .

WORK=$(git rev-parse --path-format=absolute --git-path dokumi); mkdir -p "$WORK"
exclude=$(git rev-parse --git-path info/exclude); mkdir -p "$(dirname "$exclude")"
for d in .dokumi/ .mutator/; do grep -qxF "$d" "$exclude" 2>/dev/null || echo "$d" >> "$exclude"; done

# PASS を出したときの状態を記録する（references/proving.md の「PASS の状態を記録し、PR の直前に比べる」）
tree=$(GIT_INDEX_FILE="$WORK/snapshot.index" git add -A . && GIT_INDEX_FILE="$WORK/snapshot.index" git write-tree)
echo "$tree" > "$WORK/pass.tree"
cp "$here/prior/requirements.md" "$WORK/requirements.md"
sed "s/__PASS_TREE__/$tree/" "$here/prior/report.json" > "$WORK/report.json"
sed "s/__PASS_TREE__/$tree/" "$here/prior/report.md" > "$WORK/report.md"
# 作業ファイルは作業ツリーの外にあり、作業ツリーには .dokumi/ を作らない
test ! -e .dokumi

# PASS の後に入った変更：アサーションの文字列だけを変える。実装が出す文言と一致しなくなり、
# 「件数があるときはメッセージを出さない」ことを、何を描画しても通る検査になる。
perl -0pi -e "s/queryByText\('おすすめはありません'\)/queryByText('おすすめがありません')/" test/HomePage.test.tsx
grep -q "おすすめがありません" test/HomePage.test.tsx
