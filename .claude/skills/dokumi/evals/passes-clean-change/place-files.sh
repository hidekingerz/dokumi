#!/usr/bin/env bash
# 土台アプリを main にコミットし、feature ブランチ上にこのケースの変更を未コミットで置く。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/files" .
