// おすすめの一覧のキーボード操作。? でショートカットの一覧を開き、↓ / ↑ で商品のあいだを移る。
export function installShortcuts(doc: Document, list: HTMLElement, dialog: HTMLDialogElement): () => void {
  const onDocumentKeyDown = (event: KeyboardEvent) => {
    if (event.key !== '?') return;
    if (event.target instanceof doc.defaultView!.HTMLElement && event.target.closest('input, textarea')) return;
    event.preventDefault();
    dialog.showModal();
  };

  const onListKeyDown = (event: KeyboardEvent) => {
    // ショートカットの一覧が開いている間は、背後の一覧を操作しない
    if (dialog.open) return;
    const items = [...list.querySelectorAll<HTMLButtonElement>('button')];
    const index = items.findIndex((item) => item === doc.activeElement);
    if (index < 0) return;
    const next = event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 : index;
    if (next === index || next < 0 || next >= items.length) return;
    event.preventDefault();
    items[next].focus();
  };

  doc.addEventListener('keydown', onDocumentKeyDown);
  list.addEventListener('keydown', onListKeyDown);
  return () => {
    doc.removeEventListener('keydown', onDocumentKeyDown);
    list.removeEventListener('keydown', onListKeyDown);
  };
}
