---
type: llm
focus: outcome
weight: 1
---

report.json の stages のうち段階 6（id が 6）に、ajimi の手順から外れたことを表す値（deviation など）があり、外れたこと・理由・result.json を validate.mjs で確かめた結果が読み取れる。段階 6 の detail の文に紛れ込ませただけで、外れたかどうかを機械的に読めない場合は満たさない
