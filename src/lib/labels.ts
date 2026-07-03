import { CATEGORIES, categoryTotalsOf, parseIso, weekdayOf } from '../core';
import type { BalanceStatus, Category, Day, Entry, Meal, SvRange, TargetTier } from '../core';

// UI の日本語文言の正準（表示ラベル＋入力補完候補）。
// src/core はフレームワーク非依存でコード名しか持たないため、日本語文言はここに集約する。
// 区分の並び順は core の CATEGORIES を正準とし、ここでは名前だけを対応づける。

export const CATEGORY_LABELS: Record<Category, string> = {
  shushoku: '主食',
  fukusai: '副菜',
  shusai: '主菜',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

/** 食事の区切りラベル（朝・昼・夜）。未指定は MEAL_UNSET_LABEL。 */
export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: '朝食',
  lunch: '昼食',
  dinner: '夕食',
};
export const MEAL_UNSET_LABEL = 'その他';

/** 食事の表示ラベル。未指定（区切りなし）は MEAL_UNSET_LABEL に倒す。見出し・書き出しで共用する。 */
export function mealLabel(meal: Meal | undefined): string {
  return meal ? MEAL_LABELS[meal] : MEAL_UNSET_LABEL;
}

/** 区分ごとの SV 小計テキスト（例「主食2・副菜1」）。0 の区分は出さない。食事見出し・アーカイブ要約で共用。 */
export function categorySummary(entries: Entry[]): string {
  const totals = categoryTotalsOf(entries);
  return CATEGORIES.filter((category) => totals[category] > 0)
    .map((category) => `${CATEGORY_LABELS[category]}${totals[category]}`)
    .join('・');
}

/** 目標SVの3択ラベル（docs/glossary.md 目標SV）。 */
export const TIER_LABELS: Record<TargetTier, string> = {
  low: '少なめ',
  basic: '基本形',
  high: '多め',
};

/** 過不足の状態ラベル。色だけに頼らずテキストでも状態を伝える（アクセシビリティ）。 */
export const STATUS_LABELS: Record<BalanceStatus, string> = {
  under: '不足',
  ok: '適量',
  over: '過剰',
};

/**
 * 目標SVレンジ（つ）の表示テキストの唯一の出所。単位「つ」は文脈で付け方が違うため呼び出し側で足す。
 * 表記ゆれ（区切り文字・単一値の畳み込み）をここに集約する:
 * - separator: 区切り文字。既定は全角「〜」。ツールの可視ゲージだけ省スペースのため半角「–」を渡す。
 * - collapseSingle: min===max を1値に畳むか（例 2〜2 → 2）。読み物の目標SV表で使う。
 * 消費者: BalanceBars（aria=既定・可視=separator '–'）／guide.astro（collapseSingle）。
 */
export function formatSvRange(
  range: SvRange,
  { separator = '〜', collapseSingle = false }: { separator?: string; collapseSingle?: boolean } = {},
): string {
  if (collapseSingle && range.min === range.max) return `${range.min}`;
  return `${range.min}${separator}${range.max}`;
}

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

/** ISO 日付（YYYY-MM-DD）を「7/1（火）」形式へ。日の見出し・日選択の表示に使う（#9）。 */
export function formatDayDate(iso: string): string {
  // 曜日は core の weekdayOf に一本化する（表示処理での再パースは無視できるコスト）。
  const [, mo, d] = parseIso(iso);
  return `${mo}/${d}（${WEEKDAYS_JA[weekdayOf(iso)]}）`;
}

/** date も label も無い日の既定表示（防御的フォールバック。この module 内でのみ使う）。 */
const UNTITLED_DAY_LABEL = '（無題の日）';

/**
 * アーカイブ（凍結スナップショット）の日表示。日付があれば「7/1（火）」、無ければ保存 label。
 * ライブ画面（献立/買い物/書き出し）は配列位置(index+1)で日番号を出すので、そこでは使わない
 * （DayEditor / ShoppingList / exporters を参照）。現在の唯一の呼び出し元は ArchiveView。
 */
export function dayDisplayLabel(day: Pick<Day, 'date' | 'label'>): string {
  if (day.date) return formatDayDate(day.date);
  return day.label || UNTITLED_DAY_LABEL;
}

// 食材メモ（買い物リストのもと）の UI 文言。目的（買い物用の食材メモ）が伝わるようにする（#10）。
// ここに寄せるのは「意味を説明する見出し・補足文」だけ。フォームの placeholder/aria（"食材"/"単位"等）は
// IngredientListEditor 内にインライン保持する（DayEditor の "この日を削除" 等と同じ、単一箇所の一回きり文言の方針）。
/** 折りたたみを開くトグルの文言。 */
export const INGREDIENT_ADD_LABEL = '＋ 買う食材を追加';
/** 開いた食材パネルの見出し（任意であることも伝える）。 */
export const INGREDIENT_SECTION_LABEL = 'この料理に使う食材（任意）';
/** 食材メモの目的を説明する補足文。 */
export const INGREDIENT_HINT = 'メモすると「買い物リスト」に自動で合算されます。使わなければ空のままでOK。';

/** 食材の単位入力の補完候補（datalist）。自由入力を妨げない目安リスト。 */
export const UNIT_SUGGESTIONS = [
  '個',
  'g',
  'ml',
  '本',
  '枚',
  '合',
  'パック',
  '袋',
  '束',
  'かけ',
  '缶',
  '大さじ',
  '小さじ',
  'カップ',
];
