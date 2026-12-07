import { expect, test } from 'vitest';
import { addMemo, canAdd } from '../src/memo.js';

test('前後の空白を除いて、先頭に足す', () => {
  expect(addMemo(['古いメモ'], '  牛乳を買う ')).toEqual(['牛乳を買う', '古いメモ']);
});

test('空白だけなら足さない', () => {
  const memos = ['古いメモ'];
  expect(addMemo(memos, '   ')).toBe(memos);
});

test('空白だけなら「追加」を押せない', () => {
  expect(canAdd('')).toBe(false);
  expect(canAdd('  ')).toBe(false);
  expect(canAdd('a')).toBe(true);
});
