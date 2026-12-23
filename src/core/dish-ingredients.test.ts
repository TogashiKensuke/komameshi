import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  DISH_INGREDIENTS,
  dishSv,
  findCalculatorItem,
  SALE_INGREDIENTS,
  SEASONAL_INGREDIENTS,
} from './index';

const rows = Object.entries(DISH_INGREDIENTS);
const allIngredients = rows.flatMap(([, ingredients]) => ingredients);
const saleNames = Object.values(SALE_INGREDIENTS).flat();

describe('料理ごとの食材データ（#41）', () => {
  it('早見表か料理例に実在する料理だけを持つ（SV をここで作らない）', () => {
    for (const [name] of rows) expect(findCalculatorItem(name), name).toBeDefined();
  });

  it('どの料理にも食材があり、量は正の数', () => {
    for (const [name, ingredients] of rows) {
      expect(ingredients.length, name).toBeGreaterThan(0);
      for (const i of ingredients) expect(i.amount, `${name} ${i.name}`).toBeGreaterThan(0);
    }
  });

  it('同じ食材は同じ単位で書く（買い物リストで1行にまとまる）', () => {
    const units = new Map<string, string>();
    for (const { name, unit } of allIngredients) {
      expect(units.get(name) ?? unit, name).toBe(unit);
      units.set(name, unit);
    }
  });

  it('野菜の合計が、公式の目安「副菜1つ＝約70g」に料理の副菜SVを掛けた量と合う', () => {
    for (const [name, ingredients] of rows) {
      const grams = ingredients
        .filter((i) => SALE_INGREDIENTS.vegetable.includes(i.name))
        .reduce((sum, i) => sum + i.amount, 0);
      const fukusai = dishSv(findCalculatorItem(name)!, 'fukusai');
      if (fukusai === 0) expect(grams, name).toBeLessThan(70);
      else expect(Math.abs(grams / fukusai - 70), `${name} ${grams}g`).toBeLessThanOrEqual(10);
    }
  });

  it('選択肢の食材は重複せず、必ずどれかの料理で使う', () => {
    expect(new Set(saleNames).size).toBe(saleNames.length);
    const used = new Set(allIngredients.map((i) => i.name));
    for (const name of saleNames) expect(used.has(name), name).toBe(true);
  });

  it('選択肢に出さない食材は、常備しがちなものだけ（選択肢への足し忘れを落とす）', () => {
    const hidden = new Set(allIngredients.map((i) => i.name).filter((name) => !saleNames.includes(name)));
    expect([...hidden].sort()).toEqual(
      [
        '米',
        '食パン（6枚切り）',
        'スパゲッティ（乾麺）',
        'うどん（ゆで）',
        'そば（乾麺）',
        'ギョーザの皮',
        '乾燥わかめ',
      ].sort(),
    );
  });

  it('時期の限られる食材は、選択肢に実在する名前で書く', () => {
    for (const name of SEASONAL_INGREDIENTS) expect(saleNames, name).toContain(name);
  });

  it('5区分すべてに、使える料理がある', () => {
    for (const category of CATEGORIES) {
      expect(rows.some(([name]) => dishSv(findCalculatorItem(name)!, category) > 0), category).toBe(true);
    }
  });
});
