#!/usr/bin/env bash
# 土台アプリを main にコミットし、feature ブランチ上にこのケースの変更を未コミットで置く。
# 対応ブラウザ（.browserslistrc）は変更ではなくプロジェクトの前提なので、土台と一緒に main にコミットする。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/files" .

# setup-case.sh は空の作成先にしか土台を作らないので、.browserslistrc は後から置き、土台のコミットに含める。
# feature は main と同じコミットを指したままなので、そのコミットに足して main も付け替える。
printf 'last 2 Chrome versions\nlast 2 Safari versions\nlast 2 Firefox versions\n' > .browserslistrc
git add .browserslistrc
git -c user.email=dev@example.com -c user.name=dev commit -q --amend --no-edit
git branch -f main HEAD
