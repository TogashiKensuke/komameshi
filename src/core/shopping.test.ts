import { describe, expect, it } from 'vitest';
import { addDaysIso } from './date';
import { aggregateShoppingList, toMarkdown } from './shopping';
import type { Ingredient, Plan } from './types';

/** 各 [日][エントリ] の ingredients から複数日の Plan を組むヘルパー。 */
function planWithDays(...days: Ingredient[][][]): Plan {
  return {
    version: 3,
    targetTier: 'basic',
    days: days.map((entries, d) => ({
      id: `d${d}`,
      label: `${d + 1}日目`,
      date: addDaysIso('2026-07-01', d),
      entries: entries.map((ingredients, e) => ({
        id: `d${d}e${e}`,
        category: 'shushoku',
        sv: 1,
        dishName: 'x',
        ingredients,
      })),
    })),
  };
}

/** 単一日の簡易版（各引数が1エントリの ingredients）。 */
function planWith(...ingredientsPerEntry: Ingredient[][]): Plan {
  return planWithDays(ingredientsPerEntry);
}

describe('aggregateShoppingList', () => {
  it('同名・同単位は合算する', () => {
    const plan = planWith(
      [{ name: '米', amount: 0.5, unit: '合' }],
      [{ name: '米', amount: 1, unit: '合' }],
    );
    expect(aggregateShoppingList(plan)).toEqual([{ name: '米', amount: 1.5, unit: '合' }]);
  });

  it('日をまたいでも同名・同単位は合算する', () => {
    const plan = planWithDays(
      [[{ name: '米', amount: 0.5, unit: '合' }]],
      [[{ name: '米', amount: 1, unit: '合' }]],
    );
    expect(aggregateShoppingList(plan)).toEqual([{ name: '米', amount: 1.5, unit: '合' }]);
  });

  it('同名でも単位が違えば別項目（日またぎでも分離）', () => {
    const plan = planWithDays(
      [[{ name: '牛乳', amount: 1, unit: '本' }]],
      [[{ name: '牛乳', amount: 200, unit: 'ml' }]],
    );
    expect(aggregateShoppingList(plan)).toHaveLength(2);
  });

  it('scale 倍率を全項目に掛ける', () => {
    const plan = planWith([{ name: '卵', amount: 2, unit: '個' }]);
    expect(aggregateShoppingList(plan, 3)).toEqual([{ name: '卵', amount: 6, unit: '個' }]);
  });

  it('ingredients が無いエントリは無視する', () => {
    const plan = planWith([], [{ name: '塩', amount: 1, unit: 'g' }]);
    expect(aggregateShoppingList(plan)).toEqual([{ name: '塩', amount: 1, unit: 'g' }]);
  });

  it('浮動小数の加算ノイズを最終結果で丸めて吸収する', () => {
    const plan = planWith(
      [{ name: 'だし', amount: 0.1, unit: 'L' }],
      [{ name: 'だし', amount: 0.2, unit: 'L' }],
    );
    expect(aggregateShoppingList(plan)[0]!.amount).toBe(0.3);
  });
});

describe('toMarkdown', () => {
  it('チェックリスト形式で出力する', () => {
    expect(toMarkdown([{ name: '米', amount: 1.5, unit: '合' }])).toBe('- [ ] 米 1.5合');
  });

  it('空なら明示メッセージを返す', () => {
    expect(toMarkdown([])).toBe('- (食材なし)');
  });
});
