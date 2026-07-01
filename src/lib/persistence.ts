import { CATEGORIES, MEALS, PLAN_VERSION, TIERS } from '../core';
import type { Plan } from '../core';
import { readLocal, removeLocal, writeLocal } from './storage';

// plan の localStorage 保存/復元（#3 で前倒し）。堅牢な version 移行・同期コードは #6 P4 が担当。
const STORAGE_KEY = 'komameshi:plan';
// 同期の取り込み(replacePlan)で上書きする直前の plan を1世代退避する（#6 の「元に戻す」用）。
const BACKUP_KEY = 'komameshi:plan-backup';

// 保存 plan の形を検証する型ガード。壊れた plan を復元すると描画中に throw し、
// ErrorBoundary → 再読込 → 同じ poison を復元 → 再 throw の復帰不能ループに陥るため、
// 「最初から復元しない（= fresh plan にフォールバック）」で断つ。
// #6 で days/entries/ingredients の形まで検証するようにした（同期の untrusted データにも使うため export）。
// 残（別 issue）: version 不一致は現状「破棄して fresh plan」。将来 v2 スキーマを出す時の**移行**は未実装。
export function isValidPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null) return false;
  const plan = value as Plan;
  return (
    plan.version === PLAN_VERSION &&
    TIERS.includes(plan.targetTier) &&
    Array.isArray(plan.days) &&
    plan.days.every(isValidDay)
  );
}

function isValidDay(day: unknown): boolean {
  if (typeof day !== 'object' || day === null) return false;
  const d = day as { id?: unknown; label?: unknown; entries?: unknown };
  return (
    typeof d.id === 'string' &&
    typeof d.label === 'string' &&
    Array.isArray(d.entries) &&
    d.entries.every(isValidEntry)
  );
}

function isValidEntry(entry: unknown): boolean {
  if (typeof entry !== 'object' || entry === null) return false;
  const e = entry as {
    id?: unknown;
    category?: unknown;
    sv?: unknown;
    dishName?: unknown;
    meal?: unknown;
    ingredients?: unknown;
  };
  return (
    typeof e.id === 'string' &&
    typeof e.category === 'string' &&
    (CATEGORIES as readonly string[]).includes(e.category) &&
    typeof e.sv === 'number' &&
    Number.isFinite(e.sv) &&
    typeof e.dishName === 'string' &&
    // meal は任意（未指定は可）。あるなら朝/昼/夜のいずれか。
    (e.meal === undefined || (MEALS as readonly string[]).includes(e.meal as string)) &&
    // ingredients は任意（未定義は可）。あるなら配列で各要素が妥当なこと（NaN合 等の poison を弾く）。
    (e.ingredients === undefined ||
      (Array.isArray(e.ingredients) && e.ingredients.every(isValidIngredient)))
  );
}

function isValidIngredient(ingredient: unknown): boolean {
  if (typeof ingredient !== 'object' || ingredient === null) return false;
  const i = ingredient as { name?: unknown; amount?: unknown; unit?: unknown };
  return (
    typeof i.name === 'string' &&
    typeof i.amount === 'number' &&
    Number.isFinite(i.amount) &&
    typeof i.unit === 'string'
  );
}

// 指定キーから妥当な plan を読む（読めない/壊れ/版違いは null）。loadPlan と loadPlanBackup で共用。
function loadValidPlan(key: string): Plan | null {
  const raw = readLocal(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValidPlan(parsed) ? parsed : null;
  } catch {
    // JSON 破損は復元不能として無視。
    return null;
  }
}

/** 保存済み plan を復元する。使えない/壊れている/版違いは null（呼び出し側が初期 plan にフォールバック）。 */
export function loadPlan(): Plan | null {
  return loadValidPlan(STORAGE_KEY);
}

export function savePlan(plan: Plan): void {
  writeLocal(STORAGE_KEY, JSON.stringify(plan));
}

/** 保存データを消す。ErrorBoundary の「保存データを消して開き直す」導線が使う（poison からの脱出）。 */
export function clearPlan(): void {
  removeLocal(STORAGE_KEY);
}

/** 同期取り込みの直前 plan を退避する（1世代・上書き）。 */
export function savePlanBackup(plan: Plan): void {
  writeLocal(BACKUP_KEY, JSON.stringify(plan));
}

/** 退避した plan を返す（無効/無しは null）。 */
export function loadPlanBackup(): Plan | null {
  return loadValidPlan(BACKUP_KEY);
}

/** 退避データを消す（「元に戻す」実行後など）。 */
export function clearPlanBackup(): void {
  removeLocal(BACKUP_KEY);
}
