import type { Plan, ShoppingItem } from './types';

// 食材の amount は単位がまちまち（合 / g / 個 …）で、合算後に IEEE754 の桁あふれ
// （例: 0.1 + 0.2 = 0.30000000000000004）が出る。最終結果だけ小数3桁に丸めて吸収する。
// 合算の途中では丸めない（fold 内で繰り返し丸めると誤差がかえって増えるため）。
function roundQuantity(amount: number): number {
  return Math.round(amount * 1000) / 1000;
}

// 同名・別単位を別行に分けるための合算キー。
// JSON 配列化して境界を明確にし、空白を含む食材名・単位でも衝突させない。
// UI 側（買い物リストの React key）でも同じ一意性が要るため export して共用する。
export function keyOf(name: string, unit: string): string {
  return JSON.stringify([name, unit]);
}

/**
 * 全エントリの ingredients を同名・同単位で合算する（docs/spec.md §6 / P2）。
 * v1 は単純合算のみ（売り場分類・購入単位の丸めはしない）。
 * @param scale 入力量に掛ける全体倍率（何倍買うか。人数調整などに使う。spec §6）。既定は 1。
 */
export function aggregateShoppingList(plan: Plan, scale = 1): ShoppingItem[] {
  const byKey = new Map<string, ShoppingItem>();
  for (const day of plan.days) {
    for (const entry of day.entries) {
      for (const ingredient of entry.ingredients ?? []) {
        const key = keyOf(ingredient.name, ingredient.unit);
        const existing = byKey.get(key);
        if (existing) {
          existing.amount += ingredient.amount * scale;
        } else {
          byKey.set(key, {
            name: ingredient.name,
            amount: ingredient.amount * scale,
            unit: ingredient.unit,
          });
        }
      }
    }
  }
  return [...byKey.values()]
    .map((item) => ({ ...item, amount: roundQuantity(item.amount) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja') || a.unit.localeCompare(b.unit, 'ja'));
}

/** 買い物リストを Markdown チェックリストに変換する（Obsidian 貼り付け可、spec §6）。 */
export function toMarkdown(items: ShoppingItem[]): string {
  if (items.length === 0) return '- (食材なし)';
  return items.map((item) => `- [ ] ${item.name} ${item.amount}${item.unit}`).join('\n');
}
