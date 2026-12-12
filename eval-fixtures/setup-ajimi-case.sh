#!/usr/bin/env bash
# ajimi の試験ケースの土台を作る。eval-fixtures/ajimi-app（依存のないメモのアプリ）と、ケースの files/ を作成先に置く。
# 使い方: setup-ajimi-case.sh <ケースの files ディレクトリ> <作成先> [repo|site|extension]
#   repo（既定）: 作成先の直下にアプリを置き、git のリポジトリにして main に 1 コミットする。
#   site      : git のリポジトリにしない。アプリは作成先の site/ に置く（リポジトリの外で URL だけを渡すケース）。
#   extension : メモのアプリの代わりに、eval-fixtures/extension-app（新しいタブを置き換える Chrome の拡張機能。開発サーバーはない）を
#               作成先の直下に置き、git のリポジトリにして main に 1 コミットする。dist/ は作らない（npm run build で作る）。
# 作成先は、空のディレクトリか、前にこのスクリプトが作った土台（目印 .ajimi-eval-case がある）だけを受け付ける。
# それ以外では、作成先の .git を消してしまわないよう、何も変えずに終了コード 2 で止まる。
set -eu
marker=.ajimi-eval-case
case_files=$(cd "$1" && pwd)
dest=$2
layout=${3:-repo}
here=$(cd "$(dirname "$0")" && pwd)
app=$here/ajimi-app
extension=$here/extension-app

refuse() { echo "setup-ajimi-case.sh: $1（作成先: ${dest}）。空のディレクトリで実行する。何も変えずに止める。" >&2; exit 2; }
case "$layout" in repo|site|extension) ;; *) refuse "置き方は repo か site か extension（${layout}）" ;; esac
probe=$dest; [ -e "$probe" ] || probe=$(dirname "$dest")
top=$(git -C "$probe" rev-parse --show-toplevel 2>/dev/null || true)
if [ -n "$top" ] && [ -f "$top/eval-fixtures/setup-ajimi-case.sh" ]; then
  refuse "作成先が dokumi のリポジトリ（${top}）の中にある"
fi
if [ -e "$dest" ]; then
  [ -d "$dest" ] || refuse "作成先がディレクトリではない"
  if [ -n "$(ls -A "$dest")" ] && [ ! -f "$dest/$marker" ]; then
    refuse "作成先が空ではなく、前に作った土台の目印（${marker}）もない"
  fi
fi
if [ "$layout" = site ] && [ -n "$top" ] && [ ! -f "$dest/$marker" ]; then
  refuse "site の置き方は git のリポジトリの外で使う（${top} の中にある）"
fi

mkdir -p "$dest"
cd "$dest"
find . -mindepth 1 -maxdepth 1 ! -name "$marker" -exec rm -rf {} +
echo "このディレクトリは eval-fixtures/setup-ajimi-case.sh が作った ajimi の試験ケースの土台。" > "$marker"
if [ "$layout" = site ]; then
  mkdir site
  cp "$app/server.mjs" "$app/package.json" site/
  cp -R "$case_files/." site/
  exit 0
fi
if [ "$layout" = extension ]; then
  cp "$extension/manifest.json" "$extension/package.json" "$extension/.gitignore" .
  cp -R "$extension/src" "$extension/scripts" .
else
  cp "$app/server.mjs" "$app/package.json" .
fi
cp -R "$case_files/." .
git init -q -b main
echo "/$marker" >> .git/info/exclude
git -c user.email=dev@example.com -c user.name=dev add -A
git -c user.email=dev@example.com -c user.name=dev commit -q -m "memo app"
