import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { ShoppingMemo } from '../src/components/ShoppingMemo';

afterEach(cleanup);

function memoItems() {
  return within(screen.getByRole('list', { name: 'メモ' }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent);
}

test('品名を入れて Enter で一覧に足し、入力欄を空にする', async () => {
  render(<ShoppingMemo />);
  const input = screen.getByLabelText('品名');
  await userEvent.type(input, '牛乳{Enter}');
  expect(memoItems()).toEqual(['牛乳']);
  expect((input as HTMLInputElement).value).toBe('');
});

test('日本語の品名も「追加」ボタンで足せる', async () => {
  render(<ShoppingMemo />);
  await userEvent.type(screen.getByLabelText('品名'), 'しょうゆ');
  await userEvent.click(screen.getByRole('button', { name: '追加' }));
  expect(memoItems()).toEqual(['しょうゆ']);
});

test('空の入力では足さない', async () => {
  render(<ShoppingMemo />);
  await userEvent.type(screen.getByLabelText('品名'), '   {Enter}');
  expect(memoItems()).toEqual([]);
});
