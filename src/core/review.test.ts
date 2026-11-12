import { describe, expect, it } from 'vitest';
import { addDaysIso, createDay, createEmptyPlan, createEntry, MAX_ARCHIVE, MAX_DAYS, weeklyReview } from './index';
import type { Category, Day, Plan } from './index';

// その日に区分ごとの SV を入れた日を作る（他の区分は 0 ＝不足）。
function dayWith(id: string, date: string | undefined, sv: Partial<Record<Category, number>>): Day {
  const day = createDay(id, { label: id, date });
  day.entries = Object.entries(sv).map(([category, value], i) =>
    createEntry(`${id}-${i}`, { category: category as Category, sv: value!, dishName: 'x' }),
  );
  return day;
}

// 基本形で全区分が適量になる量。
const BALANCED = { shushoku: 6, fukusai: 5, shusai: 4, milk: 2, fruit: 2 };

function plan(days: Day[], archive: Day[] = []): Plan {
  return { ...createEmptyPlan('basic'), days, archive };
}

describe('weeklyReview（週ごとのふり返り #38）', () => {
  it('記録が無ければ 0 日・不足なし・連続 0', () => {
    const review = weeklyReview(plan([createDay('a', { label: 'a', date: '2026-11-12' })]), '2026-11-13');
    expect(review.recordedDays).toBe(0);
    expect(review.mostUnder).toBeNull();
    expect(review.streak).toBe(0);
  });

  it('昨日までの直近7日だけを数え、区分ごとに不足・適量・過剰の日数を出す', () => {
    const review = weeklyReview(
      plan(
        [
          dayWith('a', '2026-11-12', BALANCED),
          dayWith('b', '2026-11-10', { ...BALANCED, fukusai: 2 }),
        ],
        [
          dayWith('c', '2026-11-06', { ...BALANCED, fukusai: 1, shusai: 9 }), // 7日前＝期間内
          dayWith('d', '2026-11-05', { fukusai: 1 }), // 8日前＝期間外
        ],
      ),
      '2026-11-13',
    );
    expect(review.recordedDays).toBe(3);
    const fukusai = review.byCategory.find((row) => row.category === 'fukusai')!;
    expect(fukusai.counts).toEqual({ under: 2, ok: 1, over: 0 });
    const shusai = review.byCategory.find((row) => row.category === 'shusai')!;
    expect(shusai.counts).toEqual({ under: 0, ok: 2, over: 1 });
    expect(review.mostUnder).toBe('fukusai');
  });

  it('不足の日数が同じなら区分の正準順で先のものを返す', () => {
    const review = weeklyReview(
      plan([dayWith('a', '2026-11-12', { ...BALANCED, shushoku: 1, fruit: 0 })]),
      '2026-11-13',
    );
    expect(review.mostUnder).toBe('shushoku');
  });

  it('料理の無い日・日付の無い日は記録に数えない', () => {
    const review = weeklyReview(
      plan([createDay('a', { label: 'a', date: '2026-11-12' }), dayWith('b', undefined, BALANCED)]),
      '2026-11-13',
    );
    expect(review.recordedDays).toBe(0);
  });

  it('同じ日付がアクティブとアーカイブにあっても1日として数え、アクティブを使う', () => {
    const review = weeklyReview(
      plan([dayWith('a', '2026-11-12', BALANCED)], [dayWith('b', '2026-11-12', { fukusai: 1 })]),
      '2026-11-13',
    );
    expect(review.recordedDays).toBe(1);
    expect(review.mostUnder).toBeNull();
  });

  it('連続記録: 今日から途切れるまで遡る（アーカイブも含む）', () => {
    const review = weeklyReview(
      plan(
        [dayWith('a', '2026-11-12', BALANCED), dayWith('b', '2026-11-11', BALANCED)],
        [dayWith('c', '2026-11-10', BALANCED), dayWith('d', '2026-11-08', BALANCED)],
      ),
      '2026-11-12',
    );
    expect(review.streak).toBe(3);
  });

  it('連続記録: 今日が未記録でも昨日までの連続は途切れない', () => {
    const review = weeklyReview(
      plan([dayWith('a', '2026-11-11', BALANCED), dayWith('b', '2026-11-10', BALANCED)]),
      '2026-11-12',
    );
    expect(review.streak).toBe(2);
  });

  it('連続記録: 昨日も未記録なら 0', () => {
    const review = weeklyReview(plan([dayWith('a', '2026-11-10', BALANCED)]), '2026-11-12');
    expect(review.streak).toBe(0);
  });

  it('同じ日付でアクティブが空・アーカイブに料理がある場合はアーカイブの記録を使う', () => {
    const review = weeklyReview(
      plan([createDay('a', { label: 'a', date: '2026-11-12' })], [dayWith('b', '2026-11-12', BALANCED)]),
      '2026-11-13',
    );
    expect(review.recordedDays).toBe(1);
    expect(review.streak).toBe(1);
  });

  it('連続記録は保持できる日数（編集中＋アーカイブの上限）で頭打ち', () => {
    const limit = MAX_DAYS + MAX_ARCHIVE;
    const archive = Array.from({ length: limit + 3 }, (_, i) =>
      dayWith(`d${i}`, addDaysIso('2026-11-12', -i), BALANCED),
    );
    expect(weeklyReview(plan([], archive), '2026-11-12').streak).toBe(limit);
  });

  it('記録の途中の今日は過不足の集計に入れない（連続記録には入れる）', () => {
    const review = weeklyReview(plan([dayWith('a', '2026-11-12', { fukusai: 1 })]), '2026-11-12');
    expect(review.recordedDays).toBe(0);
    expect(review.mostUnder).toBeNull();
    expect(review.streak).toBe(1);
  });
});
