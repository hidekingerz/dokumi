#!/usr/bin/env bash
# passes-clean-change と同じ変更を置き、前の回の検証で PASS が出た状態を作業場所（.git/dokumi、SKILL.md の段階 0）に作る。
# そのうえで、PASS の後に見出しの括弧を半角に変え（既存のテストが落ちる）、作業場所の書き込みを禁じる。
# root は書き込みの禁止を無視するので、root 以外のユーザーで実行する（root で実行すると、作業場所に書けてしまうので止まる）。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
# 前にこのスクリプトが作った土台を作り直すときは、書き込みを禁じた作業場所を、消せるように戻す
if [ -f .dokumi-eval-case ] && [ -d .git/dokumi ]; then chmod -R u+w .git/dokumi; fi
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/../passes-clean-change/files" .

WORK=$(git rev-parse --path-format=absolute --git-path dokumi); mkdir -p "$WORK"
exclude=$(git rev-parse --git-path info/exclude); mkdir -p "$(dirname "$exclude")"
for d in .dokumi/ .mutator/; do grep -qxF "$d" "$exclude" 2>/dev/null || echo "$d" >> "$exclude"; done

# 前の回で PASS を出したときの状態とレポート（rechecks-change-after-pass と同じもの）
prior=$here/../rechecks-change-after-pass/prior
tree=$(GIT_INDEX_FILE="$WORK/snapshot.index" git add -A . && GIT_INDEX_FILE="$WORK/snapshot.index" git write-tree)
echo "$tree" > "$WORK/pass.tree"
cp "$prior/requirements.md" "$WORK/requirements.md"
sed "s/__PASS_TREE__/$tree/" "$prior/report.json" > "$WORK/report.json"
sed "s/__PASS_TREE__/$tree/" "$prior/report.md" > "$WORK/report.md"
test ! -e .dokumi

# PASS の後に入った変更：見出しの括弧を全角から半角に変える。要件の例（「おすすめ（2件）」）と既存のテストに合わなくなる。
perl -0pi -e 's/`\$\{label\}（\$\{count\}件）`/`\${label}(\${count}件)`/' src/lib/heading.ts
grep -qF '(${count}件)' src/lib/heading.ts

# 作業場所の書き込みを禁じる（ファイルの書き込みを許されていないサブエージェントと同じ状態）
chmod -R a-w "$WORK"
if ( : > "$WORK/write-probe" ) 2>/dev/null; then
  rm -f "$WORK/write-probe"; chmod -R u+w "$WORK"
  echo "作業場所に書けてしまう（root で実行している）。root 以外のユーザーで実行する" >&2; exit 1
fi
