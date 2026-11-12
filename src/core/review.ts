import { dayBalance } from './balance';
import { indexDaysByDate } from './calendar';
import type { DayRecord } from './calendar';
import { addDaysIso, ISO_DATE_MIN } from './date';
import { MAX_ARCHIVE, MAX_DAYS } from './plan';
import { CATEGORIES } from './types';
import type { BalanceStatus, Category, Day, Plan, TargetTier } from './types';

// 週ごとのふり返り（#38）の純粋ロジック。「今日」は呼び出し側（UI の lib/clock）から受け取る。

/**
 * ふり返りの期間（**昨日まで**の直近 N 日）。今日を含めないのは、記録の途中の今日は食べていない
 * 食事の分が必ず「不足」になり、毎日1日ぶん不足の日数が上ぶれするため。連続記録だけは今日も見る。
 */
export const REVIEW_DAYS = 7;

/**
 * 連続記録を遡る上限。保持できる日はアクティブ＋アーカイブで最大 MAX_DAYS + MAX_ARCHIVE 件なので、
 * それより長い連続は原理的に起きない（無限に遡らないための番兵）。
 */
const STREAK_LIMIT = MAX_DAYS + MAX_ARCHIVE;

export interface WeeklyReviewSummary {
  /** 期間内で料理を1件以上記録した日数（献立を先に入れておいた日も、日付が来れば記録として数える）。 */
  recordedDays: number;
  /** 区分ごとの「不足・適量・過剰」の日数（記録した日だけを数える）。CATEGORIES 順。 */
  byCategory: { category: Category; counts: Record<BalanceStatus, number> }[];
  /** 期間内でいちばん「不足」の日が多い区分。不足の日が1日も無ければ null。同数なら CATEGORIES 順で先。 */
  mostUnder: Category | null;
  /** 今日（今日が未記録なら昨日）から遡って、記録が途切れずに続いている日数。 */
  streak: number;
}

/**
 * その日付の記録のうち、料理のある日を1つ返す。同じ日付がアクティブとアーカイブに重複し得るので
 * （calendar.ts indexDaysByDate 参照）、アクティブを優先する（索引の並びがアクティブ先）。
 */
function recordedDayOn(byDate: Map<string, DayRecord[]>, date: string): Day | undefined {
  return byDate.get(date)?.find((record) => record.day.entries.length > 0)?.day;
}

/** 昨日までの直近 REVIEW_DAYS 日の過不足をまとめる。日付の無い日は期間に置けないので数えない。 */
export function weeklyReview(plan: Plan, today: string, tier: TargetTier = plan.targetTier): WeeklyReviewSummary {
  const byDate = indexDaysByDate(plan);
  const counts = Object.fromEntries(
    CATEGORIES.map((category) => [category, { under: 0, ok: 0, over: 0 }]),
  ) as Record<Category, Record<BalanceStatus, number>>;

  let recordedDays = 0;
  for (let offset = 1; offset <= REVIEW_DAYS; offset++) {
    const day = recordedDayOn(byDate, addDaysIso(today, -offset));
    if (!day) continue;
    recordedDays++;
    for (const row of dayBalance(day, tier)) counts[row.category][row.status]++;
  }

  let mostUnder: Category | null = null;
  for (const category of CATEGORIES) {
    const under = counts[category].under;
    if (under > 0 && (mostUnder === null || under > counts[mostUnder].under)) mostUnder = category;
  }

  return {
    recordedDays,
    byCategory: CATEGORIES.map((category) => ({ category, counts: counts[category] })),
    mostUnder,
    streak: streakEndingAt(byDate, today),
  };
}

/** 連続記録日数。今日がまだ未記録でも、昨日までの連続は途切れていないものとして数える。 */
function streakEndingAt(byDate: Map<string, DayRecord[]>, today: string): number {
  let date = recordedDayOn(byDate, today) ? today : addDaysIso(today, -1);
  let streak = 0;
  while (streak < STREAK_LIMIT && date >= ISO_DATE_MIN && recordedDayOn(byDate, date)) {
    streak++;
    date = addDaysIso(date, -1);
  }
  return streak;
}
