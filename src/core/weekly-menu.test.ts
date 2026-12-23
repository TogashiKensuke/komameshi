import { describe, expect, it } from 'vitest';
import {
  aggregateShoppingList,
  buildWeeklyMenu,
  calculatorDay,
  createEmptyPlan,
  dayBalance,
  DISH_INGREDIENTS,
  dishSv,
  importDays,
  MEALS,
  SALE_INGREDIENTS,
  SEASONAL_INGREDIENTS,
  TIERS,
  unusedSaleIngredients,
  weeklyMenuDays,
} from './index';
import type { MenuDish, TargetTier } from './index';

const ALL = Object.values(SALE_INGREDIENTS).flat();

/** 5区分すべてが目標の範囲に収まり、朝・昼・夕がそろった7日分か。 */
function expectValidWeek(week: MenuDish[][], tier: TargetTier, label: string) {
  expect(week, label).toHaveLength(7);
  for (const [index, dishes] of week.entries()) {
    const off = dayBalance(calculatorDay(dishes), tier).filter((b) => b.status !== 'ok');
    expect(off, `${label} ${index + 1}日目`).toEqual([]);
    for (const meal of MEALS) expect(dishes.some((d) => d.meal === meal), `${label} ${meal}`).toBe(true);
    // 朝と夕のご飯・パンは重なってよい。りんごは、ほかの果物が無い時期だけ朝夕に出る。
    const names = dishes.filter((d) => dishSv(d, 'shushoku') === 0 && d.name !== 'りんご半分').map((d) => d.name);
    expect(new Set(names).size, `${label} ${names}`).toBe(names.length);
  }
}

describe('buildWeeklyMenu', () => {
  it('何も選ばなければ献立を作らない', () => {
    expect(buildWeeklyMenu([], 'basic')).toEqual([]);
  });

  it.each(TIERS)('どの食材を1つだけ選んでも、それを使い、5区分が適量の7日分になる（%s）', (tier) => {
    for (const name of ALL) {
      const week = buildWeeklyMenu([name], tier);
      expectValidWeek(week, tier, name);
      expect(unusedSaleIngredients(week, [name]), name).toEqual([]);
    }
  });

  it.each(TIERS)('複数の食材を選んでも、5区分が適量の7日分になる（%s）', (tier) => {
    for (let start = 0; start < ALL.length; start++) {
      const picked = [0, 7, 15, 23, 31].map((step) => ALL[(start + step) % ALL.length]);
      expectValidWeek(buildWeeklyMenu(picked, tier), tier, picked.join());
    }
    expectValidWeek(buildWeeklyMenu(ALL, tier), tier, '全部');
  });

  it('昼の一皿と夕の主菜は、2日以内に同じものを出さない', () => {
    for (const name of ALL) {
      const week = buildWeeklyMenu([name], 'basic');
      for (const meal of ['lunch', 'dinner'] as const) {
        const mains = week.map((day) => day.find((d) => d.meal === meal)!.name);
        mains.forEach((main, i) => expect(mains.slice(i + 1, i + 3), `${name} ${meal}`).not.toContain(main));
      }
    }
  });

  it('時期の限られる食材は、選んだときだけ使う', () => {
    const ingredientsOf = (selected: string[]) =>
      new Set(buildWeeklyMenu(selected, 'basic').flatMap((day) => day.flatMap((d) => d.ingredients.map((i) => i.name))));
    const withoutSeasonal = ingredientsOf(['キャベツ']);
    for (const name of SEASONAL_INGREDIENTS) {
      expect(withoutSeasonal.has(name), name).toBe(false);
      expect(ingredientsOf([name]).has(name), name).toBe(true);
    }
  });

  it('1品だけ選んでも、その食材を週に2日以上使う', () => {
    for (const name of ALL) {
      const days = buildWeeklyMenu([name], 'basic').filter((day) =>
        day.some((d) => d.ingredients.some((i) => i.name === name)),
      );
      expect(days.length, name).toBeGreaterThanOrEqual(2);
    }
  });

  it('特売でない食材の買い足しを増やしすぎない（減点が無いと平均で約29種類になる）', () => {
    const extras = ALL.map((name) => {
      const used = new Set(buildWeeklyMenu([name], 'basic').flat().flatMap((d) => d.ingredients.map((i) => i.name)));
      return ALL.filter((n) => n !== name && used.has(n)).length;
    });
    expect(extras.reduce((sum, n) => sum + n, 0) / extras.length).toBeLessThanOrEqual(24);
  });

  it('×2 の料理は、SV と食材の量がどちらも2倍になる', () => {
    const rice = buildWeeklyMenu(['キャベツ'], 'high').flat().find((d) => d.name === 'ご飯・小×2')!;
    const [single] = DISH_INGREDIENTS['ご飯・小'];
    expect(rice.sv).toEqual({ shushoku: 2 });
    expect(rice.ingredients).toEqual([{ ...single, amount: single.amount * 2 }]);
  });

  it('同じ選択からは同じ献立ができる', () => {
    expect(buildWeeklyMenu(['キャベツ', '卵'], 'basic')).toEqual(buildWeeklyMenu(['キャベツ', '卵'], 'basic'));
  });
});

describe('unusedSaleIngredients', () => {
  it('献立に入らなかった食材だけを返す', () => {
    const week = buildWeeklyMenu(['キャベツ'], 'basic');
    expect(unusedSaleIngredients(week, ['キャベツ', 'さんま'])).toEqual(['さんま']);
  });
});

describe('weeklyMenuDays', () => {
  const plan = createEmptyPlan('basic');
  function build(week: MenuDish[][], startDate = '2026-12-28') {
    let n = 0;
    return weeklyMenuDays(week, { plan, startDate, newId: () => `id-${n++}` });
  }

  it('開始日から連続した日付と、重ならない id・ラベルを付ける', () => {
    const days = build(buildWeeklyMenu(['キャベツ'], 'basic'));
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(new Set(days.map((d) => d.label)).size).toBe(7);
    const ids = days.flatMap((d) => [d.id, ...d.entries.map((e) => e.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('複数の区分を持つ料理は区分ごとに分け、食材は1回だけ付ける', () => {
    const curry: MenuDish = {
      meal: 'lunch',
      name: 'カレーライス',
      sv: { shushoku: 2, fukusai: 2, shusai: 2 },
      ingredients: [{ name: '米', amount: 0.6, unit: '合' }],
    };
    const [day] = build([[curry]]);
    expect(day.entries.map((e) => [e.category, e.sv, e.meal, e.ingredients?.length ?? 0])).toEqual([
      ['shushoku', 2, 'lunch', 1],
      ['fukusai', 2, 'lunch', 0],
      ['shusai', 2, 'lunch', 0],
    ]);
  });

  it('取り込むと、献立の食材が過不足なく買い物リストにまとまる', () => {
    const week = buildWeeklyMenu(['キャベツ', '豚こま切れ肉'], 'basic');
    const items = aggregateShoppingList(importDays(plan, build(week)));
    const ingredients = week.flat().flatMap((d) => d.ingredients);
    expect(items.map((i) => i.name).sort()).toEqual([...new Set(ingredients.map((i) => i.name))].sort());
    for (const item of items) {
      const total = ingredients.filter((i) => i.name === item.name).reduce((sum, i) => sum + i.amount, 0);
      expect(item.amount, item.name).toBeCloseTo(total);
    }
  });
});
