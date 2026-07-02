import { describe, expect, it } from 'vitest';
import { addDaysIso } from './date';
import {
  addDay,
  addEntry,
  addIngredient,
  AMOUNT_MAX,
  canAddDay,
  createDay,
  createEmptyPlan,
  createEntry,
  createIngredient,
  groupEntriesByMeal,
  hasDayWithDate,
  MAX_DAYS,
  MEAL_ORDER,
  nextDate,
  normalizeAmount,
  normalizePlan,
  normalizeSv,
  PLAN_VERSION,
  removeDay,
  removeEntry,
  removeIngredient,
  setDayDate,
  setTargetTier,
  SV_MAX,
  SV_STEP,
  updateEntry,
} from './plan';
import type { Plan } from './types';

const BASE_DATE = '2026-07-01';

/** 与えた日数ぶんの日（day-0 = 7/1、day-1 = 7/2 …）を持つ plan を組むヘルパー。 */
function planWithDays(count: number): Plan {
  let plan = createEmptyPlan('basic');
  for (let i = 0; i < count; i++) {
    plan = addDay(plan, createDay(`day-${i}`, addDaysIso(BASE_DATE, i)));
  }
  return plan;
}

describe('createEmptyPlan', () => {
  it('version と targetTier を持つ空 plan を返す', () => {
    const plan = createEmptyPlan('high');
    expect(plan).toEqual({ version: PLAN_VERSION, targetTier: 'high', days: [] });
  });
});

describe('setTargetTier', () => {
  it('targetTier だけを差し替え、元 plan を破壊しない', () => {
    const plan = createEmptyPlan('basic');
    const next = setTargetTier(plan, 'low');
    expect(next.targetTier).toBe('low');
    expect(plan.targetTier).toBe('basic');
    expect(next).not.toBe(plan);
  });
});

describe('addDay / canAddDay / MAX_DAYS', () => {
  it('日を追加する（date で識別する）', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('d1', '2026-07-01'));
    expect(plan.days).toHaveLength(1);
    expect(plan.days[0]).toEqual({ id: 'd1', date: '2026-07-01', entries: [] });
  });

  it('日付順（昇順）に並べ替えて挿入する（追加順に依らない）', () => {
    let plan = addDay(createEmptyPlan('basic'), createDay('later', '2026-07-05'));
    plan = addDay(plan, createDay('earlier', '2026-07-02'));
    expect(plan.days.map((d) => d.id)).toEqual(['earlier', 'later']);
  });

  it('同じ日付の日は追加しない（no-op で同一参照を返す）', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('d1', '2026-07-01'));
    const after = addDay(plan, createDay('dup', '2026-07-01'));
    expect(after.days).toHaveLength(1);
    expect(after).toBe(plan);
  });

  it(`${MAX_DAYS} 日を超えては追加しない（no-op で同一参照を返す）`, () => {
    const full = planWithDays(MAX_DAYS);
    expect(canAddDay(full)).toBe(false);
    const after = addDay(full, createDay('overflow', '2027-01-01'));
    expect(after.days).toHaveLength(MAX_DAYS);
    expect(after).toBe(full);
  });

  it('上限未満なら追加できる', () => {
    const plan = planWithDays(MAX_DAYS - 1);
    expect(canAddDay(plan)).toBe(true);
    expect(addDay(plan, createDay('x', '2027-01-01')).days).toHaveLength(MAX_DAYS);
  });

  it('不正な日付（5桁年など）の日は追加しない（保存データ汚染を防ぐ・no-op で同一参照）', () => {
    const plan = createEmptyPlan('basic');
    const after = addDay(plan, createDay('bad', '10000-01-01'));
    expect(after).toBe(plan);
    expect(after.days).toHaveLength(0);
  });
});

describe('removeDay / setDayDate', () => {
  it('指定した日を除去する', () => {
    const plan = planWithDays(3);
    const after = removeDay(plan, 'day-1');
    expect(after.days.map((d) => d.id)).toEqual(['day-0', 'day-2']);
  });

  it('最後の1日も除去でき、空 plan になる（ドメイン上は正当。≥1 は UI 責務）', () => {
    const plan = planWithDays(1);
    expect(removeDay(plan, 'day-0').days).toEqual([]);
  });

  it('日付を更新し、日付順へ並べ替える', () => {
    const plan = planWithDays(3); // 7/1, 7/2, 7/3
    const after = setDayDate(plan, 'day-0', '2026-07-10'); // 7/1 → 7/10（末尾へ）
    expect(after.days[0].date).toBe('2026-07-02');
    expect(after.days.map((d) => d.id)).toEqual(['day-1', 'day-2', 'day-0']);
  });

  it('他の日と同じ日付には変更しない（一意を保つ・no-op で同一参照）', () => {
    const plan = planWithDays(3);
    const after = setDayDate(plan, 'day-0', '2026-07-02'); // day-1 と衝突
    expect(after).toBe(plan);
  });

  it('不正な日付・空文字には変更しない（date 必須・no-op で同一参照）', () => {
    const plan = planWithDays(1);
    expect(setDayDate(plan, 'day-0', '10000-01-01')).toBe(plan);
    expect(setDayDate(plan, 'day-0', '')).toBe(plan);
  });
});

describe('hasDayWithDate', () => {
  it('その日付を持つ日があれば true（exceptId は除外）', () => {
    const days = planWithDays(2).days; // day-0(7/1), day-1(7/2)
    expect(hasDayWithDate(days, '2026-07-01')).toBe(true);
    expect(hasDayWithDate(days, '2026-07-09')).toBe(false);
    expect(hasDayWithDate(days, '2026-07-01', 'day-0')).toBe(false); // 自分は除外
  });
});

describe('normalizePlan（同期取り込みの安全化）', () => {
  it('日付順へ並べ替える', () => {
    const plan: Plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'b', date: '2026-07-03', entries: [] },
        { id: 'a', date: '2026-07-01', entries: [] },
      ],
    };
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('重複日付は先勝ちで2件目以降を落とす', () => {
    const plan: Plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'first', date: '2026-07-01', entries: [] },
        { id: 'dup', date: '2026-07-01', entries: [] },
      ],
    };
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['first']);
  });

  it('壊れた/欠落した日付を持つ日を落とし、健全な日は残す', () => {
    const plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'good', date: '2026-07-01', entries: [] },
        { id: 'bad', date: '10000-01-01', entries: [] },
        { id: 'missing', entries: [] }, // date 欠落（untrusted な同期データ想定）
      ],
    } as unknown as Plan;
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['good']);
  });
});

describe('nextDate', () => {
  it('日が無ければ today を返す', () => {
    expect(nextDate([], '2026-07-10')).toBe('2026-07-10');
  });

  it('既存の最も新しい日付の翌日を返す（today は無視）', () => {
    expect(nextDate(planWithDays(3).days, '2026-01-01')).toBe('2026-07-04');
  });
});

describe('normalizeSv', () => {
  it('0.5 刻みへ丸める', () => {
    expect(normalizeSv(1.3)).toBe(1.5);
    expect(normalizeSv(1.24)).toBe(1);
    expect(normalizeSv(2)).toBe(2);
  });

  it('下限 SV_STEP・上限 SV_MAX にクランプする', () => {
    expect(normalizeSv(0)).toBe(SV_STEP);
    expect(normalizeSv(-3)).toBe(SV_STEP);
    expect(normalizeSv(9999)).toBe(SV_MAX);
  });

  it('NaN は下限に倒す', () => {
    expect(normalizeSv(Number('abc'))).toBe(SV_STEP);
  });
});

describe('normalizeAmount', () => {
  it('小数3桁へ丸める', () => {
    expect(normalizeAmount(0.12345)).toBe(0.123);
    expect(normalizeAmount(200)).toBe(200);
  });

  it('0 以下・NaN は 0（呼び出し側が弾く前提）', () => {
    expect(normalizeAmount(0)).toBe(0);
    expect(normalizeAmount(-5)).toBe(0);
    expect(normalizeAmount(Number('abc'))).toBe(0);
  });

  it('上限 AMOUNT_MAX にクランプする', () => {
    expect(normalizeAmount(AMOUNT_MAX * 10)).toBe(AMOUNT_MAX);
  });
});

describe('createEntry / groupEntriesByMeal（食事の区切り）', () => {
  it('createEntry は meal を渡した時だけ meal を持つ', () => {
    expect(createEntry('e1', 'shushoku', 1, 'ごはん')).not.toHaveProperty('meal');
    expect(createEntry('e2', 'shushoku', 1, 'ごはん', 'dinner').meal).toBe('dinner');
  });

  it('朝・昼・夜・その他(undefined) の順で、全エントリをちょうど1グループに割り当てる', () => {
    const entries = [
      createEntry('a', 'shushoku', 1, '朝ごはん', 'breakfast'),
      createEntry('b', 'shusai', 2, '焼き魚', 'dinner'),
      createEntry('c', 'fruit', 1, 'みかん'), // meal 未指定
    ];
    const groups = groupEntriesByMeal(entries);
    expect(groups.map((g) => g.meal)).toEqual(MEAL_ORDER);
    expect(groups.find((g) => g.meal === 'breakfast')?.entries.map((e) => e.id)).toEqual(['a']);
    expect(groups.find((g) => g.meal === 'dinner')?.entries.map((e) => e.id)).toEqual(['b']);
    expect(groups.find((g) => g.meal === undefined)?.entries.map((e) => e.id)).toEqual(['c']);
    // 総数保存（全エントリがどこかの1グループに入る）。
    expect(groups.reduce((n, g) => n + g.entries.length, 0)).toBe(entries.length);
  });
});

describe('updateEntry', () => {
  it('sv/dishName を差し替え、id と ingredients は保持する', () => {
    let plan = addEntry(planWithDays(1), 'day-0', createEntry('e1', 'shusai', 3, '生姜焼き'));
    plan = addIngredient(plan, 'day-0', 'e1', createIngredient('豚肉', 200, 'g'));
    const after = updateEntry(plan, 'day-0', 'e1', { sv: 2.5, dishName: '豚のしょうが焼き' });
    expect(after.days[0].entries[0]).toEqual({
      id: 'e1',
      category: 'shusai',
      sv: 2.5,
      dishName: '豚のしょうが焼き',
      ingredients: [{ name: '豚肉', amount: 200, unit: 'g' }],
    });
  });
});

describe('addEntry / removeEntry', () => {
  const base = planWithDays(1);

  it('エントリを対象の日に追加する', () => {
    const after = addEntry(base, 'day-0', createEntry('e1', 'shushoku', 1.5, 'ごはん中盛り'));
    expect(after.days[0].entries).toHaveLength(1);
    expect(after.days[0].entries[0]).toEqual({
      id: 'e1',
      category: 'shushoku',
      sv: 1.5,
      dishName: 'ごはん中盛り',
    });
  });

  it('エントリを除去する', () => {
    const withEntry = addEntry(base, 'day-0', createEntry('e1', 'fruit', 1, 'みかん'));
    const after = removeEntry(withEntry, 'day-0', 'e1');
    expect(after.days[0].entries).toHaveLength(0);
  });

  it('エントリに食材を追加/除去する（位置指定）', () => {
    let plan = addEntry(base, 'day-0', createEntry('e1', 'shusai', 3, '生姜焼き'));
    plan = addIngredient(plan, 'day-0', 'e1', createIngredient('豚肉', 200, 'g'));
    plan = addIngredient(plan, 'day-0', 'e1', createIngredient('生姜', 1, 'かけ'));
    expect(plan.days[0].entries[0].ingredients).toEqual([
      { name: '豚肉', amount: 200, unit: 'g' },
      { name: '生姜', amount: 1, unit: 'かけ' },
    ]);
    const after = removeIngredient(plan, 'day-0', 'e1', 0);
    expect(after.days[0].entries[0].ingredients).toEqual([{ name: '生姜', amount: 1, unit: 'かけ' }]);
  });

  it('元 plan / 元 day を破壊しない（不変更新）', () => {
    const after = addEntry(base, 'day-0', createEntry('e1', 'milk', 1, '牛乳'));
    expect(base.days[0].entries).toHaveLength(0);
    expect(after).not.toBe(base);
    expect(after.days[0]).not.toBe(base.days[0]);
  });
});
