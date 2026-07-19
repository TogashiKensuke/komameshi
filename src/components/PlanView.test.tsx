// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { PlanView } from './PlanView';
import { createDay, createEmptyPlan, MAX_DAYS } from '../core';
import type { Plan } from '../core';

afterEach(cleanup);

// 「日を追加」の既定値は core（newDayDefaults）が決めるが、今日を渡す結線は UI 側の責務。
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 6, 19)); // 2026-07-19
});
afterEach(() => vi.useRealTimers());

function planWith(days: Plan['days'], archive: Plan['days'] = []): Plan {
  return { ...createEmptyPlan('basic'), days, archive };
}

const addDayButton = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('.btn-add-day')!;

describe('PlanView（日の追加）', () => {
  it('日付と label を既定値付きで dispatch する（今日が空いていれば今日）', () => {
    const dispatch = vi.fn();
    const { container } = render(<PlanView plan={planWith([])} dispatch={dispatch} />);
    fireEvent.click(addDayButton(container));
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'addDay', label: '1日目', date: '2026-07-19' }),
    );
  });

  it('今日が埋まっていれば直近の空き日を渡す', () => {
    const dispatch = vi.fn();
    const plan = planWith([createDay('d1', { label: '1日目', date: '2026-07-19' })]);
    const { container } = render(<PlanView plan={plan} dispatch={dispatch} />);
    fireEvent.click(addDayButton(container));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-07-20' }));
  });

  it('アーカイブが使っている日付も避ける（履歴を復元不能にしない）', () => {
    const dispatch = vi.fn();
    const plan = planWith([], [createDay('arc', { label: '先週', date: '2026-07-19' })]);
    const { container } = render(<PlanView plan={plan} dispatch={dispatch} />);
    fireEvent.click(addDayButton(container));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-07-20' }));
  });

  it('上限に達したら追加できない', () => {
    const days = Array.from({ length: MAX_DAYS }, (_, i) =>
      createDay(`d${i}`, { label: `${i + 1}日目`, date: `2026-08-0${i + 1}` }),
    );
    const { container } = render(<PlanView plan={planWith(days)} dispatch={vi.fn()} />);
    expect(addDayButton(container).disabled).toBe(true);
  });
});
