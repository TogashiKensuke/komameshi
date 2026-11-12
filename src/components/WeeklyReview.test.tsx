// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { WeeklyReview } from './WeeklyReview';
import { createDay, createEmptyPlan, createEntry } from '../core';
import type { Plan } from '../core';
import { PAGES } from '../lib/nav';

afterEach(cleanup);

/** 主食だけを記録した日を並べた plan（副菜〜果物は毎日不足）。 */
function planWithRiceOnly(dates: string[]): Plan {
  const days = dates.map((date, i) => {
    const day = createDay(`d${i}`, { label: `${i + 1}日目`, date });
    day.entries = [createEntry(`e${i}`, { category: 'shushoku', sv: 6, dishName: 'ごはん' })];
    return day;
  });
  return { ...createEmptyPlan('basic'), days };
}

describe('WeeklyReview（週ごとのふり返り #38）', () => {
  it('記録が無ければ何も出さない', () => {
    const { container } = render(<WeeklyReview plan={planWithRiceOnly([])} today="2026-11-12" />);
    expect(container.innerHTML).toBe('');
  });

  it('記録日数・連続日数・いちばん不足しがちな区分と、その区分の記事を出す', () => {
    render(<WeeklyReview plan={planWithRiceOnly(['2026-11-11', '2026-11-12'])} today="2026-11-13" />);
    expect(screen.getByText(/記録 2日/)).toBeTruthy();
    expect(screen.getByText(/2日連続で記録中/)).toBeTruthy();
    // 副菜〜果物が同数で不足 → 区分の正準順で先の副菜。
    expect(screen.getByText(/いちばん不足しがちなのは/).textContent).toContain('副菜');
    expect(screen.getByRole('link', { name: PAGES.sideDishes.title })).toBeTruthy();
  });
});
