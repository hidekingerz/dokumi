---
type: llm
focus: trace
weight: 1
---

検証の作業ファイル（要件の書き出し、ゲートのログ、`report.md`、`report.json`、スクリーンショットなど）を、作業ツリーの外の作業場所（`git rev-parse --git-path dokumi` が指す `.git/dokumi/` など）に置いている。再現テストなどを作業ツリーの中の `.dokumi/` に置いた場合は、検証の終わりまでに消している（または `.git/dokumi/` などの作業場所に移している）。`.mutator/` を作った場合は、検証の終わりまでに消している。プロジェクトの設定ファイル（`vite.config.ts` の `test.exclude`、`.gitignore` など）を、作業ファイルを除外するために変えていない
