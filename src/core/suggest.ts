import { EXAMPLES } from './examples';
import type { CategoryBalance } from './balance';
import type { CategoryExample, Entry } from './types';

/** 不足を埋める一品の候補。1件がそのまま Entry 1件（1区分・1SV）になる形で持つ。 */
export type DishSuggestion = Pick<Entry, 'category' | 'sv' | 'dishName'>;

/** 目標の下限まであと何つか（不足でなければ 0 以下）。提案の選び方と画面の「あとNつ」が共有する。 */
export function shortfallOf(balance: Pick<CategoryBalance, 'total' | 'range'>): number {
  return balance.range.min - balance.total;
}

/** 1区分あたりに出す候補の上限。多すぎると日カードが長くなり、過不足ゲージが埋もれる。 */
export const SUGGESTIONS_PER_CATEGORY = 3;

/**
 * 不足している区分に足す一品の候補（#30）。区分が不足（under）でなければ空。
 *
 * 候補は料理例（examples.json＝区分×SV→料理名）から選ぶ。早見表（dishes.json）を使わないのは、
 * 複合料理は他の区分も同時に増やしてしまい「不足だけを埋める」提案にならないため。
 *
 * 選び方:
 * - 足しても目標の上限を超えない SV の料理だけを候補にする（不足を直して過剰を作らない）
 * - 不足量に近い SV を先に出す（あと2つなら2つの料理を先に）。差が同じなら小さい SV を先に
 * - 同じ SV の中は料理例の掲載順
 * 上限内に収まる料理が1つも無い区分（例: 牛乳が 1.5 で目標 2、料理例の最小が 1）は空になる。
 */
export function suggestionsFor(
  balance: CategoryBalance,
  examples: CategoryExample[] = EXAMPLES,
  limit: number = SUGGESTIONS_PER_CATEGORY,
): DishSuggestion[] {
  if (balance.status !== 'under') return [];
  const shortfall = shortfallOf(balance);
  const room = balance.range.max - balance.total;
  const distance = (sv: number) => Math.abs(sv - shortfall);
  return examples
    .filter((example) => example.category === balance.category && example.sv <= room)
    .sort((a, b) => distance(a.sv) - distance(b.sv) || a.sv - b.sv)
    .flatMap((example) =>
      example.examples.map((dishName) => ({ category: example.category, sv: example.sv, dishName })),
    )
    .slice(0, limit);
}
