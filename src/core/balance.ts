import targetsJson from '../data/targets.json';
import { CATEGORIES } from './types';
import type { BalanceStatus, Category, Day, SvRange, TargetTable, TargetTier } from './types';

/** 既定の目標SVテーブル（docs/spec.md §4 / 付録 A-1）。値の完全性は balance.test.ts で検証する。 */
export const TARGETS = targetsJson as TargetTable;

/**
 * その日のカテゴリー別 SV 合計。5区分すべてを返し、該当エントリが無い区分は 0。
 * SV は 0.5 刻み（二進で厳密表現可）を前提とするため、ここでは丸めずに厳密値を返す。
 * 精度・表示の調整は表示層の責務とする。
 */
export function categoryTotals(day: Day): Record<Category, number> {
  const totals = Object.fromEntries(CATEGORIES.map((category) => [category, 0])) as Record<Category, number>;
  for (const entry of day.entries) {
    totals[entry.category] += entry.sv;
  }
  return totals;
}

/**
 * SV 合計を目標レンジと比較して under / ok / over を判定する（docs/spec.md 付録 A-3）。
 * 単一値区分（min === max）も同じ規則で、レンジ超過は over（警告色）になる。
 */
export function judge(sv: number, range: SvRange): BalanceStatus {
  if (sv < range.min) return 'under';
  if (sv > range.max) return 'over';
  return 'ok';
}

export interface CategoryBalance {
  category: Category;
  total: number;
  range: SvRange;
  status: BalanceStatus;
}

/** その日の5区分すべての過不足を、CATEGORIES の順序で算出する。 */
export function dayBalance(
  day: Day,
  tier: TargetTier,
  targets: TargetTable = TARGETS,
): CategoryBalance[] {
  const totals = categoryTotals(day);
  return CATEGORIES.map((category) => {
    const range = targets[tier][category];
    const total = totals[category];
    return { category, total, range, status: judge(total, range) };
  });
}
