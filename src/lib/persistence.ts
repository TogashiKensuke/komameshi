import { CATEGORIES, PLAN_VERSION, TIERS } from '../core';
import type { Plan } from '../core';

// plan の localStorage 保存/復元（#3 で前倒し）。堅牢な version 移行・同期コードは #6 P4 が担当。
const STORAGE_KEY = 'komameshi:plan';

// 保存 plan の形を検証する型ガード。壊れた plan を復元すると描画中に throw し、
// ErrorBoundary → 再読込 → 同じ poison を復元 → 再 throw の復帰不能ループに陥るため、
// 「最初から復元しない（= fresh plan にフォールバック）」で断つ。
// TODO(#6): 同期コード導入で「このキーは本アプリだけが書く」前提が失効する。
//           #6 で深い検証（version 移行・不正フィールド補正・ingredients 検証）に格上げする。
function isValidPlan(value: unknown): value is Plan {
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
    ingredients?: unknown;
  };
  return (
    typeof e.id === 'string' &&
    typeof e.category === 'string' &&
    (CATEGORIES as readonly string[]).includes(e.category) &&
    typeof e.sv === 'number' &&
    Number.isFinite(e.sv) &&
    typeof e.dishName === 'string' &&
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

/** 保存済み plan を復元する。使えない/壊れている/版違いは null（呼び出し側が初期 plan にフォールバック）。 */
export function loadPlan(): Plan | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidPlan(parsed) ? parsed : null;
  } catch {
    // JSON 破損・localStorage 無効（プライベートモード等）は復元不能として無視。
    return null;
  }
}

export function savePlan(plan: Plan): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // 容量超過・localStorage 無効時の保存失敗は致命的でないので黙って無視する。
  }
}

/** 保存データを消す。ErrorBoundary の「保存データを消して開き直す」導線が使う（poison からの脱出）。 */
export function clearPlan(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 無効環境では消す対象も無いので無視。
  }
}
