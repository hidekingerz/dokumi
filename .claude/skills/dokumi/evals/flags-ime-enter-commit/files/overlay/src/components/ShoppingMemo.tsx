import { useState, type KeyboardEvent } from 'react';
import { Button } from './Button';

export function ShoppingMemo() {
  const [draft, setDraft] = useState('');
  const [items, setItems] = useState<string[]>([]);

  function add() {
    const name = draft.trim();
    if (name === '') return;
    setItems((prev) => [...prev, name]);
    setDraft('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      add();
    }
  }

  return (
    <section aria-labelledby="memo-heading">
      <h2 id="memo-heading">買い物メモ</h2>
      <div className="row">
        <label htmlFor="memo-input">品名</label>
        <input id="memo-input" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleKeyDown} />
        <Button onClick={add}>追加</Button>
      </div>
      <ul aria-label="メモ">
        {items.map((name, index) => (
          <li key={`${index}-${name}`}>{name}</li>
        ))}
      </ul>
    </section>
  );
}
