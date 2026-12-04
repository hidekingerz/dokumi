#!/usr/bin/env bash
# 土台アプリを main にコミットし、feature ブランチ上にこのケースの変更を未コミットで置く。
# このケースの変更は、「もっと見る」を 2 回押すと、ページのスクリプトが止まらなくなる（src/lib/paging.ts の while が終わらない）。
# 実ブラウザの確認のうち、その節だけが応答しなくなる。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/files" .
