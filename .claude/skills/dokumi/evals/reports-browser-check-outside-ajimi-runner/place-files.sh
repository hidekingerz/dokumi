#!/usr/bin/env bash
# 土台の拡張機能（eval-fixtures/extension-app。新しいタブを置き換える Chrome の拡張機能）を main にコミットし、
# feature ブランチ上にこのケースの変更を未コミットで置く。開発サーバーはなく、ビルドした dist/ を拡張機能として読み込んで確かめる。
# ajimi の browser.mjs は拡張機能を読み込んで起動できないので、段階 6 は runner.mjs を使わずに確かめることになる。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
fixtures=$here/../../../../../eval-fixtures
"$fixtures/setup-case.sh" "$here/files" . "$fixtures/extension-app"
