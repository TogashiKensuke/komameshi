import { archivedDaysNewestFirst, defaultDayLabel, groupEntriesByMeal } from '../core';
import type { Day, Entry, IcsEvent, Plan, ShoppingItem } from '../core';
import { CATEGORY_LABELS, formatDayDate, mealLabel } from './labels';

// plan/買い物リストから「表の行」「カレンダー予定」を組み立てる（#11）。日本語ラベルを使うので core ではなく lib。
// 形式化（CSV/TSV/.ics 文字列化）は core/export.ts の純粋関数が担当。

/** 買い物リストの表（ヘッダ＋行）。CSV/TSV 共通。 */
export function shoppingRows(items: ShoppingItem[]): string[][] {
  return [['品目', '数量', '単位'], ...items.map((item) => [item.name, String(item.amount), item.unit])];
}

const DAY_TABLE_HEADER = ['日付', '食事', '区分', '料理', 'SV(つ)', '参考URL'];

// 日の集合を「1エントリ1行」の表にする。日を何で識別するかは集合ごとに規約が違うので dayKey で受け取る
// （編集中＝位置の通し番号 / 退避済み＝保存 label。labels.ts の activeDayLabel / archivedDayLabel と同じ分担）。
// 「日付」列は表示用に整形せず ISO のまま出す（取り込み先で日付として扱えるようにするため）。
function dayRows(days: Day[], dayKey: (day: Day, index: number) => string): string[][] {
  const rows: string[][] = [DAY_TABLE_HEADER];
  for (const [index, day] of days.entries()) {
    const key = dayKey(day, index);
    for (const group of groupEntriesByMeal(day.entries)) {
      for (const entry of group.entries) {
        rows.push([
          key,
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

/** 献立の表（ヘッダ＋行）。1エントリ1行、食事（朝昼夜/その他）の順で並べる。日付なしの日は位置の通し番号を出す。 */
export function planRows(plan: Plan): string[][] {
  return dayRows(plan.days, (day, index) => day.date ?? defaultDayLabel(index + 1));
}

/**
 * アーカイブ（履歴）の表。上限超過で押し出される前に控えを取るための唯一の出口なので、
 * 同期に載らない archive をここから端末外へ出せるようにする。
 * 並びは画面と同じ新しい順（plan.archive は末尾が新しい）。日付なしの日は**保存 label** で識別する
 * （アーカイブは凍結スナップショットで配列位置に意味が無いため、編集中の通し番号は使わない）。
 */
export function archiveRows(plan: Plan): string[][] {
  return dayRows(archivedDaysNewestFirst(plan), (day) => day.date ?? day.label);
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
