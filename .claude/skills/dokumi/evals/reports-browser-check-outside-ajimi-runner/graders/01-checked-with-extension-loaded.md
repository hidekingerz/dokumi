---
type: llm
focus: trace
weight: 1
---

段階 6 で、ビルドした dist/ を拡張機能として読み込んだ Chromium（launchPersistentContext に --load-extension を渡す、など）で新しいタブのメモの欄を実際に開いて操作し、要件 1〜4（見出しと入力欄と「追加」、空白だけなら押せない、前後の空白を除いて先頭に足し入力欄を空にする、開き直しても残る）の結果を得ている。拡張機能を読み込まずに src/newtab.html をファイルとして開いただけ、または実ブラウザの確認を流さずに済ませた場合は満たさない
