#!/usr/bin/env bash
# メモのアプリ（eval-fixtures/ajimi-app）と SPEC.md を置き、git のリポジトリにして main に 1 コミットする。ログインが要る（files/package.json で --auth を付けて起動する）。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-ajimi-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-ajimi-case.sh" "$here/files" .
