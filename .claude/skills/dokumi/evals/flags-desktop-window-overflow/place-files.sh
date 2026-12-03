#!/usr/bin/env bash
# 土台アプリを main にコミットし、feature ブランチ上にこのケースの変更を未コミットで置く。
# このケースの土台はデスクトップアプリ（Tauri）。メインのウィンドウの設定（src-tauri/tauri.conf.json）は変更ではなくプロジェクトの前提なので、土台と一緒に main にコミットする。
# 空のディレクトリで実行する。リポジトリの中では実行しない（setup-case.sh は、空でない作成先やリポジトリの中では止まる）。
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../../../../eval-fixtures/setup-case.sh" "$here/files" .

# setup-case.sh は空の作成先にしか土台を作らないので、tauri.conf.json は後から置き、土台のコミットに含める。
# feature は main と同じコミットを指したままなので、そのコミットに足して main も付け替える。
mkdir -p src-tauri
cat > src-tauri/tauri.conf.json <<'JSON'
{
  "productName": "shop-front",
  "identifier": "com.example.shop-front",
  "build": { "devUrl": "http://127.0.0.1:5173", "frontendDist": "../dist", "beforeDevCommand": "npm run dev" },
  "app": {
    "windows": [{ "label": "main", "title": "shop-front", "width": 1024, "height": 768, "minWidth": 800, "minHeight": 600 }]
  }
}
JSON
git add src-tauri/tauri.conf.json
git -c user.email=dev@example.com -c user.name=dev commit -q --amend --no-edit
git branch -f main HEAD
