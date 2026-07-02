import { groupEntriesByMeal } from '../core';
import type { Day, Entry, IcsEvent, Plan, ShoppingItem } from '../core';
import { CATEGORY_LABELS, formatDayDate, mealLabel, UNTITLED_DAY_LABEL } from './labels';

// plan/買い物リストから「表の行」「カレンダー予定」を組み立てる（#11）。日本語ラベルを使うので core ではなく lib。
// 形式化（CSV/TSV/.ics 文字列化）は core/export.ts の純粋関数が担当。

/** 買い物リストの表（ヘッダ＋行）。CSV/TSV 共通。 */
export function shoppingRows(items: ShoppingItem[]): string[][] {
  return [['品目', '数量', '単位'], ...items.map((item) => [item.name, String(item.amount), item.unit])];
}

/** 献立の表（ヘッダ＋行）。1エントリ1行、食事（朝昼夜/その他）の順で並べる。日付なしの日は識別に label を出す。 */
export function planRows(plan: Plan): string[][] {
  const rows: string[][] = [['日付', '食事', '区分', '料理', 'SV(つ)', '参考URL']];
  for (const day of plan.days) {
    // 日付ありは ISO 日付、日付なしはベースの label を「日付」列の識別子にする（空 label は防御的に既定文言）。
    const dayKey = day.date ?? (day.label || UNTITLED_DAY_LABEL);
    for (const group of groupEntriesByMeal(day.entries)) {
      for (const entry of group.entries) {
        rows.push([
          dayKey,
          mealLabel(group.meal),
          CATEGORY_LABELS[entry.category],
          entry.dishName,
          String(entry.sv),
          entry.recipeUrl ?? '',
        ]);
      }
    }
  }
  return rows;
}

// 1日の献立を「朝食: ごはん(主食1) / 目玉焼き(主菜1)」のような複数行テキストにする（.ics の説明用）。
function describeDay(entries: Entry[]): string {
  return groupEntriesByMeal(entries)
    .filter((group) => group.entries.length > 0)
    .map((group) => {
      const dishes = group.entries
        .map((entry) => `${entry.dishName}(${CATEGORY_LABELS[entry.category]}${entry.sv})`)
        .join(' / ');
      return `${mealLabel(group.meal)}: ${dishes}`;
    })
    .join('\n');
}

/**
 * 献立をカレンダーの終日予定へ。日付があり、かつエントリのある日だけを対象にする
 * （日付なしの日・空の日はカレンダーに出せない/出さない）。
 */
export function planIcsEvents(plan: Plan): IcsEvent[] {
  return plan.days
    .filter((day): day is Day & { date: string } => day.date !== undefined && day.entries.length > 0)
    .map((day) => ({
      // UID の右辺は実在ドメインにして世界一意性を上げる（共有カレンダーでの衝突回避）。
      uid: `komameshi-${day.date}@komameshi.gatowostudio.com`,
      start: day.date,
      summary: `献立 ${formatDayDate(day.date)}`,
      description: describeDay(day.entries),
    }));
}
