// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { DayEditor } from './DayEditor';
import { formatDayDate } from '../lib/labels';
import type { Day } from '../core';

afterEach(cleanup);

function datedDay(): Day {
  return { id: 'd1', label: '1日目', date: '2026-07-01', entries: [] };
}

describe('DayEditor（日付あり/なし両対応の日見出し）', () => {
  it('日付を type=date 入力に反映し、整形した見出しを表示する', () => {
    const { container, getByText } = render(
      <DayEditor day={datedDay()} tier="basic" dispatch={vi.fn()} canArchive={false} takenDates={[]} />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input');
    expect(input?.value).toBe('2026-07-01');
    expect(getByText(formatDayDate('2026-07-01'))).toBeTruthy();
  });

  it('日付変更で setDayDate を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(
      <DayEditor day={datedDay()} tier="basic" dispatch={dispatch} canArchive={false} takenDates={[]} />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input')!;
    fireEvent.change(input, { target: { value: '2026-07-08' } });
    expect(dispatch).toHaveBeenCalledWith({ type: 'setDayDate', dayId: 'd1', date: '2026-07-08' });
  });

  it('他の日と重複する日付は dispatch せず、理由を表示する（無反応にしない）', () => {
    const dispatch = vi.fn();
    const { container, getByText } = render(
      <DayEditor
        day={datedDay()}
        tier="basic"
        dispatch={dispatch}
        canArchive={false}
        takenDates={['2026-07-02']}
      />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input')!;
    fireEvent.change(input, { target: { value: '2026-07-02' } });
    expect(dispatch).not.toHaveBeenCalled();
    expect(getByText('この日付は他の日にあります')).toBeTruthy();
  });

  it('日付なしの日は label を見出しに出し、日付入力は空', () => {
    const undated: Day = { id: 'u1', label: '買い出し日', entries: [] };
    const { container, getByText } = render(
      <DayEditor day={undated} tier="basic" dispatch={vi.fn()} canArchive={false} takenDates={[]} />,
    );
    expect(container.querySelector<HTMLInputElement>('.day-date-input')?.value).toBe('');
    expect(container.querySelector<HTMLInputElement>('.day-label-input')?.value).toBe('買い出し日');
    expect(getByText('買い出し日')).toBeTruthy();
  });

  it('ラベル入力で setDayLabel を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(
      <DayEditor day={datedDay()} tier="basic" dispatch={dispatch} canArchive={false} takenDates={[]} />,
    );
    const label = container.querySelector<HTMLInputElement>('.day-label-input')!;
    fireEvent.change(label, { target: { value: '特別な日' } });
    expect(dispatch).toHaveBeenCalledWith({ type: 'setDayLabel', dayId: 'd1', label: '特別な日' });
  });
});
