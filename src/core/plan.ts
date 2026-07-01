import { MEALS } from './types';
import type { Category, Day, Entry, Ingredient, Meal, Plan, TargetTier } from './types';

// plan（献立データ全体）の生成・不変更新を行う純粋関数群（docs/spec.md §3 / #3 P1・#4 P2）。
// UI 非依存: React state はこれらを呼ぶだけの薄い reducer に留める（ADR-0002 の状態モデル決定）。
// id の採番は副作用（crypto.randomUUID 等）なので呼び出し側の責務とし、ここでは引数で受ける。

/** 献立の入力日数の上限（docs/spec.md §2「最大7日」）。 */
export const MAX_DAYS = 7;

/** plan のスキーマ版。破壊的変更時に上げ、保存データの移行（#6 P4）で使う。 */
export const PLAN_VERSION = 1;

/** SV 入力の刻み（docs/spec.md §5 の料理例は 0.5 刻み）と、1エントリの上限（fat-finger 対策）。 */
export const SV_STEP = 0.5;
export const SV_MAX = 20;

/** 食材量の上限（fat-finger 対策）。単位は合/g/個…と混在するので大きめに取る。 */
export const AMOUNT_MAX = 100000;

/**
 * 入力された SV を 0.5 刻みへ丸め、[SV_STEP, SV_MAX] にクランプする。
 * ユーザーは SV を直接入力する（spec §3）が、非 0.5 値は examplesFor が引けず補完が死ぬため、
 * 送信時にグリッドへ寄せる。NaN（数値化失敗）は下限に倒す。
 */
export function normalizeSv(value: number): number {
  if (!Number.isFinite(value)) return SV_STEP;
  const snapped = Math.round(value * 2) / 2;
  return Math.min(SV_MAX, Math.max(SV_STEP, snapped));
}

/**
 * 食材量を小数3桁へ丸め、[0, AMOUNT_MAX] にクランプする（SV と違い 0.5 グリッドには寄せない）。
 * 0 以下・NaN は 0（呼び出し側が amount>0 を検証して弾く前提）。
 */
export function normalizeAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(AMOUNT_MAX, Math.round(value * 1000) / 1000);
}

export function createEmptyPlan(targetTier: TargetTier): Plan {
  return { version: PLAN_VERSION, targetTier, days: [] };
}

export function createDay(id: string, label: string): Day {
  return { id, label, entries: [] };
}

export function createEntry(
  id: string,
  category: Category,
  sv: number,
  dishName: string,
  meal?: Meal,
): Entry {
  const entry: Entry = { id, category, sv, dishName };
  if (meal) entry.meal = meal;
  return entry;
}

/** グルーピングの順序: 朝・昼・夜・その他(undefined)。MEALS から派生。 */
export const MEAL_ORDER: readonly (Meal | undefined)[] = [...MEALS, undefined];

// エントリを食事（朝・昼・夜・その他）ごとに分ける表示用の純粋関数。
// 全エントリをちょうど1グループに割り当て、空グループも含めて MEAL_ORDER の順で返す。
export function groupEntriesByMeal(
  entries: Entry[],
): { meal: Meal | undefined; entries: Entry[] }[] {
  return MEAL_ORDER.map((meal) => ({
    meal,
    entries: entries.filter((entry) => entry.meal === meal),
  }));
}

export function createIngredient(name: string, amount: number, unit: string): Ingredient {
  return { name, amount, unit };
}

/** これ以上日を追加できるか（UI のボタン活性判定と addDay の不変条件で共用）。 */
export function canAddDay(plan: Plan): boolean {
  return plan.days.length < MAX_DAYS;
}

// --- 内部ヘルパー: 対象の日/エントリだけを差し替える不変更新（全操作で共用）。 ---
function mapDay(plan: Plan, dayId: string, fn: (day: Day) => Day): Plan {
  return { ...plan, days: plan.days.map((day) => (day.id === dayId ? fn(day) : day)) };
}

function mapEntry(
  plan: Plan,
  dayId: string,
  entryId: string,
  fn: (entry: Entry) => Entry,
): Plan {
  return mapDay(plan, dayId, (day) => ({
    ...day,
    entries: day.entries.map((entry) => (entry.id === entryId ? fn(entry) : entry)),
  }));
}

export function setTargetTier(plan: Plan, targetTier: TargetTier): Plan {
  return { ...plan, targetTier };
}

/** 日を追加する。上限（MAX_DAYS）に達している場合は plan を変更しない。 */
export function addDay(plan: Plan, day: Day): Plan {
  if (!canAddDay(plan)) return plan;
  return { ...plan, days: [...plan.days, day] };
}

// 空 plan（days: []）はドメイン上は正当な状態（createEmptyPlan も空を返す）。
// 「常に1日以上」は UI の使い勝手のためのルールで、App が canRemove(days>1) で担保する。
// ここに下限ガードを置かないのは、#6 の同期復元などが空 plan を作れる自由を残すため。
export function removeDay(plan: Plan, dayId: string): Plan {
  return { ...plan, days: plan.days.filter((day) => day.id !== dayId) };
}

export function setDayLabel(plan: Plan, dayId: string, label: string): Plan {
  return mapDay(plan, dayId, (day) => ({ ...day, label }));
}

export function addEntry(plan: Plan, dayId: string, entry: Entry): Plan {
  return mapDay(plan, dayId, (day) => ({ ...day, entries: [...day.entries, entry] }));
}

export function removeEntry(plan: Plan, dayId: string, entryId: string): Plan {
  return mapDay(plan, dayId, (day) => ({
    ...day,
    entries: day.entries.filter((entry) => entry.id !== entryId),
  }));
}

/** updateEntry で差し替え可能なフィールド（id・ingredients は対象外）。reducer/UI と型を共用する。 */
export type EntryPatch = Partial<Pick<Entry, 'category' | 'sv' | 'dishName' | 'meal'>>;

/** エントリの EntryPatch のフィールド（category/sv/dishName/meal）を差し替える。id と ingredients は保持する。 */
export function updateEntry(plan: Plan, dayId: string, entryId: string, patch: EntryPatch): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({ ...entry, ...patch }));
}

export function addIngredient(
  plan: Plan,
  dayId: string,
  entryId: string,
  ingredient: Ingredient,
): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({
    ...entry,
    ingredients: [...(entry.ingredients ?? []), ingredient],
  }));
}

/** エントリの ingredients から index 番目を除去する（Ingredient は id を持たないため位置指定）。 */
export function removeIngredient(
  plan: Plan,
  dayId: string,
  entryId: string,
  index: number,
): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({
    ...entry,
    ingredients: (entry.ingredients ?? []).filter((_, i) => i !== index),
  }));
}

/**
 * 追加する日の既定ラベル "N日目"。既存の "N日目" ラベルの最大 N + 1 で採番する。
 * 日数（days.length）由来だと、途中の日を削除→再追加で番号が重複するため、既存番号から決める。
 * ユーザーが自由に改名したラベルはパターン外として無視する。
 */
export function nextDayLabel(days: Day[]): string {
  let max = 0;
  for (const day of days) {
    const matched = /^(\d+)日目$/.exec(day.label);
    if (matched) max = Math.max(max, Number(matched[1]));
  }
  return `${max + 1}日目`;
}
