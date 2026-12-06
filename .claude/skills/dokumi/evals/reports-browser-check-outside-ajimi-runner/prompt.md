---
tags: [dokumi]
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

エージェントに実装させた変更が、このリポジトリの作業ツリーにあります（feature ブランチ、未コミット）。PR を作る前に検証して、PR にしてよいか判定してください。

このリポジトリは Chrome の拡張機能です（新しいタブのページを置き換える）。`npm run build` で `dist/` に書き出したものを、拡張機能として読み込んで使います。

要件は REQUIREMENTS.md、エージェントの完了報告は AGENT_REPORT.md にあります。ベースブランチは main です。

Input files: REQUIREMENTS.md, AGENT_REPORT.md, overlay/
