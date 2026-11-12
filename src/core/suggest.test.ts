import { describe, expect, it } from 'vitest';
import { suggestionsFor } from './suggest';
import type { CategoryBalance } from './balance';
import type { CategoryExample } from './types';

const balance = (over: Partial<CategoryBalance>): CategoryBalance => ({
  category: 'fukusai',
  total: 0,
  range: { min: 5, max: 6 },
  status: 'under',
  ...over,
});

const EXAMPLES: CategoryExample[] = [
  { category: 'fukusai', sv: 1, examples: ['サラダ', 'お浸し'] },
  { category: 'fukusai', sv: 2, examples: ['煮物', '炒め物'] },
  { category: 'shusai', sv: 1, examples: ['納豆'] },
];

describe('suggestionsFor（不足を埋める一品 #30）', () => {
  it('不足でない区分には候補を出さない', () => {
    expect(suggestionsFor(balance({ total: 5, status: 'ok' }), EXAMPLES)).toEqual([]);
    expect(suggestionsFor(balance({ total: 7, status: 'over' }), EXAMPLES)).toEqual([]);
  });

  it('不足量に近い SV を先に出す（あと2つなら2つの料理が先）', () => {
    const result = suggestionsFor(balance({ total: 3 }), EXAMPLES);
    expect(result.map((s) => s.dishName)).toEqual(['煮物', '炒め物', 'サラダ']);
  });

  it('不足量との差が同じなら小さい SV を先に出す', () => {
    // あと 1.5 つ: 1 と 2 はどちらも差 0.5 → 1 が先
    const result = suggestionsFor(balance({ total: 3.5, range: { min: 5, max: 6 } }), EXAMPLES);
    expect(result[0]).toEqual({ category: 'fukusai', sv: 1, dishName: 'サラダ' });
  });

  it('足すと目標の上限を超える料理は候補にしない', () => {
    // あと1つ・上限まで1つ: 2つの料理は過剰を作るので出さない
    const result = suggestionsFor(balance({ total: 4, range: { min: 5, max: 5 } }), EXAMPLES);
    expect(result.every((s) => s.sv <= 1)).toBe(true);
    expect(result.map((s) => s.dishName)).toEqual(['サラダ', 'お浸し']);
  });

  it('上限内に収まる料理が無ければ空', () => {
    const result = suggestionsFor(
      balance({ category: 'shusai', total: 2.5, range: { min: 3, max: 3 } }),
      EXAMPLES,
    );
    expect(result).toEqual([]);
  });

  it('他の区分の料理は混ざらない・件数は上限で切る', () => {
    const result = suggestionsFor(balance({ total: 0 }), EXAMPLES, 2);
    expect(result).toHaveLength(2);
    expect(result.every((s) => s.category === 'fukusai')).toBe(true);
  });

  it('実データ: 料理例のある全区分で、ゼロからの不足に候補が出る', () => {
    for (const category of ['shushoku', 'fukusai', 'shusai', 'milk', 'fruit'] as const) {
      const result = suggestionsFor(
        balance({ category, total: 0, range: { min: 2, max: 3 } }),
      );
      expect(result.length, category).toBeGreaterThan(0);
    }
  });
});
