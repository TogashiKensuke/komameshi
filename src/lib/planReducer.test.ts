import { describe, expect, it } from 'vitest';
import { createDay, createEmptyPlan } from '../core';
import type { Plan } from '../core';
import { planReducer } from './planReducer';

// reducer が action を core の純粋操作に正しく橋渡しできているかの結線テスト
//（純ロジックの網羅は plan.test.ts 側。ここは「action → 期待する状態遷移」を1本ずつ確認）。
function planWith1Day(): Plan {
  return { ...createEmptyPlan('basic'), days: [createDay('d1', '1日目')] };
}

describe('planReducer', () => {
  it('replacePlan で plan を丸ごと差し替える（同期の取り込み）', () => {
    const replacement: Plan = { version: 1, targetTier: 'low', days: [] };
    expect(planReducer(planWith1Day(), { type: 'replacePlan', plan: replacement })).toBe(replacement);
  });

  it('setTier で targetTier を差し替える', () => {
    expect(planReducer(createEmptyPlan('basic'), { type: 'setTier', tier: 'high' }).targetTier).toBe(
      'high',
    );
  });

  it('addDay で日を追加する', () => {
    const after = planReducer(createEmptyPlan('basic'), { type: 'addDay', id: 'd1', label: '1日目' });
    expect(after.days).toHaveLength(1);
  });

  it('removeDay で日を除去する', () => {
    const after = planReducer(planWith1Day(), { type: 'removeDay', dayId: 'd1' });
    expect(after.days).toHaveLength(0);
  });

  it('setDayLabel で日ラベルを更新する', () => {
    const after = planReducer(planWith1Day(), { type: 'setDayLabel', dayId: 'd1', label: '月曜' });
    expect(after.days[0].label).toBe('月曜');
  });

  it('addEntry → removeEntry の往復でエントリが増減する', () => {
    const added = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shushoku',
      sv: 1.5,
      dishName: 'ごはん中盛り',
    });
    expect(added.days[0].entries).toHaveLength(1);
    const removed = planReducer(added, { type: 'removeEntry', dayId: 'd1', entryId: 'e1' });
    expect(removed.days[0].entries).toHaveLength(0);
  });

  it('addEntry は meal を通し、updateEntry で meal を変更できる', () => {
    let plan = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shushoku',
      sv: 1,
      dishName: '朝ごはん',
      meal: 'breakfast',
    });
    expect(plan.days[0].entries[0].meal).toBe('breakfast');
    plan = planReducer(plan, { type: 'updateEntry', dayId: 'd1', entryId: 'e1', patch: { meal: 'dinner' } });
    expect(plan.days[0].entries[0].meal).toBe('dinner');
  });

  it('updateEntry で sv を差し替え、食材を保持する', () => {
    let plan = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shusai',
      sv: 3,
      dishName: '生姜焼き',
    });
    plan = planReducer(plan, {
      type: 'addIngredient',
      dayId: 'd1',
      entryId: 'e1',
      name: '豚肉',
      amount: 200,
      unit: 'g',
    });
    const after = planReducer(plan, {
      type: 'updateEntry',
      dayId: 'd1',
      entryId: 'e1',
      patch: { sv: 2.5 },
    });
    expect(after.days[0].entries[0].sv).toBe(2.5);
    expect(after.days[0].entries[0].ingredients).toEqual([{ name: '豚肉', amount: 200, unit: 'g' }]);
  });

  it('addIngredient → removeIngredient(index) の往復で食材が増減する', () => {
    let plan = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shusai',
      sv: 3,
      dishName: '生姜焼き',
    });
    plan = planReducer(plan, { type: 'addIngredient', dayId: 'd1', entryId: 'e1', name: '豚肉', amount: 200, unit: 'g' });
    expect(plan.days[0].entries[0].ingredients).toHaveLength(1);
    const after = planReducer(plan, { type: 'removeIngredient', dayId: 'd1', entryId: 'e1', index: 0 });
    expect(after.days[0].entries[0].ingredients).toHaveLength(0);
  });
});
