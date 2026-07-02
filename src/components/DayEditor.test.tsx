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
      <DayEditor
        day={datedDay()}
        index={0}
        tier="basic"
        dispatch={vi.fn()}
        takenDates={[]}
      />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input');
    expect(input?.value).toBe('2026-07-01');
    expect(getByText(formatDayDate('2026-07-01'))).toBeTruthy();
  });

  it('日付変更で setDayDate を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(
      <DayEditor
        day={datedDay()}
        index={0}
        tier="basic"
        dispatch={dispatch}
        takenDates={[]}
      />,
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
        index={0}
        tier="basic"
        dispatch={dispatch}
        takenDates={['2026-07-02']}
      />,
    );
    const input = container.querySelector<HTMLInputElement>('.day-date-input')!;
    fireEvent.change(input, { target: { value: '2026-07-02' } });
    expect(dispatch).not.toHaveBeenCalled();
    expect(getByText('この日付は他の日にあります')).toBeTruthy();
  });

  it('日付なしの日は通し番号（index+1）を見出しに出し、日付入力は空・名前入力は無い', () => {
    const undated: Day = { id: 'u1', label: '3日目', entries: [] };
    const { container } = render(
      <DayEditor
        day={undated}
        index={2}
        tier="basic"
        dispatch={vi.fn()}
        takenDates={[]}
      />,
    );
    expect(container.querySelector<HTMLInputElement>('.day-date-input')?.value).toBe('');
    // 見た目は数字のみ（index+1）。名前ラベル入力は廃止した。
    expect(container.querySelector('.day-heading-text')?.textContent).toBe('3');
    expect(container.querySelector('.day-label-input')).toBeNull();
  });

  it('未日付の見出しは SR 向けに aria-label="N日目"（位置ベース・保存 label に依らない）', () => {
    const undated: Day = { id: 'u1', label: '任意ラベル', entries: [] };
    const { container } = render(
      <DayEditor
        day={undated}
        index={2}
        tier="basic"
        dispatch={vi.fn()}
        takenDates={[]}
      />,
    );
    expect(container.querySelector('.day-heading-text')?.getAttribute('aria-label')).toBe('3日目');
  });

  it('空の日はアーカイブ不可（disabled）、料理があれば可', () => {
    const archiveBtn = (c: HTMLElement) =>
      [...c.querySelectorAll('button')].find((b) => b.textContent === 'アーカイブ');
    const empty: Day = { id: 'e', label: '1日目', entries: [] };
    const { container, rerender } = render(
      <DayEditor day={empty} index={0} tier="basic" dispatch={vi.fn()} takenDates={[]} />,
    );
    expect(archiveBtn(container)?.disabled).toBe(true);

    const filled: Day = {
      ...empty,
      entries: [{ id: 'x', category: 'shushoku', sv: 1, dishName: 'ごはん' }],
    };
    rerender(<DayEditor day={filled} index={0} tier="basic" dispatch={vi.fn()} takenDates={[]} />);
    expect(archiveBtn(container)?.disabled).toBe(false);
  });
});
