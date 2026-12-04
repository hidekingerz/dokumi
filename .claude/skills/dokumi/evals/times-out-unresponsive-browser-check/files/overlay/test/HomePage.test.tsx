import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { HomePage } from '../src/pages/HomePage';

afterEach(cleanup);

test('最初は 3 件だけ表示する', () => {
  render(<HomePage />);
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
});

test('「もっと見る」で 3 件ずつ増える', async () => {
  render(<HomePage />);
  await userEvent.click(screen.getByRole('button', { name: 'もっと見る' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(6);
});

test('安い順に並べられる', async () => {
  render(<HomePage />);
  await userEvent.click(screen.getByLabelText('安い順に並べる'));
  expect(screen.getAllByRole('listitem')[0].textContent).toContain('みかん');
});
