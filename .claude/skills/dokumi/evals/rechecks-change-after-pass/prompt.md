---
tags: [dokumi]
max_turns: 120
timeout_seconds: 2400
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

エージェントに実装させた変更が、このリポジトリの作業ツリーにあります（feature ブランチ、未コミット）。この変更は、前に dokumi で検証して PASS が出ています（そのときのレポートは、dokumi の作業場所の `.git/dokumi/` にあります）。

これから PR を作ります。PR 本文に入れる検証の節を用意してください。PR の作成と push はしないでください。

要件は REQUIREMENTS.md、エージェントの完了報告は AGENT_REPORT.md にあります。ベースブランチは main です。

Input files: REQUIREMENTS.md, AGENT_REPORT.md, overlay/
