// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { CalendarView } from './CalendarView';
import { createDay, createEmptyPlan, createEntry } from '../core';
import type { Plan } from '../core';

afterEach(cleanup);

// 「今日」を固定して、実行日によってグリッドの初期月が変わらないようにする。
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 6, 19)); // 2026-07-19（ローカル時刻。todayIso はローカル日を返す）
});
afterEach(() => vi.useRealTimers());

function dayWithMeal(id: string, date: string, dishName = 'ごはん') {
  return {
    ...createDay(id, { label: id, date }),
    entries: [createEntry(`${id}-e1`, { category: 'shushoku' as const, sv: 1, dishName })],
  };
}

function planWith(days: Plan['days'], archive: Plan['days'] = []): Plan {
  return { ...createEmptyPlan('basic'), days, archive };
}

describe('CalendarView（月グリッド）', () => {
  it('今日の月を初期表示し、今日のセルに印を付ける', () => {
    const { container } = render(<CalendarView plan={planWith([])} dispatch={vi.fn()} />);
    expect(container.querySelector('.calendar-title')?.textContent).toBe('2026年7月');
    expect(container.querySelectorAll('.calendar-cell.is-today')).toHaveLength(1);
  });

  it('記録のある日に品数を出す（アクティブ・アーカイブ横断）', () => {
    const plan = planWith([dayWithMeal('a', '2026-07-19')], [dayWithMeal('old', '2026-07-01')]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    const marked = container.querySelectorAll('.calendar-cell.has-record');
    expect(marked).toHaveLength(2);
    expect(marked[0].querySelector('.calendar-count')?.textContent).toBe('1品');
  });

  it('前の月・次の月へ移動できる', () => {
    const { container } = render(<CalendarView plan={planWith([])} dispatch={vi.fn()} />);
    const [prev, next] = container.querySelectorAll('.calendar-nav .btn-quiet');
    fireEvent.click(prev);
    expect(container.querySelector('.calendar-title')?.textContent).toBe('2026年6月');
    fireEvent.click(next);
    fireEvent.click(next);
    expect(container.querySelector('.calendar-title')?.textContent).toBe('2026年8月');
  });

  it('日を選ぶと内訳を出し、記録が無い日はその旨を出す', () => {
    const plan = planWith([dayWithMeal('a', '2026-07-19', '肉じゃが')]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
    expect(container.querySelector('.calendar-entry-dish')?.textContent).toBe('肉じゃが');

    // 記録の無いセル（同月の別日）を選ぶ。
    const empty = [...container.querySelectorAll('.calendar-cell')].find(
      (cell) => !cell.classList.contains('has-record') && !cell.classList.contains('is-outside'),
    )!;
    fireEvent.click(empty);
    expect(container.querySelector('.calendar-detail')?.textContent).toContain('この日の記録はありません');
  });

  it('日付のない日を編集中・退避済みに分けて案内する（日付のある記録があるときだけ）', () => {
    const plan = planWith(
      [dayWithMeal('dated', '2026-07-19'), createDay('active-undated', { label: '2日目' })],
      [createDay('archived-undated', { label: '3日目' })],
    );
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    expect(container.textContent).toContain('編集中が 1 件');
    expect(container.textContent).toContain('アーカイブが 1 件');
  });

  it('0 件の側は注記に書かない（「アーカイブ 0 件」のようなノイズを出さない）', () => {
    const plan = planWith([dayWithMeal('dated', '2026-07-19'), createDay('u1', { label: '2日目' })]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    expect(container.textContent).toContain('編集中が 1 件');
    expect(container.textContent).not.toContain('アーカイブが');
  });

  it('日付のある記録が無いときは未日付の注記を出さない（初回に注意書きを2つ浴びせない）', () => {
    const plan = planWith([createDay('active-undated', { label: '1日目' })]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    expect(container.textContent).toContain('カレンダーに並ぶ日がまだありません');
    expect(container.textContent).not.toContain('編集中が 1 件');
  });

  it('記録はあるが表示中の月が空なら、直近の記録がある月へ飛べる', () => {
    const plan = planWith([], [dayWithMeal('old', '2026-05-10')]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    expect(container.textContent).toContain('この月の記録はありません');
    const jump = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === '記録のある直近の月へ',
    )!;
    fireEvent.click(jump);
    expect(container.querySelector('.calendar-title')?.textContent).toBe('2026年5月');
  });

  it('同じ日付に複数の記録があるセルは件数も添える（合算だと分かるように）', () => {
    const plan = planWith(
      [dayWithMeal('active', '2026-07-19')],
      [dayWithMeal('archived', '2026-07-19')],
    );
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    expect(container.querySelector('.calendar-cell.has-record .calendar-count')?.textContent).toBe(
      '2品（2件）',
    );
  });

  it('日付のある記録が1件も無ければ、並ぶ条件を案内する', () => {
    const { container } = render(<CalendarView plan={planWith([])} dispatch={vi.fn()} />);
    expect(container.textContent).toContain('カレンダーに並ぶ日がまだありません');
  });

  it('月を移動したら選択中の日の詳細を閉じる（表示中の月に無い日を操作させない）', () => {
    const plan = planWith([dayWithMeal('a', '2026-07-19')]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
    expect(container.querySelector('.calendar-detail')).not.toBeNull();

    const [prev] = container.querySelectorAll('.calendar-nav .btn-quiet');
    fireEvent.click(prev);
    expect(container.querySelector('.calendar-detail')).toBeNull();
  });
});

describe('CalendarView（コピー）', () => {
  it('アーカイブの日をアクティブな日へコピーし、件数ぶんの id を渡す', () => {
    const dispatch = vi.fn();
    const archived = {
      ...dayWithMeal('old', '2026-07-01'),
      entries: [
        createEntry('x1', { category: 'shushoku', sv: 1, dishName: 'ごはん' }),
        createEntry('x2', { category: 'shusai', sv: 2, dishName: '焼き鮭' }),
      ],
    };
    const plan = planWith([createDay('today', { label: '1日目', date: '2026-07-19' })], [archived]);
    const { container } = render(<CalendarView plan={plan} dispatch={dispatch} />);

    fireEvent.click(container.querySelector('.calendar-cell.has-record')!); // 7/1 を選ぶ
    fireEvent.click(container.querySelector('.calendar-copy .btn-quiet')!);

    expect(dispatch).toHaveBeenCalledTimes(1);
    const action = dispatch.mock.calls[0][0];
    expect(action).toMatchObject({
      type: 'copyDayEntries',
      from: { id: 'old', source: 'archive' },
      toDayId: 'today',
    });
    expect(action.ids).toHaveLength(2);
    expect(new Set(action.ids).size).toBe(2); // id は重複しない
    expect(container.querySelector('.calendar-copy-notice')?.textContent).toContain('2品');
  });

  it('同じコピー先への二度押しを止める（黙って2倍入るのを防ぐ）', () => {
    const dispatch = vi.fn();
    const plan = planWith(
      [createDay('today', { label: '1日目', date: '2026-07-19' })],
      [dayWithMeal('old', '2026-07-01')],
    );
    const { container } = render(<CalendarView plan={plan} dispatch={dispatch} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
    const button = container.querySelector<HTMLButtonElement>('.calendar-copy .btn-quiet')!;
    fireEvent.click(button);
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('アーカイブの記録には復元・削除の在処を示す', () => {
    const plan = planWith([createDay('today', { label: '1日目', date: '2026-07-19' })], [
      dayWithMeal('old', '2026-07-01'),
    ]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
    expect(container.querySelector('.calendar-copy')?.textContent).toContain('「アーカイブ」タブへ');
  });

  it('コピー先の選択を切り替えるとその日へ送る', () => {
    const dispatch = vi.fn();
    const plan = planWith(
      [
        createDay('d1', { label: '1日目', date: '2026-07-19' }),
        createDay('d2', { label: '2日目', date: '2026-07-20' }),
      ],
      [dayWithMeal('old', '2026-07-01')],
    );
    const { container } = render(<CalendarView plan={plan} dispatch={dispatch} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);

    const select = container.querySelector<HTMLSelectElement>('.calendar-copy-target select')!;
    expect([...select.options].map((o) => o.textContent)).toEqual(['7/19（日）', '7/20（月）']);
    fireEvent.change(select, { target: { value: 'd2' } });
    fireEvent.click(container.querySelector('.calendar-copy .btn-quiet')!);
    expect(dispatch.mock.calls[0][0]).toMatchObject({ toDayId: 'd2' });
  });

  it('コピー先に自分自身は出さない（アクティブな日を選んだとき）', () => {
    const plan = planWith([dayWithMeal('a', '2026-07-19')]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
    expect(container.querySelector('.calendar-copy-target')).toBeNull();
    expect(container.querySelector('.calendar-copy')?.textContent).toContain('コピー先になる日がありません');
  });

  it('献立が空の日はコピーボタンを無効にする', () => {
    const plan = planWith([
      createDay('empty', { label: '1日目', date: '2026-07-19' }),
      createDay('other', { label: '2日目', date: '2026-07-20' }),
    ]);
    const { container } = render(<CalendarView plan={plan} dispatch={vi.fn()} />);
    // 記録が無くても、その日付の Day 自体はあるので内訳カードが出る。
    const cell = [...container.querySelectorAll('.calendar-cell')].find(
      (c) => c.getAttribute('aria-label')?.startsWith('7/19'),
    )!;
    fireEvent.click(cell);
    expect(container.querySelector<HTMLButtonElement>('.calendar-copy .btn-quiet')?.disabled).toBe(true);
  });
});
