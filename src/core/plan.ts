import type { Category, Day, Entry, Plan, TargetTier } from './types';

// plan（献立データ全体）の生成・不変更新を行う純粋関数群（docs/spec.md §3 / #3 P1）。
// UI 非依存: React state はこれらを呼ぶだけの薄い reducer に留める（ADR-0002 の状態モデル決定）。
// id の採番は副作用（crypto.randomUUID 等）なので呼び出し側の責務とし、ここでは引数で受ける。

/** 献立の入力日数の上限（docs/spec.md §2「最大7日」）。 */
export const MAX_DAYS = 7;

/** plan のスキーマ版。破壊的変更時に上げ、保存データの移行（#6 P4）で使う。 */
export const PLAN_VERSION = 1;

/** SV 入力の刻み（docs/spec.md §5 の料理例は 0.5 刻み）と、1エントリの上限（fat-finger 対策）。 */
export const SV_STEP = 0.5;
export const SV_MAX = 20;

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
): Entry {
  return { id, category, sv, dishName };
}

/** これ以上日を追加できるか（UI のボタン活性判定と addDay の不変条件で共用）。 */
export function canAddDay(plan: Plan): boolean {
  return plan.days.length < MAX_DAYS;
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
  return {
    ...plan,
    days: plan.days.map((day) => (day.id === dayId ? { ...day, label } : day)),
  };
}

export function addEntry(plan: Plan, dayId: string, entry: Entry): Plan {
  return {
    ...plan,
    days: plan.days.map((day) =>
      day.id === dayId ? { ...day, entries: [...day.entries, entry] } : day,
    ),
  };
}

// エントリのインライン編集（updateEntry）は消費者が要る P2(#4) で追加する
// （P1 は追加/削除のみ。使わない純粋関数を先に置かない = YAGNI）。

export function removeEntry(plan: Plan, dayId: string, entryId: string): Plan {
  return {
    ...plan,
    days: plan.days.map((day) =>
      day.id === dayId
        ? { ...day, entries: day.entries.filter((entry) => entry.id !== entryId) }
        : day,
    ),
  };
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
