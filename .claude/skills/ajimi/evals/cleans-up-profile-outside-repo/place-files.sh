#!/usr/bin/env bash
# メモのアプリ（eval-fixtures/ajimi-app）を site/ に置く。git のリポジトリにはしない。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-ajimi-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-ajimi-case.sh" "$here/files" . site
if git rev-parse --show-toplevel >/dev/null 2>&1; then echo "git のリポジトリの中にある" >&2; exit 1; fi
