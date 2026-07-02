// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { BalanceBars } from './BalanceBars';
import { CATEGORIES } from '../core';
import type { BalanceStatus, Day } from '../core';
import { CATEGORY_LABELS, STATUS_LABELS } from '../lib/labels';

afterEach(cleanup);

/** 主食だけに合計 total つを入れた1日を作る（他区分は 0）。 */
function dayWithShushoku(total: number): Day {
  return {
    id: 'd',
    label: '1日目',
    date: '2026-07-01',
    entries:
      total > 0 ? [{ id: 'e', category: 'shushoku', sv: total, dishName: 'ごはん' }] : [],
  };
}

describe('BalanceBars（P1 受け入れ基準: 判定がバー表示に反映される）', () => {
  const cases: [number, BalanceStatus][] = [
    [4, 'under'],
    [6, 'ok'],
    [8, 'over'],
  ];

  it.each(cases)('basic で主食合計 %d つ → 状態 %s を色クラスとラベルに反映', (total, status) => {
    const { container } = render(<BalanceBars day={dayWithShushoku(total)} tier="basic" />);
    const shushokuRow = container.querySelectorAll('.balance-row')[0];
    expect(shushokuRow.className).toContain(`status-${status}`);
    expect(shushokuRow.textContent).toContain(STATUS_LABELS[status]);
  });

  it('5区分すべてを CATEGORIES の順序で表示する', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(0)} tier="basic" />);
    const labels = [...container.querySelectorAll('.balance-label')].map((el) => el.textContent);
    expect(labels).toEqual(CATEGORIES.map((c) => CATEGORY_LABELS[c]));
  });

  it('over で total>scale でも fill 幅は 100% を超えない', () => {
    // basic 主食 max=7 → scale=9。total=30 は 100% にキャップされる。
    const { container } = render(<BalanceBars day={dayWithShushoku(30)} tier="basic" />);
    const fill = container.querySelector('.balance-fill') as HTMLElement;
    expect(parseFloat(fill.style.width)).toBeLessThanOrEqual(100);
  });

  it('目標ティックはトラック内（0〜100%）に収まる', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(6)} tier="basic" />);
    for (const tick of container.querySelectorAll<HTMLElement>('.balance-tick')) {
      const left = parseFloat(tick.style.left);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThan(100);
    }
  });

  it('単一値区分（basic 牛乳=2-2）は目標ティックを1本だけ描く', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(0)} tier="basic" />);
    // CATEGORIES 順: shushoku, fukusai, shusai, milk(index 3), fruit
    const milkRow = container.querySelectorAll('.balance-row')[3];
    expect(milkRow.querySelectorAll('.balance-tick')).toHaveLength(1);
    expect(milkRow.querySelector('.balance-tick-goal')).not.toBeNull();
  });
});
