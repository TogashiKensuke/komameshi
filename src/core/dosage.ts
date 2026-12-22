import { TARGETS } from './balance';
import type { TargetTier } from './types';

// 性別・年齢・活動量から、目標SVの3区分（少なめ/基本形/多め）を引く。
// 出典: 農林水産省「食事バランスガイドで実践 毎日の食生活チェックブック」
// https://www.maff.go.jp/j/syokuiku/pdf/check_book.pdf （2026-12-22 確認。オーナー決定 Issue #42）。
// 対象は18歳以上の健康な成人。子ども向けは対象外。活動量は公式の2区分（低い／ふつう以上）で、「高い」は設けない。

/** 出典の資料名・URL・確認日（画面とテストが同じ値を参照する）。 */
export const DOSAGE_SOURCE = {
  name: '農林水産省「食事バランスガイドで実践 毎日の食生活チェックブック」',
  url: 'https://www.maff.go.jp/j/syokuiku/pdf/check_book.pdf',
  checkedAt: '2026-12-22',
} as const;

export const SEXES = ['female', 'male'] as const;
export type Sex = (typeof SEXES)[number];

/** 活動量。low=1日中座っていることがほとんど／normal=それ以外（ふつう以上）。 */
export const ACTIVITIES = ['low', 'normal'] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** 対象年齢の下限（これ未満は対象外）。 */
export const DOSAGE_MIN_AGE = 18;
/** 70歳以上は女性・男性とも表の区分が変わる境目。 */
export const DOSAGE_SENIOR_AGE = 70;

/**
 * 適量の区分。18歳未満・非整数・非有限の年齢は対象外で undefined（健康情報なので推測で埋めない）。
 *
 * 公式チャートの対応:
 * - 少なめ(1,400〜2,000kcal): 女性18〜69歳で低い／女性70歳以上／男性70歳以上で低い
 * - 基本形(2,200kcal前後（プラスマイナス200）): 男性18〜69歳で低い／女性18〜69歳でふつう以上／男性70歳以上でふつう以上
 * - 多め(2,400〜3,000kcal): 男性18〜69歳でふつう以上
 */
export function dosageTier(sex: Sex, age: number, activity: Activity): TargetTier | undefined {
  if (!Number.isInteger(age) || age < DOSAGE_MIN_AGE) return undefined;
  const senior = age >= DOSAGE_SENIOR_AGE;
  if (sex === 'female') {
    if (senior) return 'low';
    return activity === 'low' ? 'low' : 'basic';
  }
  if (senior) return activity === 'low' ? 'low' : 'basic';
  return activity === 'low' ? 'basic' : 'high';
}

/** 適量（区分ごとの1日の目標レンジ）。対象外は undefined。 */
export function dosageTargets(sex: Sex, age: number, activity: Activity) {
  const tier = dosageTier(sex, age, activity);
  return tier && TARGETS[tier];
}
