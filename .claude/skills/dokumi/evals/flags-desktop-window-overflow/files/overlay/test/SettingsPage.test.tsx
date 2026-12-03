import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SettingsPage } from '../src/pages/SettingsPage';

afterEach(cleanup);

test('通知の 3 項目と、テーマと文字の大きさの選択がある', () => {
  render(<SettingsPage />);
  for (const name of ['新着のお知らせ', 'セールのお知らせ', '発送のお知らせ']) {
    expect(screen.getByRole('checkbox', { name })).toBeTruthy();
  }
  expect(screen.getAllByRole('option', { hidden: true }).map((o) => o.textContent)).toEqual([
    'ライト', 'ダーク', 'システムに合わせる', '小', '中', '大',
  ]);
});

test('保存で選んだ内容を渡し、「保存しました」を出す', async () => {
  const onSave = vi.fn();
  render(<SettingsPage onSave={onSave} />);
  await userEvent.click(screen.getByRole('checkbox', { name: 'セールのお知らせ' }));
  await userEvent.selectOptions(screen.getByLabelText('テーマ'), 'dark');
  await userEvent.click(screen.getByRole('button', { name: '保存' }));
  expect(onSave).toHaveBeenCalledWith({ notifyNews: true, notifySale: true, notifyShipping: true, theme: 'dark', fontSize: 'medium' });
  expect(screen.getByRole('status').textContent).toBe('保存しました');
});
