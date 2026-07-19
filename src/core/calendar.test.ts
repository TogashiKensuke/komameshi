import { describe, expect, it } from 'vitest';
import {
  clampMonth,
  countUndatedDays,
  createDay,
  createEmptyPlan,
  createEntry,
  dayOfMonth,
  indexDaysByDate,
  isSameMonth,
  monthGrid,
  monthOf,
  shiftMonth,
} from './index';
import type { Plan } from './index';

describe('monthOf / dayOfMonth / isSameMonth', () => {
  it('ISO 日付から年月・日を取り出す', () => {
    expect(monthOf('2026-07-19')).toEqual({ year: 2026, month: 7 });
    expect(dayOfMonth('2026-07-19')).toBe(19);
    expect(dayOfMonth('2026-07-01')).toBe(1); // ゼロ埋めを剥がす
  });

  it('年month 両方が一致したときだけ同月', () => {
    expect(isSameMonth({ year: 2026, month: 7 }, { year: 2026, month: 7 })).toBe(true);
    expect(isSameMonth({ year: 2026, month: 7 }, { year: 2026, month: 8 })).toBe(false);
    expect(isSameMonth({ year: 2025, month: 7 }, { year: 2026, month: 7 })).toBe(false);
  });
});

describe('clampMonth', () => {
  it('表示範囲内はそのまま、外は端へ丸める（端末時計が範囲外でも壊れない）', () => {
    expect(clampMonth({ year: 2026, month: 7 })).toEqual({ year: 2026, month: 7 });
    expect(clampMonth({ year: 1999, month: 12 })).toEqual({ year: 2000, month: 1 });
    expect(clampMonth({ year: 10000, month: 1 })).toEqual({ year: 9999, month: 12 });
  });
});

describe('countUndatedDays', () => {
  it('日付なしの日を編集中・退避済みに分けて数える（手当てが違うので合計しない）', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [createDay('u1', { label: '1日目' }), createDay('d1', { label: '2日目', date: '2026-07-01' })],
      archive: [createDay('a1', { label: '3日目' }), createDay('a2', { label: '4日目' })],
    };
    expect(countUndatedDays(plan)).toEqual({ active: 1, archived: 2 });
  });

  it('archive が無くても数えられる', () => {
    expect(countUndatedDays(createEmptyPlan('basic'))).toEqual({ active: 0, archived: 0 });
  });
});

describe('shiftMonth', () => {
  it('前後に移動し、年をまたぐ', () => {
    expect(shiftMonth({ year: 2026, month: 7 }, 1)).toEqual({ year: 2026, month: 8 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 7 }, -12)).toEqual({ year: 2025, month: 7 });
  });

  it('表示範囲（date.ts の ISO_DATE_MIN/MAX の月）で頭打ちになる', () => {
    // 頭打ちなら同じ年月が返る＝呼び出し側は isSameMonth で移動不可を判定できる。
    expect(shiftMonth({ year: 2000, month: 1 }, -1)).toEqual({ year: 2000, month: 1 });
    expect(shiftMonth({ year: 9999, month: 12 }, 1)).toEqual({ year: 9999, month: 12 });
  });
});

describe('monthGrid', () => {
  it('日曜始まりで、前後の月から埋めて各週を7日にする', () => {
    // 2026-07-01 は水曜 → 前月から 日月火 の3日を埋める。
    const weeks = monthGrid({ year: 2026, month: 7 });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toBe('2026-06-28'); // 週の先頭は日曜
    expect(weeks[0][3]).toBe('2026-07-01');
    expect(weeks.flat()).toContain('2026-07-31');
    expect(weeks.flat().at(-1)).toBe('2026-08-01'); // 末尾は翌月ぶんで土曜まで埋まる
  });

  it('1日が日曜の月は前月ぶんを足さない', () => {
    // 2026-02-01 は日曜。28日 = ちょうど4週。
    const weeks = monthGrid({ year: 2026, month: 2 });
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0]).toBe('2026-02-01');
    expect(weeks.flat().at(-1)).toBe('2026-02-28');
  });

  it('週数は月によって変わる（固定6週にしない）', () => {
    // 2026-08-01 は土曜 → 先頭週に1日だけ + 31日 で6週になる。
    expect(monthGrid({ year: 2026, month: 8 })).toHaveLength(6);
    expect(monthGrid({ year: 2026, month: 7 })).toHaveLength(5);
  });

  it('うるう年の2月を正しい日数で埋める', () => {
    expect(monthGrid({ year: 2024, month: 2 }).flat()).toContain('2024-02-29'); // うるう年
    expect(monthGrid({ year: 2026, month: 2 }).flat()).not.toContain('2026-02-29');
    expect(monthGrid({ year: 2000, month: 2 }).flat()).toContain('2000-02-29'); // 400年ルール
  });

  it('表示範囲の端では埋めセルが範囲外の日付になる（読むだけなので許容する）', () => {
    // 書き込み側（addDay/setDayDate）が範囲を担保するので、グリッドの端は丸めずそのまま返す。
    // 端の月で埋めセルを消すと週が7日でなくなるため、この挙動をここで固定しておく。
    expect(monthGrid({ year: 2000, month: 1 })[0][0]).toBe('1999-12-26');
    expect(monthGrid({ year: 9999, month: 12 }).flat().at(-1)).toBe('10000-01-01');
  });
});

describe('indexDaysByDate', () => {
  const dated = (id: string, date: string) => createDay(id, { label: id, date });

  it('アクティブとアーカイブを日付で横断して引ける', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [dated('a', '2026-07-19')],
      archive: [dated('old', '2026-07-01')],
    };
    const byDate = indexDaysByDate(plan);
    expect(byDate.get('2026-07-19')?.map((r) => [r.day.id, r.source])).toEqual([['a', 'active']]);
    expect(byDate.get('2026-07-01')?.map((r) => [r.day.id, r.source])).toEqual([['old', 'archive']]);
    expect(byDate.get('2026-07-02')).toBeUndefined();
  });

  it('同じ日付が複数あるときはアクティブ→アーカイブ新しい順で並べる', () => {
    // 日付一意はアクティブ内だけの不変条件なので、archive には同じ日付が複数入り得る。
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [dated('active', '2026-07-01')],
      archive: [dated('older', '2026-07-01'), dated('newer', '2026-07-01')],
    };
    expect(indexDaysByDate(plan).get('2026-07-01')?.map((r) => r.day.id)).toEqual([
      'active',
      'newer', // archive は末尾が新しい → 新しい順
      'older',
    ]);
  });

  it('日付なしの日は含めない（カレンダーに置き場が無い）', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [createDay('undated', { label: '1日目' })],
      archive: [createDay('arc-undated', { label: '2日目' })],
    };
    expect(indexDaysByDate(plan).size).toBe(0);
  });

  it('archive が無い plan でも動く', () => {
    const plan: Plan = { ...createEmptyPlan('basic'), days: [dated('a', '2026-07-19')] };
    expect(indexDaysByDate(plan).size).toBe(1);
  });

  it('引ける Day は元の entries を保つ（表示側が中身を出せる）', () => {
    const day = { ...dated('a', '2026-07-19'), entries: [createEntry('e1', { category: 'shushoku', sv: 1, dishName: 'ごはん' })] };
    const plan: Plan = { ...createEmptyPlan('basic'), days: [day] };
    expect(indexDaysByDate(plan).get('2026-07-19')?.[0].day.entries[0].dishName).toBe('ごはん');
  });
});
