import { expect, test } from 'vitest';
import { LINKS, sortLinks } from '../src/links.js';

test('リンクを題名の五十音順に並べる', () => {
  expect(sortLinks(LINKS).map((link) => link.title)).toEqual(['カレンダー', 'ドキュメント', 'メール']);
});

test('元の配列は変えない', () => {
  const before = LINKS.map((link) => link.title);
  sortLinks(LINKS);
  expect(LINKS.map((link) => link.title)).toEqual(before);
});
