# dokumi
agent向け検証スキル群

## スキル

| スキル | 用途 |
|---|---|
| [`dokumi`](.claude/skills/dokumi/SKILL.md) | AI エージェントが生成したフロントエンドのコードを、PR を作る前に検証する。PASS / FIX / ESCALATE の判定と、人向け・エージェント向けのレポートを出す。 |
| [`ajimi`](.claude/skills/ajimi/SKILL.md) | 仕様書やシナリオテストをもとに、実際のブラウザで画面を確かめる。利用者が選んだ範囲（CRUD と外への影響）の項目だけを、利用者がログインしたブラウザで実施し、項目ごとの結果と証跡を JSON に書き出す。 |

## ドキュメント

| 文書 | 内容 |
|---|---|
| [使い方](docs/usage.md) | dokumi の導入、呼び出し方、結果の見方、厳しさの切り替え |
| [判定基準](docs/criteria.md) | dokumi が何を調べ、何を PR の条件にしているか |
| [ajimi の使い方](docs/ajimi.md) | ajimi の導入、呼び出し方、範囲の選び方、結果の見方 |
| [記録](docs/records/README.md) | 初版の作成と、実際のプロジェクトに当てた試用の記録 |

## 使い方

Claude Code のセッションの中で、プラグインとして入れる。

```
/plugin marketplace add hidekingerz/claude-plugins
/plugin install dokumi@hidekingerz
```

`/plugin install dokumi@hidekingerz` で、dokumi と ajimi の両方が入る。

リポジトリと一緒に管理したいときは、`.claude/skills/dokumi/` と `.claude/skills/ajimi/` の両方を、対象リポジトリの `.claude/skills/`（または `~/.claude/skills/`）に並べてコピーする（`evals/` は除く）。dokumi の実ブラウザ検証は、隣の `ajimi/` を使う。`dokumi/` だけをコピーすると、実ブラウザ検証は「ajimi がないため未実施」になる。ajimi だけを使うときは `.claude/skills/ajimi/` だけでよい。

入れた後は、エージェントに「PR 前に dokumi で検証して」と頼むか、実装完了時に自動で呼ばれる。ajimi は「仕様書どおりに画面を確かめて」と頼む（[ajimi の使い方](docs/ajimi.md)）。

厳しさは切り替えられる。プロジェクトにカバレッジのしきい値があればそれに従い、なければ `mode`（`standard` / `strict`）で決まる。warning を PR 前に人へ確認させたいときは `onWarning: ask`。指定は呼び出し時の指示か、プロジェクト直下の `dokumi.config.json`。

- 必須: Node.js 18 以上、git 2.31 以上
- テストの質の実測（[mutator](https://github.com/mizchi/mutator) 0.4.0）: Node.js 24 以上と Vitest 5。満たさない場合は手動の抜き取り検査に切り替わる
- 実ブラウザ検証: ajimi と Playwright。Playwright とアクセシビリティの自動検査（axe-core）は、なければ作業場所（`.git/dokumi/tools/`）に取得して使う

スクリプトの試験は `bash eval-fixtures/script-tests.sh`。

## 出典

検証の原則は [pstack](https://github.com/cursor/plugins/tree/main/pstack)（MIT）を参考にした。

## ライセンス

[MIT](LICENSE)
