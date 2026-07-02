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

  it('目標帯はトラック内（left が 0〜100%）に収まる', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(6)} tier="basic" />);
    for (const band of container.querySelectorAll<HTMLElement>('.balance-target')) {
      const left = parseFloat(band.style.left);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThan(100);
    }
  });

  it('単一値区分（basic 牛乳=2-2）は目標帯が幅ゼロの点になる', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(0)} tier="basic" />);
    // CATEGORIES 順: shushoku, fukusai, shusai, milk(index 3), fruit
    const band = container.querySelectorAll('.balance-row')[3].querySelector<HTMLElement>('.balance-target')!;
    // min===max → left === 100 - right（幅ゼロ）。
    expect(parseFloat(band.style.left)).toBe(100 - parseFloat(band.style.right));
  });

  it('トラックは role=img で状態を読み上げ（区分名は含めない）・可視の値は aria-hidden（SR 二重読み上げ回避）', () => {
    const { container } = render(<BalanceBars day={dayWithShushoku(6)} tier="basic" />);
    const track = container.querySelectorAll('.balance-track')[0];
    expect(track.getAttribute('role')).toBe('img');
    const label = track.getAttribute('aria-label') ?? '';
    // 区分名は隣の .balance-label が読むので aria-label には含めない（重複回避）。
    expect(label).not.toContain(CATEGORY_LABELS.shushoku);
    // 状態語はトラックが読み上げ担当なので含む。
    expect(label).toContain(STATUS_LABELS.ok);
    // 可視の数値ブロックは同内容ゆえ SR からは隠す。
    const value = container.querySelectorAll('.balance-value')[0];
    expect(value.getAttribute('aria-hidden')).toBe('true');
  });
});
