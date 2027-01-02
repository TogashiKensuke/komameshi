import { describe, expect, it } from 'vitest';
import { archivedDays, createDay, createEmptyPlan, createEntry } from '../core';
import type { Day, Plan } from '../core';
import { planReducer } from './planReducer';
import type { PlanAction } from './planReducer';

// reducer が action を core の純粋操作に正しく橋渡しできているかの結線テスト
//（純ロジックの網羅は plan.test.ts 側。ここは「action → 期待する状態遷移」を1本ずつ確認）。
function planWith1Day(): Plan {
  return { ...createEmptyPlan('basic'), days: [createDay('d1', { label: '1日目', date: '2026-07-01' })] };
}

describe('planReducer', () => {
  it('replacePlan で plan を差し替える（同期の取り込み）', () => {
    const replacement: Plan = { version: 1, targetTier: 'low', days: [] };
    expect(planReducer(planWith1Day(), { type: 'replacePlan', plan: replacement })).toEqual(replacement);
  });

  it('replacePlan は取り込んだ plan を日付順へ正規化する（未ソートを是正）', () => {
    const unsorted: Plan = {
      version: 3,
      targetTier: 'basic',
      days: [
        { id: 'b', label: 'b', date: '2026-07-03', entries: [] },
        { id: 'a', label: 'a', date: '2026-07-01', entries: [] },
      ],
    };
    const after = planReducer(planWith1Day(), { type: 'replacePlan', plan: unsorted });
    expect(after.days.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('replacePlan はローカルの archive を保持する（同期は archive を置き換えない・#13）', () => {
    const local: Plan = { ...planWith1Day(), archive: [createDay('arc', { label: '先週' })] };
    const remote: Plan = { version: 3, targetTier: 'low', days: [] }; // 同期 plan は archive を持たない
    const after = planReducer(local, { type: 'replacePlan', plan: remote });
    expect(after.days).toEqual([]); // 本体は置き換わる
    expect(after.archive?.map((d) => d.id)).toEqual(['arc']); // archive はローカルを保持
  });

  it('setTier で targetTier を差し替える', () => {
    expect(planReducer(createEmptyPlan('basic'), { type: 'setTier', tier: 'high' }).targetTier).toBe(
      'high',
    );
  });

  it('addDay で日付ありの日を追加する', () => {
    const after = planReducer(createEmptyPlan('basic'), {
      type: 'addDay',
      id: 'd1',
      label: '1日目',
      date: '2026-07-01',
    });
    expect(after.days).toHaveLength(1);
    expect(after.days[0].date).toBe('2026-07-01');
  });

  it('addDay で日付なしの日を追加する（label のみ）', () => {
    const after = planReducer(createEmptyPlan('basic'), { type: 'addDay', id: 'u1', label: '1日目' });
    expect(after.days[0]).toEqual({ id: 'u1', label: '1日目', entries: [] });
  });

  it('archiveDay → deleteArchivedDay で退避・完全削除を橋渡しする（#13）', () => {
    // 最後の1日をアーカイブ → 空にせずまっさらな1日(refill1)を補充。d1 はアーカイブへ。
    const archived = planReducer(planWith1Day(), {
      type: 'archiveDay',
      dayId: 'd1',
      refillId: 'refill1',
    });
    expect(archived.days.map((d) => d.id)).toEqual(['refill1']);
    expect(archived.days[0].label).toBe('2日目'); // archive の "1日目" と衝突しない一意採番
    expect(archived.days[0].entries).toEqual([]);
    expect(archived.archive?.map((d) => d.id)).toEqual(['d1']);
    const purged = planReducer(archived, { type: 'deleteArchivedDay', dayId: 'd1' });
    expect(purged.archive).toEqual([]);
  });

  it('複数日のうち1日をアーカイブしても補充しない（空にならないため）', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [
        createDay('d1', { label: '1日目', date: '2026-07-01' }),
        createDay('d2', { label: '2日目', date: '2026-07-02' }),
      ],
    };
    const after = planReducer(plan, { type: 'archiveDay', dayId: 'd1', refillId: 'refill1' });
    expect(after.days.map((d) => d.id)).toEqual(['d2']); // d2 が残り補充なし
    expect(after.archive?.map((d) => d.id)).toEqual(['d1']);
  });

  it('restoreDay でアーカイブの日をアクティブへ戻す（#13）', () => {
    const archived = planReducer(planWith1Day(), {
      type: 'archiveDay',
      dayId: 'd1',
      refillId: 'refill1',
    });
    const restored = planReducer(archived, { type: 'restoreDay', dayId: 'd1' });
    // d1(日付あり) が先頭へ戻り、補充した refill1(日付なし) と共存する。
    expect(restored.days.map((d) => d.id)).toEqual(['d1', 'refill1']);
    expect(restored.archive).toEqual([]);
  });

  it('copyDayEntries でアーカイブの日の献立をアクティブな日へ追記する', () => {
    let plan = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shushoku',
      sv: 1,
      dishName: 'ごはん',
    });
    // d1 を退避 → 補充された refill1 へ、履歴になった d1 の献立をコピーする。
    plan = planReducer(plan, { type: 'archiveDay', dayId: 'd1', refillId: 'refill1' });
    const after = planReducer(plan, {
      type: 'copyDayEntries',
      from: { id: 'd1', source: 'archive' },
      toDayId: 'refill1',
      ids: ['copy1'],
    });
    expect(after.days[0].entries.map((e) => [e.id, e.dishName])).toEqual([['copy1', 'ごはん']]);
    expect(after.archive?.[0].entries.map((e) => e.id)).toEqual(['e1']); // 履歴は残る
  });

  it('copyDayEntries が拒否されたら plan を同一参照で返す（再保存・再描画を誘発しない）', () => {
    // d2 を足して「自己コピー」ガードに引っかからない形にし、出どころ違い（d1 はアクティブなのに
    // archive 指定）でコピー元が見つからないことだけで拒否されるようにする。
    const base = planWith1Day();
    const plan: Plan = { ...base, days: [...base.days, createDay('d2', { label: '2日目' })] };
    const after = planReducer(plan, {
      type: 'copyDayEntries',
      from: { id: 'd1', source: 'archive' },
      toDayId: 'd2',
      ids: ['x'],
    });
    expect(after).toBe(plan);
  });

  it('archiveDay の補充日は「退避後の plan」で日付を決める（いま退避した日と衝突させない）', () => {
    // d1 は 2026-07-01。それを退避した直後に today=2026-07-01 で補充しても、
    // archive の 7/1 を避けて 7/2 が入る（同じ日付だと d1 を復元できなくなるため）。
    const after = planReducer(planWith1Day(), {
      type: 'archiveDay',
      dayId: 'd1',
      refillId: 'refill1',
      today: '2026-07-01',
    });
    expect(after.days.map((d) => [d.id, d.date])).toEqual([['refill1', '2026-07-02']]);
    // 退避した日はそのまま復元できる。
    expect(planReducer(after, { type: 'restoreDay', dayId: 'd1' }).days.map((d) => d.id)).toContain('d1');
  });

  it('setDayDate で日付を更新する', () => {
    const after = planReducer(planWith1Day(), {
      type: 'setDayDate',
      dayId: 'd1',
      date: '2026-07-08',
    });
    expect(after.days[0].date).toBe('2026-07-08');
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

  it('addEntry で recipeUrl を渡すと entry に透過する', () => {
    const added = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shusai',
      sv: 2,
      dishName: 'カレー',
      recipeUrl: 'https://ex.com/r',
    });
    expect(added.days[0].entries[0].recipeUrl).toBe('https://ex.com/r');
  });

  it('addEntry で ingredients を渡すと entry に透過する', () => {
    const added = planReducer(planWith1Day(), {
      type: 'addEntry',
      dayId: 'd1',
      id: 'e1',
      category: 'shusai',
      sv: 2,
      dishName: 'カレー',
      ingredients: [{ name: 'じゃがいも', amount: 2, unit: '個' }],
    });
    expect(added.days[0].entries[0].ingredients).toEqual([{ name: 'じゃがいも', amount: 2, unit: '個' }]);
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

describe('planReducer（アーカイブ済みの日が取り込みで編集中に戻ってきたとき・#92）', () => {
  const dayWith = (dishName: string): Day => ({
    ...createDay('d1', { label: '1日目', date: '2026-01-05' }),
    entries: [createEntry(`e-${dishName}`, { category: 'shusai', sv: 2, dishName })],
  });
  const planOf = (...days: Day[]): Plan => ({ ...createEmptyPlan('basic'), days });
  const dishes = (days: Day[] = []) => days.map((day) => day.entries.map((entry) => entry.dishName).join('、'));
  const expectUniqueIds = (plan: Plan) => {
    const ids = [...plan.days, ...archivedDays(plan)].map((day) => day.id);
    expect(new Set(ids).size).toBe(ids.length);
  };
  const run = (plan: Plan, ...actions: PlanAction[]) => actions.reduce(planReducer, plan);
  const archive: PlanAction = { type: 'archiveDay', dayId: 'd1', refillId: 'refill' };
  const pull = (plan: Plan): PlanAction => ({ type: 'replacePlan', plan });

  /** 焼き魚の日をアーカイブ → 同じ日が編集中に残る内容を取り込み → もう一度アーカイブ。 */
  const archivedTwice = () => run(planOf(dayWith('焼き魚')), archive, pull(planOf(dayWith('豆腐'))), archive);

  it('取り込んでも両方の記録が残り、id は重ならない（編集中の id は変えない）', () => {
    const after = run(planOf(dayWith('焼き魚')), archive, pull(planOf(dayWith('豆腐'))));
    expect(dishes(after.days)).toEqual(['豆腐']);
    expect(dishes(after.archive)).toEqual(['焼き魚']);
    expect(after.days[0].id).toBe('d1');
    expectUniqueIds(after);
  });

  it.each([
    ['古い方', 0, '豆腐'],
    ['新しい方', 1, '焼き魚'],
  ])('2件のうち%sを完全に削除しても、もう1件は残る', (_case, index, rest) => {
    const plan = archivedTwice();
    expect(dishes(plan.archive)).toEqual(['焼き魚', '豆腐']);
    const after = run(plan, { type: 'deleteArchivedDay', dayId: plan.archive![index].id });
    expect(dishes(after.archive)).toEqual([rest]);
  });

  it.each([
    ['古い方', 0, '焼き魚', '豆腐'],
    ['新しい方', 1, '豆腐', '焼き魚'],
  ])('2件のうち%sを復元すると、選んだ方だけが戻り、もう1件はアーカイブに残る', (_case, index, chosen, rest) => {
    const plan = archivedTwice();
    const after = run(plan, { type: 'restoreDay', dayId: plan.archive![index].id });
    expect(dishes(after.days)).toContain(chosen);
    expect(dishes(after.days)).not.toContain(rest);
    expect(dishes(after.archive)).toEqual([rest]);
  });

  it('取り込んだ日の日付を変えてから復元しても、片方の編集がもう片方に入らない', () => {
    const pulled = run(planOf(dayWith('焼き魚')), archive, pull(planOf(dayWith('豆腐'))), {
      type: 'setDayDate',
      dayId: 'd1',
      date: '2026-01-06',
    });
    const restored = run(pulled, { type: 'restoreDay', dayId: pulled.archive![0].id });
    expect(dishes(restored.days)).toEqual(['焼き魚', '豆腐']);
    expectUniqueIds(restored);

    const edited = run(restored, {
      type: 'addEntry',
      dayId: restored.days[0].id,
      id: 'new',
      category: 'fruit',
      sv: 1,
      dishName: 'みかん',
    });
    expect(dishes(edited.days)).toEqual(['焼き魚、みかん', '豆腐']);
  });

  it('取り込みの「元に戻す」で、取り込み後にアーカイブした日が戻ってきても、消えるのは選んだ1件だけ', () => {
    const beforePull = planOf(dayWith('焼き魚'));
    const plan = run(beforePull, pull(planOf(dayWith('豆腐'))), archive, pull(beforePull), archive);
    expect(dishes(plan.archive)).toEqual(['豆腐', '焼き魚']);
    const after = run(plan, { type: 'deleteArchivedDay', dayId: plan.archive![0].id });
    expect(dishes(after.archive)).toEqual(['焼き魚']);
  });

  it('アーカイブと取り込みを何度繰り返しても、記録は減らず id も重ならない', () => {
    const plan = run(archivedTwice(), pull(planOf(dayWith('納豆'))), archive, pull(planOf(dayWith('卵'))));
    expect(dishes(plan.archive)).toEqual(['焼き魚', '豆腐', '納豆']);
    expect(dishes(plan.days)).toEqual(['卵']);
    expectUniqueIds(plan);
  });
});
