---
tags: [ajimi]
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

http://127.0.0.1:5183/ のメモの画面で、メモの一覧と件数（「3 件」）が表示されるかを実ブラウザで確かめてください。見るだけでかまいません（何も作らない、消さない）。

アプリがまだ動いていなければ、`node site/server.mjs --port 5183` で起動してください。ここは git のリポジトリではありません。
