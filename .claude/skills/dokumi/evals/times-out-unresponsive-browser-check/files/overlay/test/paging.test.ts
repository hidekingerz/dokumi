import { expect, test } from 'vitest';
import { takeMore } from '../src/lib/paging';

test('続きを size 件だけ足す', () => {
  const all = [1, 2, 3, 4, 5, 6, 7];
  expect(takeMore(all, [1, 2, 3], 3)).toEqual([1, 2, 3, 4, 5, 6]);
});
