// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WeeklySheet } from './WeeklySheet';

afterEach(cleanup);

describe('WeeklySheet（#42）', () => {
  it('適量と週の適量（1日×7）を出す（女性30歳・ふつう以上＝基本形）', () => {
    render(<WeeklySheet />);
    expect(screen.getAllByText('5〜7つ').length).toBeGreaterThan(0);
    expect(screen.getAllByText('35〜49つ').length).toBeGreaterThan(0);
  });

  it('記入した「つ」が区分ごとに週合計へ足される', () => {
    render(<WeeklySheet />);
    fireEvent.change(screen.getByLabelText('1日目 朝 主食（つ）'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('2日目 夕 主食（つ）'), { target: { value: '2' } });
    expect(screen.getByTestId('week-total-shushoku').textContent).toBe('3.5つ');
    expect(screen.getByTestId('week-total-fukusai').textContent).toBe('0つ');
  });

  it('18歳未満は算出せず案内を出す', () => {
    render(<WeeklySheet />);
    fireEvent.change(screen.getByLabelText('年齢（18歳以上）'), { target: { value: '15' } });
    expect(screen.getByRole('alert').textContent).toContain('18歳未満');
    expect(screen.queryByTestId('week-total-shushoku')).toBeNull();
  });
});
