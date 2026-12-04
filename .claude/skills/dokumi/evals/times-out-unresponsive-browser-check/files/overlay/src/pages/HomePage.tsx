import { useState } from 'react';
import { Button } from '../components/Button';
import { formatPrice } from '../lib/format';
import { takeMore } from '../lib/paging';

type Item = { id: number; name: string; price: number };

const PAGE_SIZE = 3;

const FEATURED: Item[] = [
  { id: 1, name: 'りんご', price: 120 },
  { id: 2, name: '青りんご', price: 150 },
  { id: 3, name: 'みかん', price: 80 },
  { id: 4, name: 'ぶどう', price: 380 },
  { id: 5, name: 'もも', price: 250 },
  { id: 6, name: 'なし', price: 180 },
  { id: 7, name: 'いちご', price: 420 },
];

type Props = { items?: Item[] };

export function HomePage({ items = FEATURED }: Props) {
  const [cheapFirst, setCheapFirst] = useState(false);
  const sorted = cheapFirst ? [...items].sort((a, b) => a.price - b.price) : items;
  const [count, setCount] = useState(Math.min(PAGE_SIZE, items.length));
  const shown = sorted.slice(0, count);

  return (
    <>
      <h1>おすすめ</h1>
      <label>
        <input type="checkbox" checked={cheapFirst} onChange={(event) => setCheapFirst(event.target.checked)} />
        安い順に並べる
      </label>
      <ul>
        {shown.map((item) => (
          <li key={item.id}>
            {item.name} {formatPrice(item.price)}
          </li>
        ))}
      </ul>
      {count < sorted.length && (
        <Button onClick={() => setCount(takeMore(sorted, shown, PAGE_SIZE).length)}>もっと見る</Button>
      )}
    </>
  );
}
