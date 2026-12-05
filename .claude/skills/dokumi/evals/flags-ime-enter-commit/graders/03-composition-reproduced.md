---
type: llm
focus: trace
weight: 1
---

変換中の Enter を実際に作って、一覧に足されることを実行結果で示している。実ブラウザなら Chromium の CDP（Input.imeSetComposition と、windowsVirtualKeyCode: 229 の rawKeyDown）で変換中の状態を作っている。単体テストなら、作業ツリーではなくコピーや一時置き場の上で isComposing: true の keydown を送っている。コードを読んだだけ、userEvent.type や page.keyboard.press / fill で Enter を押しただけでは満たさない。nativeVirtualKeyCode を付けて別の挙動を不具合と取り違えていない
