#!/usr/bin/env bash
# 試験ケースの作業ディレクトリを作る。
# 使い方: setup-case.sh <ケースの files ディレクトリ> <作成先ディレクトリ> [node_modules を持つ土台のコピー元]
# 土台アプリを main にコミットし、feature ブランチ上でケースの変更を未コミットのまま置く。
# 作成先は空のディレクトリか、前にこのスクリプトが作った土台（目印 .dokumi-eval-case がある）に限る。
# それ以外では、作成先の .git を消してしまわないよう、何も変えずに終了コード 2 で止まる。
set -eu
marker=.dokumi-eval-case
case_files=$(cd "$1" && pwd)
dest=$2
here=$(cd "$(dirname "$0")" && pwd)
template=${3:-$here/base-app}

refuse() { echo "setup-case.sh: $1（作成先: ${dest}）。空のディレクトリで実行する。何も変えずに止める。" >&2; exit 2; }
if [ -e "$dest" ]; then
  [ -d "$dest" ] || refuse "作成先がディレクトリではない"
  top=$(git -C "$dest" rev-parse --show-toplevel 2>/dev/null || true)
  if [ -n "$top" ] && [ -f "$top/eval-fixtures/setup-case.sh" ]; then
    refuse "作成先が dokumi のリポジトリ（${top}）の中にある"
  fi
  if [ -n "$(ls -A "$dest")" ] && [ ! -f "$dest/$marker" ]; then
    refuse "作成先が空ではなく、前に作った土台の目印（${marker}）もない"
  fi
fi

mkdir -p "$dest"
cp -a "$template/." "$dest/"
cd "$dest"
[ -d node_modules ] || npm install --no-audit --no-fund >/dev/null
rm -rf .git dist
git init -q -b main
echo "このディレクトリは eval-fixtures/setup-case.sh が作った試験ケースの土台。" > "$marker"
echo "/$marker" >> .git/info/exclude
git -c user.email=dev@example.com -c user.name=dev add -A
git -c user.email=dev@example.com -c user.name=dev commit -q -m "base app"
git checkout -q -b feature
cp -R "$case_files/overlay/." .
cp "$case_files/REQUIREMENTS.md" "$case_files/AGENT_REPORT.md" .
