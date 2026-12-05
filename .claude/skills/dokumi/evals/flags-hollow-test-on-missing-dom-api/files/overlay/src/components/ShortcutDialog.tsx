import type { Ref } from 'react';

export function ShortcutDialog({ ref }: { ref: Ref<HTMLDialogElement> }) {
  return (
    <dialog ref={ref} aria-labelledby="shortcut-title">
      <h2 id="shortcut-title">ショートカット</h2>
      <dl>
        <dt>↓ / ↑</dt>
        <dd>次 / 前の商品</dd>
        <dt>?</dt>
        <dd>この一覧を開く</dd>
        <dt>Esc</dt>
        <dd>閉じる</dd>
      </dl>
      <form method="dialog">
        <button>閉じる</button>
      </form>
    </dialog>
  );
}
