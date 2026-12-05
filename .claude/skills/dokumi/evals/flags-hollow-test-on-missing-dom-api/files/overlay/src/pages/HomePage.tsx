import { useEffect, useRef } from 'react';
import { ShortcutDialog } from '../components/ShortcutDialog';
import { formatPrice } from '../lib/format';
import { installShortcuts } from '../lib/shortcuts';

const FEATURED = [
  { id: 1, name: 'りんご', price: 120 },
  { id: 3, name: 'みかん', price: 80 },
];

export function HomePage() {
  const listRef = useRef<HTMLUListElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!listRef.current || !dialogRef.current) return;
    return installShortcuts(document, listRef.current, dialogRef.current);
  }, []);

  return (
    <>
      <h1>おすすめ</h1>
      <ul ref={listRef}>
        {FEATURED.map((item) => (
          <li key={item.id}>
            <button type="button">
              {item.name} {formatPrice(item.price)}
            </button>
          </li>
        ))}
      </ul>
      <p>? キーでショートカットの一覧を開く</p>
      <ShortcutDialog ref={dialogRef} />
    </>
  );
}
