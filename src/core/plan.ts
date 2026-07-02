import { isValidIsoDate } from './date';
import { MEALS } from './types';
import type { Category, Day, Entry, Ingredient, Meal, Plan, TargetTier } from './types';

// plan（献立データ全体）の生成・不変更新を行う純粋関数群（docs/spec.md §3 / #3 P1・#4 P2）。
// UI 非依存: React state はこれらを呼ぶだけの薄い reducer に留める（ADR-0002 の状態モデル決定）。
// id の採番は副作用（crypto.randomUUID 等）なので呼び出し側の責務とし、ここでは引数で受ける。

/** 献立の入力日数の上限（docs/spec.md §2「最大7日」）。 */
export const MAX_DAYS = 7;

/**
 * アーカイブに残す最大件数（#13）。超えたら古いものから溢れさせる。
 * アーカイブは端末ローカル専用（同期しない）だが、localStorage 容量・メモリ・一覧の見やすさのため上限を設ける。
 */
export const MAX_ARCHIVE = 30;

/**
 * plan のスキーマ版。破壊的変更時に上げ、保存データの移行で使う。
 * v2 = 日を date ベースに（#9）。v3 = label を必須のベースに戻し date を任意へ（殿判断 2026-07-02: 日付あり/なし両対応）。
 */
export const PLAN_VERSION = 3;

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

/** 日を作る。label（ベースの識別名）は必須、date（後から選ぶ日付）は任意。 */
export function createDay(id: string, init: { label: string; date?: string }): Day {
  const day: Day = { id, label: init.label, entries: [] };
  if (init.date !== undefined) day.date = init.date;
  return day;
}

// 日を並べる: 日付ありを暦順（昇順）で先頭に、日付なしは末尾へ相対順を保って集める（安定ソート前提: ES2019+）。
function sortDays(days: Day[]): Day[] {
  return [...days].sort((a, b) => {
    if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    if (a.date) return -1;
    if (b.date) return 1;
    return 0;
  });
}

/** days に指定 date を持つ日があるか（exceptId を除く）。日付一意の判定を addDay/setDayDate/UI で共用する。 */
export function hasDayWithDate(days: Day[], date: string, exceptId?: string): boolean {
  return days.some((day) => day.id !== exceptId && day.date === date);
}

/**
 * plan の日を「日付順・日付一意・不正/欠落 date 除去」の不変条件へ整える。
 * 同期取り込み（replacePlan）のように mutation 入口（addDay/setDayDate）を通らない経路で、
 * 未ソート・重複日付・壊れた date を持つ plan を安全化するために使う。重複 date は先勝ちで2件目以降を落とす。
 */
export function normalizePlan(plan: Plan): Plan {
  const seen = new Set<string>();
  const days = plan.days.filter((day) => {
    if (day.date === undefined) return true; // 日付なしの日はそのまま残す
    if (!isValidIsoDate(day.date)) return false; // 壊れた date を持つ日だけ落とす
    if (seen.has(day.date)) return false; // 同一 date の2件目以降を落として一意を保つ
    seen.add(day.date);
    return true;
  });
  // days: untrusted な同期データが上限超過を送っても MAX_DAYS で頭打ちにする（不変条件を保つ）。
  // archive: 同期経由では入らない（ローカル専用）が、壊れた保存データ対策で MAX_ARCHIVE を上限にする。
  const normalized: Plan = { ...plan, days: sortDays(days).slice(0, MAX_DAYS) };
  if (normalized.archive) normalized.archive = normalized.archive.slice(-MAX_ARCHIVE);
  return normalized;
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

/**
 * 日を追加する（日付あり・なしの両方）。plan を変更しない条件: 上限（MAX_DAYS）到達／
 * date を持つのに不正（保存データ汚染を防ぐ）／同じ日付の日が既にある。追加後は日付順へ並べ替える。
 * date を持たない日（日付なし）は重複チェックせず、末尾に集める。
 * 契約: 拒否したときは**引数 plan を同一参照で返す**（restoreDay がこの同一性で成否を判定する）。
 */
export function addDay(plan: Plan, day: Day): Plan {
  if (!canAddDay(plan)) return plan;
  if (day.date !== undefined && !isValidIsoDate(day.date)) return plan;
  if (day.date && hasDayWithDate(plan.days, day.date)) return plan;
  return { ...plan, days: sortDays([...plan.days, day]) };
}

// 空 plan（days: []）はドメイン上は正当な状態（createEmptyPlan も空を返す）。
// 「常に1日以上」は UI の使い勝手のためのルールで、UI が canArchive(days>1) で担保する。
// ここに下限ガードを置かないのは、#6 の同期復元などが空 plan を作れる自由を残すため。
// #13 以降、UI からは archiveDay 経由でのみ呼ばれる内部ヘルパー（アクティブの日は消さず退避する方針）。
export function removeDay(plan: Plan, dayId: string): Plan {
  return { ...plan, days: plan.days.filter((day) => day.id !== dayId) };
}

// --- アーカイブ（#13）。アクティブな日を「消さずに退避」し、履歴として見返す/戻す/完全削除する。 ---
// 用語: archive=退避（移動・非破壊）／restore=戻す／delete=完全消去（不可逆）。remove* は days 内の移動に使う内部語。

/** アクティブな日をアーカイブへ退避する（末尾に足し、MAX_ARCHIVE 超過は古い方から溢れさせる）。 */
export function archiveDay(plan: Plan, dayId: string): Plan {
  const day = plan.days.find((d) => d.id === dayId);
  if (!day) return plan;
  const archive = [...(plan.archive ?? []), day].slice(-MAX_ARCHIVE);
  return { ...removeDay(plan, dayId), archive };
}

/**
 * アーカイブの日をアクティブへ戻す。addDay の不変条件（MAX_DAYS 上限・日付一意）を満たせない場合は
 * plan を変更しない（アーカイブに残す）。戻せたらアーカイブから取り除く。
 */
export function restoreDay(plan: Plan, dayId: string): Plan {
  const day = (plan.archive ?? []).find((d) => d.id === dayId);
  if (!day) return plan;
  const withAdded = addDay(plan, day);
  if (withAdded === plan) return plan; // 上限到達 or 日付衝突で拒否 → アーカイブに残す
  return { ...withAdded, archive: (plan.archive ?? []).filter((d) => d.id !== dayId) };
}

/** アーカイブの日を完全に削除する（履歴からも消す・不可逆）。 */
export function deleteArchivedDay(plan: Plan, dayId: string): Plan {
  return { ...plan, archive: (plan.archive ?? []).filter((day) => day.id !== dayId) };
}

/**
 * 日の日付を設定/変更/クリアする。空文字は日付をクリアして「日付なしの日」にする（末尾へ）。
 * plan を変更しない条件: 不正な date（空文字以外）／他の日と重複する日付。変更後は日付順へ並べ替える。
 */
export function setDayDate(plan: Plan, dayId: string, date: string): Plan {
  if (date !== '' && !isValidIsoDate(date)) return plan;
  if (date && hasDayWithDate(plan.days, date, dayId)) return plan;
  const updated = mapDay(plan, dayId, (day) => {
    const next: Day = { ...day };
    if (date) next.date = date;
    else delete next.date;
    return next;
  });
  return { ...updated, days: sortDays(updated.days) };
}

/**
 * 日のベース識別名（label）を設定する。日付が無い日を空 label にはできない（識別子を失わせない）ので、
 * その場合は据え置く。日付ありの日は日付で識別できるため空 label も許す。
 */
export function setDayLabel(plan: Plan, dayId: string, label: string): Plan {
  return mapDay(plan, dayId, (day) => (label === '' && day.date === undefined ? day : { ...day, label }));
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
export type EntryPatch = Partial<Pick<Entry, 'category' | 'sv' | 'dishName' | 'meal' | 'recipeUrl'>>;

/** エントリの EntryPatch のフィールド（category/sv/dishName/meal/recipeUrl）を差し替える。id と ingredients は保持する。 */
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

const DAY_LABEL_SUFFIX = '日目';
const DAY_LABEL_PATTERN = new RegExp(`^(\\d+)${DAY_LABEL_SUFFIX}$`);

/** N番目の日の既定ラベル "N日目"。採番の生成と、移行(v2→v3)の label 補完で共用し出所を1つにする。 */
export function defaultDayLabel(n: number): string {
  return `${n}${DAY_LABEL_SUFFIX}`;
}

/**
 * 追加する日の既定ラベル "N日目"。全ての日の label を走査し、既存の "N日目" の最大 N + 1 で採番する。
 * 途中の日を削除→再追加でも番号が重複しないよう、日数ではなく既存ラベルの番号から決める。
 * ユーザーが自由に改名したラベルはパターン外として無視する。
 */
export function nextDayLabel(days: Day[]): string {
  let max = 0;
  for (const day of days) {
    const matched = DAY_LABEL_PATTERN.exec(day.label);
    if (matched) max = Math.max(max, Number(matched[1]));
  }
  return defaultDayLabel(max + 1);
}
