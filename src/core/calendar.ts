import { addDaysIso, formatIsoParts, ISO_DATE_MAX, ISO_DATE_MIN, parseIso, weekdayOf } from './date';
import { archivedDays, archivedDaysNewestFirst } from './plan';
import type { Day, DaySource, Plan } from './types';

// カレンダー**表示**（月グリッド）の純粋ロジック（#19）。フレームワーク非依存・副作用なし
// （「今月」など現在時刻に依存する処理は UI 層 src/lib/clock.ts が持つ＝ date.ts と同じ分担）。
// 週の起点は日曜（labels.ts の曜日ラベル WEEKDAY_LABELS と同じ 0=日 起点）。
//
// 用語注意: このプロジェクトの「カレンダー」は2系統ある。ここは画面に月グリッドを描くための表示ロジックで、
// カレンダーアプリへ渡す **.ics 書き出し** は core/export.ts（toIcs）が担当する。両者に依存関係は無い。

/** 表示対象の年月（month は 1-12）。 */
export interface YearMonth {
  year: number;
  month: number;
}

// 表示できる月の範囲は日付入力の許容範囲（date.ts）に合わせる。
// グリッドが保存できない日付（5桁年など）を主対象として指すことを防ぐ。
const [MIN_YEAR, MIN_MONTH] = parseIso(ISO_DATE_MIN);
const [MAX_YEAR, MAX_MONTH] = parseIso(ISO_DATE_MAX);

// 年月を「0年1月からの通し月数」へ写して比較・加算する（繰り上がり/繰り下がりを1箇所に閉じ込める）。
function toMonthIndex({ year, month }: YearMonth): number {
  return year * 12 + (month - 1);
}

// その月の日数。翌月の0日目＝当月末日。UTC 固定でローカル TZ を混ぜない（date.ts と同じ方針）。
function daysInMonth({ year, month }: YearMonth): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** ISO 日付が属する年月。 */
export function monthOf(iso: string): YearMonth {
  const [year, month] = parseIso(iso);
  return { year, month };
}

/** ISO 日付の「日」（月グリッドのセルに出す数字）。 */
export function dayOfMonth(iso: string): number {
  return parseIso(iso)[2];
}

/** 同じ年月か。グリッドの月外セル判定と、月移動が頭打ちかの判定で共用する。 */
export function isSameMonth(a: YearMonth, b: YearMonth): boolean {
  return a.year === b.year && a.month === b.month;
}

/**
 * 表示できる範囲（date.ts の ISO_DATE_MIN/MAX の月）へ丸める。
 * 端末時計が範囲外の年（1999年・10000年など）を返しても表示が壊れないようにする入口。
 */
export function clampMonth(ym: YearMonth): YearMonth {
  const min = toMonthIndex({ year: MIN_YEAR, month: MIN_MONTH });
  const max = toMonthIndex({ year: MAX_YEAR, month: MAX_MONTH });
  const clamped = Math.min(max, Math.max(min, toMonthIndex(ym)));
  return { year: Math.floor(clamped / 12), month: (clamped % 12) + 1 };
}

/**
 * 年月を delta ヶ月ずらす（表示範囲で頭打ち）。
 * 頭打ちのときは同じ年月が返るので、呼び出し側は isSameMonth で移動可否を判定できる。
 */
export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  return clampMonth({ year, month: month + delta });
}

/**
 * 月グリッド（週 × 7日、日曜始まり）。各週をちょうど7日にするため前後の月からはみ出すぶんも埋める。
 * 週数は 1日の曜日と月の日数で 4〜6 に変わる（固定6週にすると空の週が出るため可変にする）。
 * 端の月では埋めセルが表示範囲（ISO_DATE_MIN/MAX）を外れることがある。読むだけなら害が無いので
 * そのまま返し、範囲の担保は書き込み側（plan.ts の addDay/setDayDate）に委ねる。
 */
export function monthGrid(ym: YearMonth): string[][] {
  const first = formatIsoParts(ym.year, ym.month, 1);
  const lead = weekdayOf(first); // 1日の曜日ぶんだけ前月から埋める
  const start = addDaysIso(first, -lead);
  const weeks = Math.ceil((lead + daysInMonth(ym)) / 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDaysIso(start, w * 7 + d)),
  );
}

/** カレンダーに載る1件の記録（日 ＋ その日がどちらの集合の住人か）。 */
export interface DayRecord {
  day: Day;
  source: DaySource;
}

/**
 * カレンダーに並べられない日（日付なし）の件数。indexDaysByDate が落とすぶんの補集合で、
 * 「見えていない記録がある」ことを画面で告知するために使う。
 * アクティブと退避済みで手当て（日付を選ぶ／一度復元する）が違うので、合計せず分けて返す。
 */
export function countUndatedDays(plan: Plan): { active: number; archived: number } {
  const undated = (days: Day[]) => days.filter((day) => !day.date).length;
  return { active: undated(plan.days), archived: undated(archivedDays(plan)) };
}

/**
 * 日付 → その日付を持つ記録。plan.days（アクティブ）と plan.archive（履歴）を横断する。
 * 日付が一意なのはアクティブ内だけ（archive は同じ日付を複数持ち得る）ため、値は配列で返す。
 * 並びはアクティブが先、続いてアーカイブを新しい順。
 * 日付なしの日はカレンダー上に置き場が無いので含めない（呼び出し側が別枠で案内する）。
 */
export function indexDaysByDate(plan: Plan): Map<string, DayRecord[]> {
  const byDate = new Map<string, DayRecord[]>();
  const put = (day: Day, source: DaySource) => {
    if (!day.date) return;
    const found = byDate.get(day.date);
    if (found) found.push({ day, source });
    else byDate.set(day.date, [{ day, source }]);
  };
  for (const day of plan.days) put(day, 'active');
  for (const day of archivedDaysNewestFirst(plan)) put(day, 'archive');
  return byDate;
}
