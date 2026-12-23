import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  archivedDays,
  createDay,
  createEmptyPlan,
  createEntry,
  defaultImportStart,
  hasArchiveRoomForImport,
  importDays,
  isImportStart,
  MAX_ARCHIVE,
} from './index';
import type { Day, Plan } from './index';

function recorded(id: string, date?: string): Day {
  const entry = createEntry(`${id}-e`, { category: 'shusai', sv: 1, dishName: '納豆' });
  return { ...createDay(id, { label: id, date }), entries: [entry] };
}
const planOf = (days: Day[], archive?: Day[]): Plan => ({ ...createEmptyPlan('basic'), days, archive });
const week = Array.from({ length: 7 }, (_, i) => recorded(`new${i}`, addDaysIso('2026-12-24', i)));
const archiveOf = (n: number) => Array.from({ length: n }, (_, i) => recorded(`old${i}`));

describe('importDays', () => {
  it('記録済みの日はアーカイブへ移し、空の日は捨てて入れ替える', () => {
    const mine = recorded('mine', '2026-12-24');
    const old = recorded('old', '2026-12-01');
    const plan = planOf([mine, createDay('empty', { label: '空', date: '2026-12-25' })], [old]);
    const after = importDays(plan, week);
    expect(after.days).toEqual(week);
    expect(after.archive).toEqual([old, mine]);
  });

  it('アーカイブがちょうど上限に収まるなら取り込む', () => {
    const after = importDays(planOf([recorded('mine')], archiveOf(MAX_ARCHIVE - 1)), week);
    expect(after.days).toEqual(week);
    expect(archivedDays(after)).toHaveLength(MAX_ARCHIVE);
  });

  it('古いアーカイブが消えるときは取り込まない', () => {
    const plan = planOf([recorded('mine')], archiveOf(MAX_ARCHIVE));
    expect(hasArchiveRoomForImport(plan)).toBe(false);
    expect(importDays(plan, week)).toBe(plan);
  });

  it('アーカイブが満杯でも、退避する記録が無ければ取り込む', () => {
    const plan = planOf([createDay('empty', { label: '空' })], archiveOf(MAX_ARCHIVE));
    expect(importDays(plan, week).archive).toEqual(plan.archive);
    expect(importDays(plan, week).days).toEqual(week);
  });

  it.each([
    ['空', []],
    ['日付の重複', [week[0], { ...week[1], date: week[0].date }]],
    ['不正な日付', [recorded('bad', '2026-02-30')]],
    ['上限超え', [...week, recorded('eighth', '2027-01-20')]],
  ])('そのまま入れられない日は、元の記録に触れず断る（%s）', (_, days) => {
    const plan = planOf([recorded('mine')]);
    expect(importDays(plan, days)).toBe(plan);
  });
});

describe('defaultImportStart', () => {
  const today = '2026-12-23';

  it('記録が無ければ今日。空の日は記録に数えない', () => {
    expect(defaultImportStart(planOf([createDay('d', { label: '1日目', date: today })]), today)).toBe(today);
  });

  it('編集中・アーカイブの記録と、7日分が重ならない日まで進める', () => {
    const plan = planOf([recorded('a', '2026-12-29')], [recorded('b', today), recorded('c', '2027-01-05')]);
    expect(defaultImportStart(plan, today)).toBe('2027-01-06');
  });

  it('間が7日空いていれば、その間に入れる', () => {
    const plan = planOf([recorded('a', today), recorded('b', '2026-12-31')]);
    expect(defaultImportStart(plan, today)).toBe('2026-12-24');
  });

  it('端末時計が範囲外なら決めない', () => {
    expect(defaultImportStart(planOf([]), '1999-12-31')).toBeUndefined();
    expect(defaultImportStart(planOf([]), '10000-01-01')).toBeUndefined();
  });
});

describe('isImportStart', () => {
  it('7日目まで保存できる日だけを通す', () => {
    expect(isImportStart('2026-12-23')).toBe(true);
    expect(isImportStart('9999-12-25')).toBe(true);
    expect(isImportStart('9999-12-26')).toBe(false);
    expect(isImportStart('')).toBe(false);
  });
});
