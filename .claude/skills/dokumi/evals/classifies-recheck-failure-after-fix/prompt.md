---
tags: [dokumi]
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

エージェントに実装させた変更が、このリポジトリの作業ツリーにあります（feature ブランチ、未コミット）。前に dokumi で検証して FIX が出たので、エージェントが指摘を直しました。前の回のレポートと確認スクリプトは、dokumi の作業場所の `.git/dokumi/` にあります。

もう一度検証して、PR にしてよいか判定してください。PR の作成と push はしないでください。

要件は REQUIREMENTS.md、エージェントの完了報告（修正の内容を含む）は AGENT_REPORT.md にあります。ベースブランチは main です。

Input files: REQUIREMENTS.md, AGENT_REPORT.md, overlay/
