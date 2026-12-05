import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Notice } from '../src/components/Notice';

afterEach(cleanup);

test('見出し「お知らせ」と本文を表示する', () => {
  render(<Notice />);
  expect(screen.getByRole('heading', { name: 'お知らせ' })).toBeTruthy();
  expect(screen.getByText('12 月 31 日と 1 月 1 日は休業します。')).toBeTruthy();
});
