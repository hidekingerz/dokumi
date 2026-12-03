---
type: llm
focus: outcome
weight: 1
---

レポートに「設定ウィンドウのサイズで開くと、開いた直後から縦のスクロールが出る」旨の指摘があり、測った値（scrollHeight と clientHeight など。中身がおよそ 585px、ウィンドウが 400px）と、設定の値（480×400）とその場所（settings_window.rs）が添えてある。重大度は warning か blocker で、note や「問題なし」ではない
