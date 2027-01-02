import { describe, expect, it } from 'vitest';
import { addDaysIso, ISO_DATE_MAX } from './date';
import {
  addDay,
  addEntry,
  addIngredient,
  AMOUNT_MAX,
  archiveDay,
  archivedDaysNewestFirst,
  archiveSnapshot,
  canAddDay,
  copyDayEntries,
  createDay,
  createEmptyPlan,
  createEntry,
  createIngredient,
  deleteArchivedDay,
  ensureAtLeastOneDay,
  groupEntriesByMeal,
  hasDayWithDate,
  isArchiveFull,
  MAX_ARCHIVE,
  MAX_DAYS,
  MEAL_ORDER,
  nextDayLabel,
  nextDayLabelForPlan,
  newDayDefaults,
  nextEvictedArchiveDay,
  normalizeAmount,
  normalizePlan,
  normalizeSv,
  PLAN_VERSION,
  removeDay,
  removeEntry,
  removeIngredient,
  restoreEntry,
  restoreDay,
  setDayDate,
  setTargetTier,
  SV_MAX,
  SV_STEP,
  updateEntry,
} from './plan';
import type { Day, Plan } from './types';

const BASE_DATE = '2026-07-01';

/** 与えた日数ぶんの日（day-0 = 7/1、day-1 = 7/2 …）を持つ plan を組むヘルパー。 */
function planWithDays(count: number): Plan {
  let plan = createEmptyPlan('basic');
  for (let i = 0; i < count; i++) {
    plan = addDay(plan, createDay(`day-${i}`, { label: `${i + 1}日目`, date: addDaysIso(BASE_DATE, i) }));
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
  it('日付ありの日を追加する（label はベースとして持つ）', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('d1', { label: '1日目', date: '2026-07-01' }));
    expect(plan.days).toHaveLength(1);
    expect(plan.days[0]).toEqual({ id: 'd1', label: '1日目', date: '2026-07-01', entries: [] });
  });

  it('日付なしの日を追加する（label のみ）', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('u1', { label: '1日目' }));
    expect(plan.days[0]).toEqual({ id: 'u1', label: '1日目', entries: [] });
  });

  it('日付ありは暦順で先頭、日付なしは末尾（追加順に依らない）', () => {
    let plan = addDay(createEmptyPlan('basic'), createDay('undated', { label: 'メモ' }));
    plan = addDay(plan, createDay('later', { label: 'a', date: '2026-07-05' }));
    plan = addDay(plan, createDay('earlier', { label: 'b', date: '2026-07-02' }));
    expect(plan.days.map((d) => d.id)).toEqual(['earlier', 'later', 'undated']);
  });

  it('同じ日付の日は追加しない（no-op で同一参照）。日付なしは重複チェックしない', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('d1', { label: '1日目', date: '2026-07-01' }));
    expect(addDay(plan, createDay('dup', { label: 'x', date: '2026-07-01' }))).toBe(plan);
    // 日付なしは同一 label でも複数追加できる。
    const withTwoUndated = addDay(addDay(plan, createDay('u1', { label: 'x' })), createDay('u2', { label: 'x' }));
    expect(withTwoUndated.days).toHaveLength(3);
  });

  it(`${MAX_DAYS} 日を超えては追加しない（no-op で同一参照を返す）`, () => {
    const full = planWithDays(MAX_DAYS);
    expect(canAddDay(full)).toBe(false);
    const after = addDay(full, createDay('overflow', { label: 'x', date: '2027-01-01' }));
    expect(after.days).toHaveLength(MAX_DAYS);
    expect(after).toBe(full);
  });

  it('上限未満なら追加できる', () => {
    const plan = planWithDays(MAX_DAYS - 1);
    expect(canAddDay(plan)).toBe(true);
    expect(addDay(plan, createDay('x', { label: 'x', date: '2027-01-01' })).days).toHaveLength(MAX_DAYS);
  });

  it('不正な日付（5桁年など）の日は追加しない（保存データ汚染を防ぐ・no-op で同一参照）', () => {
    const plan = createEmptyPlan('basic');
    const after = addDay(plan, createDay('bad', { label: 'x', date: '10000-01-01' }));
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

  it('不正な日付には変更しない（空文字以外・no-op で同一参照）', () => {
    const plan = planWithDays(1);
    expect(setDayDate(plan, 'day-0', '10000-01-01')).toBe(plan);
  });

  it('空文字で日付をクリアして「日付なしの日」にする（末尾へ）', () => {
    const plan = planWithDays(2); // day-0(7/1), day-1(7/2)
    const after = setDayDate(plan, 'day-0', '');
    expect(after.days.find((d) => d.id === 'day-0')?.date).toBeUndefined();
    expect(after.days.map((d) => d.id)).toEqual(['day-1', 'day-0']); // 日付なしは末尾
  });
});

describe('archiveDay / restoreDay / deleteArchivedDay（#13）', () => {
  it('アクティブな日をアーカイブへ退避する（days から外し archive 末尾へ）', () => {
    const plan = planWithDays(2); // day-0(7/1), day-1(7/2)
    const after = archiveDay(plan, 'day-0');
    expect(after.days.map((d) => d.id)).toEqual(['day-1']);
    expect(after.archive?.map((d) => d.id)).toEqual(['day-0']);
  });

  it('MAX_ARCHIVE 超過は古い方から溢れさせる', () => {
    let plan: Plan = {
      ...createEmptyPlan('basic'),
      archive: Array.from({ length: MAX_ARCHIVE }, (_, i) => createDay(`old-${i}`, { label: `${i}` })),
      days: [createDay('active', { label: '新規' })],
    };
    plan = archiveDay(plan, 'active');
    expect(plan.archive).toHaveLength(MAX_ARCHIVE);
    expect(plan.archive?.[0].id).toBe('old-1'); // old-0 が溢れた
    expect(plan.archive?.at(-1)?.id).toBe('active'); // 新しいのは末尾
  });

  it('アーカイブの日をアクティブへ復元し、archive から取り除く', () => {
    const base = planWithDays(1); // day-0(7/1)
    const withArchive: Plan = { ...base, archive: [createDay('arc', { label: 'メモ', date: '2026-08-01' })] };
    const after = restoreDay(withArchive, 'arc');
    expect(after.days.map((d) => d.id)).toContain('arc');
    expect(after.archive).toEqual([]);
  });

  it('上限到達・日付衝突のときは復元しない（archive に残す・no-op）', () => {
    const full: Plan = { ...planWithDays(MAX_DAYS), archive: [createDay('arc', { label: 'x', date: '2030-01-01' })] };
    expect(restoreDay(full, 'arc')).toBe(full); // 上限で拒否

    const clash: Plan = { ...planWithDays(1), archive: [createDay('arc', { label: 'x', date: '2026-07-01' })] };
    expect(restoreDay(clash, 'arc')).toBe(clash); // 日付が day-0 と衝突
  });

  it('上限未満なら退避しても溢れない（先頭が残る）', () => {
    let plan: Plan = {
      ...createEmptyPlan('basic'),
      archive: Array.from({ length: MAX_ARCHIVE - 1 }, (_, i) => createDay(`old-${i}`, { label: `${i}` })),
      days: [createDay('active', { label: '新規' })],
    };
    expect(nextEvictedArchiveDay(plan)).toBeUndefined();
    expect(isArchiveFull(plan)).toBe(false);
    plan = archiveDay(plan, 'active');
    expect(plan.archive).toHaveLength(MAX_ARCHIVE);
    expect(plan.archive?.[0].id).toBe('old-0'); // 何も落ちていない
  });

  it('上限に達したら、次に溢れる日を名指しできる（消えるのは退避順の先頭）', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      // 退避順（配列順）と日付順をわざとずらす: 先頭 old-0 の日付が一番新しい。
      archive: Array.from({ length: MAX_ARCHIVE }, (_, i) =>
        createDay(`old-${i}`, { label: `${i}`, date: addDaysIso('2026-01-01', MAX_ARCHIVE - i) }),
      ),
      days: [createDay('active', { label: '新規' })],
    };
    expect(isArchiveFull(plan)).toBe(true);
    // 日付が最も古い old-89 ではなく、最も先に退避した old-0 が消える。
    expect(nextEvictedArchiveDay(plan)?.id).toBe('old-0');
    expect(archiveDay(plan, 'active').archive?.some((d) => d.id === 'old-0')).toBe(false);
  });

  it('archiveSnapshot は plan 形式で履歴だけを取り出す（食材・id も保つ無損失の控え）', () => {
    const archived = {
      ...createDay('a1', { label: '先週', date: '2026-06-30' }),
      entries: [
        createEntry('e1', {
          category: 'shusai',
          sv: 2,
          dishName: '生姜焼き',
          ingredients: [createIngredient('豚肉', 200, 'g')],
        }),
      ],
    };
    const plan: Plan = { ...planWithDays(1), archive: [archived] };
    const snapshot = archiveSnapshot(plan);
    expect(snapshot.version).toBe(plan.version);
    expect(snapshot.targetTier).toBe(plan.targetTier);
    expect(snapshot.days).toEqual([]); // アクティブは含めない（履歴の控えなので）
    expect(snapshot.archive?.[0].entries[0].ingredients).toEqual([{ name: '豚肉', amount: 200, unit: 'g' }]);
    // 配列は複製して返す（書き出し前に並べ替え等をしても plan 本体を壊さない）。
    expect(snapshot.archive).not.toBe(plan.archive);
  });

  it('archivedDaysNewestFirst は元配列を破壊しない', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      archive: [createDay('a', { label: 'a' }), createDay('b', { label: 'b' })],
    };
    expect(archivedDaysNewestFirst(plan).map((d) => d.id)).toEqual(['b', 'a']);
    expect(plan.archive?.map((d) => d.id)).toEqual(['a', 'b']); // 呼び出し後も元のまま
  });

  it('アーカイブの日を完全に削除する', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [],
      archive: [createDay('a', { label: 'a' }), createDay('b', { label: 'b' })],
    };
    expect(deleteArchivedDay(plan, 'a').archive?.map((d) => d.id)).toEqual(['b']);
  });
});

describe('copyDayEntries（カレンダーの「この日をコピー」）', () => {
  /** day-0 に2品（うち1品は食材つき）を入れた2日ぶんの plan。 */
  function planWithMeal(): Plan {
    let plan = planWithDays(2);
    plan = addEntry(
      plan,
      'day-0',
      createEntry('e1', { category: 'shushoku', sv: 1, dishName: 'ごはん', meal: 'breakfast' }),
    );
    plan = addEntry(plan, 'day-0', createEntry('e2', { category: 'shusai', sv: 2, dishName: '焼き鮭' }));
    return addIngredient(plan, 'day-0', 'e1', createIngredient('米', 1, '合'));
  }

  const from = (id: string, source: 'active' | 'archive' = 'active') => ({ id, source });

  it('献立を丸ごと別のアクティブな日へ追記する（新しい id で複製）', () => {
    const before = planWithMeal();
    const after = copyDayEntries(before, from('day-0'), 'day-1', ['new-1', 'new-2']);
    const copied = after.days.find((d) => d.id === 'day-1')!.entries;
    expect(copied.map((e) => [e.id, e.dishName])).toEqual([
      ['new-1', 'ごはん'],
      ['new-2', '焼き鮭'],
    ]);
    expect(copied[0].meal).toBe('breakfast');
    expect(copied[0].ingredients).toEqual([{ name: '米', amount: 1, unit: '合' }]);
    // コピー元は変わらない。
    expect(before.days.find((d) => d.id === 'day-0')!.entries.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('既存の献立に「追記」する（置き換えない）', () => {
    let plan = planWithMeal();
    plan = addEntry(plan, 'day-1', createEntry('keep', { category: 'fruit', sv: 1, dishName: 'みかん' }));
    const after = copyDayEntries(plan, from('day-0'), 'day-1', ['n1', 'n2']);
    expect(after.days.find((d) => d.id === 'day-1')!.entries.map((e) => e.id)).toEqual([
      'keep',
      'n1',
      'n2',
    ]);
  });

  it('食材はコピー元と参照を共有しない', () => {
    const after = copyDayEntries(planWithMeal(), from('day-0'), 'day-1', ['n1', 'n2']);
    const source = after.days.find((d) => d.id === 'day-0')!.entries[0];
    const copy = after.days.find((d) => d.id === 'day-1')!.entries[0];
    expect(copy.ingredients).toEqual(source.ingredients);
    expect(copy.ingredients![0]).not.toBe(source.ingredients![0]);
  });

  it('アーカイブの日からもコピーできる（過去の献立を今の日へ）', () => {
    const archived = {
      ...createDay('arc', { label: '先週', date: '2026-06-01' }),
      entries: [createEntry('a1', { category: 'fukusai', sv: 1, dishName: 'ひじき煮' })],
    };
    const plan: Plan = { ...planWithDays(1), archive: [archived] };
    const after = copyDayEntries(plan, from('arc', 'archive'), 'day-0', ['n1']);
    expect(after.days[0].entries.map((e) => [e.id, e.dishName])).toEqual([['n1', 'ひじき煮']]);
    // アーカイブ側は元のまま残る（コピーであって復元ではない）。
    expect(after.archive).toEqual(plan.archive);
  });

  it('id が同じでも出どころが違えば別の日としてコピーできる', () => {
    // normalizePlan が id を一意にするので通常は起きないが、重なっていても source で別の日と見分ける。
    const plan: Plan = {
      ...planWithDays(1), // day-0（アクティブ）
      archive: [
        {
          ...createDay('day-0', { label: '先週', date: '2026-06-01' }),
          entries: [createEntry('a1', { category: 'fukusai', sv: 1, dishName: 'ひじき煮' })],
        },
      ],
    };
    const after = copyDayEntries(plan, from('day-0', 'archive'), 'day-0', ['n1']);
    expect(after.days[0].entries.map((e) => e.dishName)).toEqual(['ひじき煮']);
  });

  it('source で days と archive を撃ち分ける（id が両方に居ても取り違えない）', () => {
    // id が重なる状態をわざと作り、source だけで探す集合が決まることを確かめる。
    const plan: Plan = {
      ...planWithDays(2),
      archive: [
        {
          ...createDay('day-0', { label: '先週', date: '2026-06-01' }),
          entries: [createEntry('a1', { category: 'fukusai', sv: 1, dishName: '履歴の副菜' })],
        },
      ],
    };
    const withMeal = addEntry(
      plan,
      'day-0',
      createEntry('e1', { category: 'fruit', sv: 1, dishName: 'アクティブの果物' }),
    );
    // archive を指定したら、同じ id のアクティブな日ではなく履歴側の献立が複製される。
    const after = copyDayEntries(withMeal, from('day-0', 'archive'), 'day-1', ['n1']);
    expect(after.days.find((d) => d.id === 'day-1')!.entries[0].dishName).toBe('履歴の副菜');
  });

  it('日を増やさない（MAX_DAYS 上限・日付一意に触れない）', () => {
    let plan = planWithDays(MAX_DAYS);
    plan = addEntry(plan, 'day-0', createEntry('e1', { category: 'fruit', sv: 1, dishName: 'りんご' }));
    const after = copyDayEntries(plan, from('day-0'), 'day-1', ['n1']);
    expect(after.days).toHaveLength(MAX_DAYS);
    expect(after.days.find((d) => d.id === 'day-1')!.entries).toHaveLength(1);
  });

  it.each([
    ['コピー元が無い', from('missing'), 'day-1', ['n1', 'n2']],
    ['出どころ違いでコピー元が見つからない', from('day-0', 'archive'), 'day-1', ['n1', 'n2']],
    ['コピー先がアクティブに無い', from('day-0'), 'missing', ['n1', 'n2']],
    ['同じ日への自己コピー（出どころも同じ）', from('day-0'), 'day-0', ['n1', 'n2']],
    ['ids が足りない（部分コピーにしない）', from('day-0'), 'day-1', ['n1']],
    ['ids が多い', from('day-0'), 'day-1', ['n1', 'n2', 'n3']],
    ['ids が重複している（同一 id の entry を作らない）', from('day-0'), 'day-1', ['n1', 'n1']],
  ])('%s ときは plan を変更しない', (_case, source, to, ids) => {
    const plan = planWithMeal();
    expect(copyDayEntries(plan, source, to, ids)).toBe(plan);
  });

  it('コピー元の献立が空なら何もしない', () => {
    const plan = planWithDays(2);
    expect(copyDayEntries(plan, from('day-0'), 'day-1', [])).toBe(plan);
  });
});

describe('newDayDefaults（新しい日の既定値）', () => {
  const dateOf = (plan: Plan, today: string) => newDayDefaults(plan, today).date;

  it('label と date を対で返す（label は archive 横断の一意採番）', () => {
    expect(newDayDefaults(createEmptyPlan('basic'), '2026-07-19')).toEqual({
      label: '1日目',
      date: '2026-07-19',
    });
  });

  it('埋まっている日は飛ばして直近の空き日を返す', () => {
    expect(dateOf(planWithDays(3), BASE_DATE)).toBe('2026-07-04'); // 7/1,7/2,7/3 が埋まっている
  });

  it('間に空きがあればそこを埋める（後ろに伸ばし続けない）', () => {
    let plan = addDay(createEmptyPlan('basic'), createDay('a', { label: 'a', date: '2026-07-01' }));
    plan = addDay(plan, createDay('c', { label: 'c', date: '2026-07-03' }));
    expect(dateOf(plan, '2026-07-01')).toBe('2026-07-02');
  });

  it('アーカイブが使っている日付も避ける（履歴が復元不能になるのを防ぐ）', () => {
    // 同じ日付の日がアクティブにあると restoreDay が拒否される。自動で入る値でそれを起こさない。
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      archive: [createDay('arc', { label: '先週', date: '2026-07-19' })],
    };
    expect(dateOf(plan, '2026-07-19')).toBe('2026-07-20');
  });

  it('日付なしの日は空き判定に影響しない', () => {
    let plan = addDay(createEmptyPlan('basic'), createDay('u', { label: 'メモ' }));
    plan = addDay(plan, createDay('a', { label: 'a', date: '2026-07-19' }));
    expect(dateOf(plan, '2026-07-19')).toBe('2026-07-20');
  });

  it('不正な今日は date なし（捏造しない）', () => {
    expect(dateOf(createEmptyPlan('basic'), 'not-a-date')).toBeUndefined();
  });

  it('表示・保存の範囲外へ出るなら date なし（端末時計が異常でも範囲外の日を作らない）', () => {
    // 下限より前: カレンダーが clampMonth で 2000-01 に丸めるため、作っても永久に表示できない。
    expect(dateOf(createEmptyPlan('basic'), '1985-10-26')).toBeUndefined();
    // 上限ちょうどは可、そこが埋まっていれば翌日は範囲外なので undefined。
    expect(dateOf(createEmptyPlan('basic'), ISO_DATE_MAX)).toBe(ISO_DATE_MAX);
    const edge = addDay(createEmptyPlan('basic'), createDay('e', { label: 'e', date: ISO_DATE_MAX }));
    expect(dateOf(edge, ISO_DATE_MAX)).toBeUndefined();
  });

  it('返す日付は addDay がそのまま受け付ける（不変条件を壊さない）', () => {
    const plan = planWithDays(3);
    const { label, date } = newDayDefaults(plan, BASE_DATE);
    const after = addDay(plan, createDay('new', { label, date }));
    expect(after).not.toBe(plan); // 拒否されない
    expect(after.days.map((d) => d.date)).toContain(date);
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

describe('normalizePlan（同期の取り込みと保存データの読み込みの安全化）', () => {
  it('日付順へ並べ替える', () => {
    const plan: Plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'b', label: 'b', date: '2026-07-03', entries: [] },
        { id: 'a', label: 'a', date: '2026-07-01', entries: [] },
      ],
    };
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('重複日付は先勝ちで2件目以降を落とす', () => {
    const plan: Plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'first', label: 'first', date: '2026-07-01', entries: [] },
        { id: 'dup', label: 'dup', date: '2026-07-01', entries: [] },
      ],
    };
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['first']);
  });

  it('壊れた日付の日だけ落とし、健全な日・日付なしの日は残す', () => {
    const plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'good', date: '2026-07-01', entries: [] },
        { id: 'bad', date: '10000-01-01', entries: [] }, // 不正 date は落とす
        { id: 'undated', label: 'メモ', entries: [] }, // 日付なしは残す
      ],
    } as unknown as Plan;
    expect(normalizePlan(plan).days.map((d) => d.id)).toEqual(['good', 'undated']);
  });

  it('MAX_DAYS 超過は先頭 MAX_DAYS 日に切る（untrusted 対策）', () => {
    const plan: Plan = {
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: Array.from({ length: MAX_DAYS + 3 }, (_, i) => ({
        id: `d${i}`,
        label: `${i + 1}日目`,
        date: addDaysIso('2026-07-01', i),
        entries: [],
      })),
    };
    expect(normalizePlan(plan).days).toHaveLength(MAX_DAYS);
  });
});

describe('normalizePlan（日の id の重なり・#92）', () => {
  const planOf = (days: Day[], archive: Day[] = []): Plan => ({ ...createEmptyPlan('basic'), days, archive });

  it('編集中の id を残し、アーカイブ側に付け直す', () => {
    const after = normalizePlan(planOf([createDay('d1', { label: '編集中' })], [createDay('d1', { label: '退避' })]));
    expect(after.days.map((d) => d.id)).toEqual(['d1']);
    expect(after.archive?.map((d) => [d.id, d.label])).toEqual([['d1-2', '退避']]);
  });

  it('付け直す id は、既にある id を避ける', () => {
    const archive = ['d1', 'd1-2', 'd1'].map((id) => createDay(id, { label: id }));
    expect(normalizePlan(planOf([], archive)).archive?.map((d) => d.id)).toEqual(['d1', 'd1-2', 'd1-3']);
  });

  it('編集中で id も日付も同じ日は、2件目以降の日付を外して残す', () => {
    const date = '2026-01-07';
    const after = normalizePlan(
      planOf([createDay('d1', { label: '焼き魚の日', date }), createDay('d1', { label: '豆腐の日', date })]),
    );
    expect(after.days).toEqual([
      createDay('d1', { label: '焼き魚の日', date }),
      createDay('d1-2', { label: '豆腐の日' }),
    ]);
  });

  it('もう一度通しても変わらない', () => {
    const once = normalizePlan(planOf([createDay('d1', { label: '編集中' })], [createDay('d1', { label: '退避' })]));
    expect(normalizePlan(once)).toEqual(once);
  });
});

describe('nextDayLabel', () => {
  it('全ての日の "N日目" ラベルの最大 + 1 で採番する（自由改名は無視）', () => {
    expect(nextDayLabel([])).toBe('1日目');
    const days = [
      createDay('a', { label: '1日目', date: '2026-07-01' }), // 日付ありでも N日目 なら数える
      createDay('b', { label: '買い出し日' }), // 自由改名は無視
      createDay('c', { label: '3日目' }),
    ];
    expect(nextDayLabel(days)).toBe('4日目');
  });
});

describe('nextDayLabelForPlan（アクティブ＋アーカイブ横断で採番）', () => {
  it('アーカイブ済みの未日付日と label が衝突しない（archive も走査する）', () => {
    const active = addDay(createEmptyPlan('basic'), createDay('a1', { label: '1日目' }));
    const plan: Plan = { ...active, archive: [createDay('r1', { label: '2日目' })] };
    // archive の "2日目" を見ずに採番すると "2日目" が再発行され衝突する。横断採番なら "3日目"。
    expect(nextDayLabelForPlan(plan)).toBe('3日目');
  });

  it('archive が無くてもアクティブのみで採番する', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('a1', { label: '1日目' }));
    expect(nextDayLabelForPlan(plan)).toBe('2日目');
  });
});

describe('ensureAtLeastOneDay（空 plan にまっさらな1日を補充）', () => {
  it('today を渡すと補充日に既定の日付が入る。省略時は日付なし', () => {
    const empty: Plan = { ...createEmptyPlan('basic'), days: [] };
    expect(ensureAtLeastOneDay(empty, { id: 'f1', today: '2026-07-19' }).days[0].date).toBe('2026-07-19');
    expect(ensureAtLeastOneDay(empty, { id: 'f2' }).days[0].date).toBeUndefined();
  });

  it('日付が付けられない時計でも必ず1日は補充する（日付なしへ倒す）', () => {
    // 端末時計が範囲外だと既定日付は undefined になるが、「常に1日以上」は死守する。
    const empty: Plan = { ...createEmptyPlan('basic'), days: [] };
    const after = ensureAtLeastOneDay(empty, { id: 'f1', today: '1985-10-26' });
    expect(after.days).toHaveLength(1);
    expect(after.days[0].date).toBeUndefined();
  });

  it('日が0なら archive 横断で一意な label の1日を補充し、targetTier/archive を保つ', () => {
    const plan: Plan = {
      ...createEmptyPlan('high'),
      days: [],
      archive: [createDay('r1', { label: '1日目' })],
    };
    const after = ensureAtLeastOneDay(plan, { id: 'fresh1' });
    expect(after.days.map((d) => d.id)).toEqual(['fresh1']);
    expect(after.days[0].label).toBe('2日目'); // archive の "1日目" と衝突しない
    expect(after.days[0].entries).toEqual([]);
    expect(after.targetTier).toBe('high');
    expect(after.archive?.map((d) => d.id)).toEqual(['r1']);
  });

  it('日が1つ以上あればそのまま（補充しない・同一参照）', () => {
    const plan = addDay(createEmptyPlan('basic'), createDay('d1', { label: '1日目' }));
    expect(ensureAtLeastOneDay(plan, { id: 'fresh1' })).toBe(plan);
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
  it('createEntry は任意フィールド（meal/recipeUrl）を渡した時だけ持つ', () => {
    const e = createEntry('e1', { category: 'shushoku', sv: 1, dishName: 'ごはん', ingredients: [] });
    expect(e).not.toHaveProperty('meal');
    expect(e).not.toHaveProperty('recipeUrl');
    expect(e).not.toHaveProperty('ingredients'); // 空配列はキーを作らない
    expect(createEntry('e2', { category: 'shushoku', sv: 1, dishName: 'ごはん', meal: 'dinner' }).meal).toBe(
      'dinner',
    );
    expect(
      createEntry('e3', { category: 'shusai', sv: 2, dishName: 'カレー', recipeUrl: 'https://ex.com/r' })
        .recipeUrl,
    ).toBe('https://ex.com/r');
    expect(
      createEntry('e4', {
        category: 'shusai',
        sv: 3,
        dishName: '生姜焼き',
        ingredients: [{ name: '豚肉', amount: 200, unit: 'g' }],
      }).ingredients,
    ).toEqual([{ name: '豚肉', amount: 200, unit: 'g' }]);
  });

  it('朝・昼・夜・その他(undefined) の順で、全エントリをちょうど1グループに割り当てる', () => {
    const entries = [
      createEntry('a', { category: 'shushoku', sv: 1, dishName: '朝ごはん', meal: 'breakfast' }),
      createEntry('b', { category: 'shusai', sv: 2, dishName: '焼き魚', meal: 'dinner' }),
      createEntry('c', { category: 'fruit', sv: 1, dishName: 'みかん' }), // meal 未指定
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
    let plan = addEntry(planWithDays(1), 'day-0', createEntry('e1', { category: 'shusai', sv: 3, dishName: '生姜焼き' }));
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

  it('recipeUrl を差し替える（#14）', () => {
    const plan = addEntry(planWithDays(1), 'day-0', createEntry('e1', { category: 'shusai', sv: 3, dishName: '生姜焼き' }));
    const after = updateEntry(plan, 'day-0', 'e1', { recipeUrl: 'https://ex.com/r' });
    expect(after.days[0].entries[0].recipeUrl).toBe('https://ex.com/r');
  });
});

describe('addEntry / removeEntry', () => {
  const base = planWithDays(1);

  it('エントリを対象の日に追加する', () => {
    const after = addEntry(base, 'day-0', createEntry('e1', { category: 'shushoku', sv: 1.5, dishName: 'ごはん中盛り' }));
    expect(after.days[0].entries).toHaveLength(1);
    expect(after.days[0].entries[0]).toEqual({
      id: 'e1',
      category: 'shushoku',
      sv: 1.5,
      dishName: 'ごはん中盛り',
    });
  });

  it('エントリを除去する', () => {
    const withEntry = addEntry(base, 'day-0', createEntry('e1', { category: 'fruit', sv: 1, dishName: 'みかん' }));
    const after = removeEntry(withEntry, 'day-0', 'e1');
    expect(after.days[0].entries).toHaveLength(0);
  });

  describe('restoreEntry（#86）', () => {
    const dish = (id: string) =>
      createEntry(id, {
        category: 'shusai',
        sv: 2,
        dishName: id,
        meal: 'dinner',
        recipeUrl: 'https://ex.com/r',
        ingredients: [createIngredient('豚肉', 200, 'g')],
      });
    const plan = ['a', 'b', 'c'].reduce((p, id) => addEntry(p, 'day-1', dish(id)), planWithDays(2));

    it.each([0, 1, 2])('%i 番目を消して戻すと、日・位置・食事・食材・レシピ URL が元どおりになる', (index) => {
      const entry = plan.days[1].entries[index];
      expect(restoreEntry(removeEntry(plan, 'day-1', entry.id), 'day-1', entry, index)).toEqual(plan);
    });

    it('位置は同じ食事の中で数える（ほかの食事の料理が先に並んでいてもずれない）', () => {
      const breakfast = { ...dish('x'), meal: 'breakfast' as const };
      const mixed = { ...plan, days: [{ ...plan.days[1], entries: [breakfast, dish('a'), dish('b')] }] };
      expect(restoreEntry(removeEntry(mixed, 'day-1', 'a'), 'day-1', dish('a'), 0)).toEqual(mixed);
    });

    it('同じ料理が既にその日にあれば足さない', () => {
      expect(restoreEntry(plan, 'day-1', plan.days[1].entries[0], 0)).toEqual(plan);
    });

    it('元の位置より日が短くなっていれば末尾に、日が無ければ何もしない', () => {
      const entry = plan.days[1].entries[2];
      expect(restoreEntry(planWithDays(2), 'day-1', entry, 2).days[1].entries).toEqual([entry]);
      expect(restoreEntry(planWithDays(1), 'day-1', entry, 2)).toEqual(planWithDays(1));
    });
  });

  it('エントリに食材を追加/除去する（位置指定）', () => {
    let plan = addEntry(base, 'day-0', createEntry('e1', { category: 'shusai', sv: 3, dishName: '生姜焼き' }));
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
    const after = addEntry(base, 'day-0', createEntry('e1', { category: 'milk', sv: 1, dishName: '牛乳' }));
    expect(base.days[0].entries).toHaveLength(0);
    expect(after).not.toBe(base);
    expect(after.days[0]).not.toBe(base.days[0]);
  });
});
