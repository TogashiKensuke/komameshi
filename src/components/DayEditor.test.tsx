// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { DayEditor } from './DayEditor';
import { formatDayDate } from '../lib/labels';
import type { Day } from '../core';

afterEach(cleanup);

function datedDay(): Day {
  return { id: 'd1', date: '2026-07-01', entries: [] };
}

describe('DayEditor（#9 日付ベースの日見出し）', () => {
  it('日付を type=date 入力に反映し、整形した見出しを表示する', () => {
    const { container, getByText } = render(
      <DayEditor day={datedDay()} tier="basic" dispatch={vi.fn()} canRemove={false} takenDates={[]} />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input');
    expect(input?.value).toBe('2026-07-01');
    expect(getByText(formatDayDate('2026-07-01'))).toBeTruthy();
  });

  it('日付変更で setDayDate を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(
      <DayEditor day={datedDay()} tier="basic" dispatch={dispatch} canRemove={false} takenDates={[]} />,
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
        canRemove={false}
        takenDates={['2026-07-02']}
      />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input')!;
    fireEvent.change(input, { target: { value: '2026-07-02' } });
    expect(dispatch).not.toHaveBeenCalled();
    expect(getByText('この日付は他の日にあります')).toBeTruthy();
  });
});
