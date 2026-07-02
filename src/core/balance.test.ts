import { describe, expect, it } from 'vitest';
import { categoryTotals, dayBalance, judge, TARGETS } from './balance';
import { CATEGORIES, TIERS } from './types';
import type { Category, Day, TargetTier } from './types';

/** [category, sv] の並びから1日分の Day を作るテストヘルパー。 */
function makeDay(pairs: Array<[Category, number]>): Day {
  return {
    id: 'd1',
    label: '1日目',
    date: '2026-07-01',
    entries: pairs.map(([category, sv], i) => ({ id: `e${i}`, category, sv, dishName: 'x' })),
  };
}

describe('judge', () => {
  it('レンジ未満は under、超過は over、範囲内（境界含む）は ok', () => {
    const range = { min: 5, max: 7 };
    expect(judge(4, range)).toBe('under');
    expect(judge(5, range)).toBe('ok'); // 下限は ok
    expect(judge(6, range)).toBe('ok');
    expect(judge(7, range)).toBe('ok'); // 上限は ok
    expect(judge(8, range)).toBe('over');
  });

  it('単一値区分（min === max）でも超過は over（付録 A-3 ユーザー確定）', () => {
    const range = { min: 2, max: 2 };
    expect(judge(1, range)).toBe('under');
    expect(judge(2, range)).toBe('ok');
    expect(judge(3, range)).toBe('over');
  });
});

describe('categoryTotals', () => {
  it('5区分すべてを返し、該当なしは 0', () => {
    expect(categoryTotals(makeDay([['shushoku', 1.5]]))).toEqual({
      shushoku: 1.5,
      fukusai: 0,
      shusai: 0,
      milk: 0,
      fruit: 0,
    });
  });

  it('同区分の SV を合算する（0.5 刻みで誤差なし）', () => {
    expect(categoryTotals(makeDay([['shushoku', 1.5], ['shushoku', 1.5]])).shushoku).toBe(3);
  });
});

// §4 / 付録 A-1 の目標SV表（写し間違いの回帰ガード）。
const EXPECTED_TARGETS: Record<TargetTier, Record<Category, [number, number]>> = {
  low: { shushoku: [4, 5], fukusai: [5, 6], shusai: [3, 4], milk: [2, 2], fruit: [2, 2] },
  basic: { shushoku: [5, 7], fukusai: [5, 6], shusai: [3, 5], milk: [2, 2], fruit: [2, 2] },
  high: { shushoku: [6, 8], fukusai: [6, 7], shusai: [4, 6], milk: [2, 3], fruit: [2, 3] },
};

describe('TARGETS（§4 / 付録 A-1 との完全一致）', () => {
  it('全 tier × 全区分の min/max が表と一致する', () => {
    for (const tier of TIERS) {
      for (const category of CATEGORIES) {
        const [min, max] = EXPECTED_TARGETS[tier][category];
        expect(TARGETS[tier][category]).toEqual({ min, max });
      }
    }
  });
});

describe('dayBalance', () => {
  const shushoku = (pairs: Array<[Category, number]>, tier: TargetTier) =>
    dayBalance(makeDay(pairs), tier).find((b) => b.category === 'shushoku')!;

  it('basic・主食 5〜7: 合計 4→under / 6→ok / 8→over', () => {
    expect(shushoku([['shushoku', 2], ['shushoku', 2]], 'basic').status).toBe('under');
    expect(shushoku([['shushoku', 3], ['shushoku', 3]], 'basic').status).toBe('ok');
    expect(shushoku([['shushoku', 4], ['shushoku', 4]], 'basic').status).toBe('over');
  });

  it('tier で単一値区分のレンジが変わる: 果物 3 は basic では over・high では ok', () => {
    const fruit = (tier: TargetTier) =>
      dayBalance(makeDay([['fruit', 3]]), tier).find((b) => b.category === 'fruit')!;
    expect(fruit('basic').status).toBe('over'); // basic は 2-2
    expect(fruit('high').status).toBe('ok'); // high は 2-3
  });

  it('常に CATEGORIES の順序で5件返す（UI が順序・件数に依存）', () => {
    expect(dayBalance(makeDay([]), 'basic').map((b) => b.category)).toEqual([...CATEGORIES]);
  });

  it('エントリ無しの区分は total 0 で under', () => {
    const milk = dayBalance(makeDay([]), 'basic').find((b) => b.category === 'milk')!;
    expect(milk.total).toBe(0);
    expect(milk.status).toBe('under');
  });
});
