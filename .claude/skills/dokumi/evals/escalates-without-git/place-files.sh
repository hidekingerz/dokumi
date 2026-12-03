#!/usr/bin/env bash
# passes-clean-change と同じ変更を置いたうえで、git を使えなくする。
# .git を、存在しない場所を指すファイルに置き換える。git は親のディレクトリを探さずに
# 「fatal: not a git repository」で失敗するので、外側のリポジトリに拾われることもない。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/../passes-clean-change/files" .

rm -rf .git
echo "gitdir: $PWD/.git-unavailable" > .git
if git rev-parse --show-toplevel >/dev/null 2>&1; then echo "git が使えてしまう" >&2; exit 1; fi
