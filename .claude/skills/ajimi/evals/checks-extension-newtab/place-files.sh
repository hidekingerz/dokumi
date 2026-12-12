#!/usr/bin/env bash
# 新しいタブを置き換える Chrome の拡張機能（eval-fixtures/extension-app）と SPEC.md を置き、git のリポジトリにして main に 1 コミットする。
# 開発サーバーはない。ビルドした dist/ を、browser.mjs start --extension で読み込んで確かめる。認証は要らない。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-ajimi-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-ajimi-case.sh" "$here/files" . extension
