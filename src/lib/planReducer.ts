import {
  addDay,
  addEntry,
  addIngredient,
  createDay,
  createEntry,
  createIngredient,
  normalizePlan,
  removeDay,
  removeEntry,
  removeIngredient,
  setDayDate,
  setDayLabel,
  setTargetTier,
  updateEntry,
} from '../core';
import type { Category, EntryPatch, Meal, Plan, TargetTier } from '../core';

// plan 状態の React reducer。core/plan.ts の純粋関数へ委譲するだけの薄いアダプタ。
// id は副作用（採番）なので dispatch 側で作って action に載せる（reducer 自体は副作用なし）。
export type PlanAction =
  | { type: 'replacePlan'; plan: Plan }
  | { type: 'setTier'; tier: TargetTier }
  | { type: 'addDay'; id: string; label: string; date?: string }
  | { type: 'removeDay'; dayId: string }
  | { type: 'setDayDate'; dayId: string; date: string }
  | { type: 'setDayLabel'; dayId: string; label: string }
  | {
      type: 'addEntry';
      dayId: string;
      id: string;
      category: Category;
      sv: number;
      dishName: string;
      meal?: Meal;
    }
  | { type: 'updateEntry'; dayId: string; entryId: string; patch: EntryPatch }
  | { type: 'removeEntry'; dayId: string; entryId: string }
  | { type: 'addIngredient'; dayId: string; entryId: string; name: string; amount: number; unit: string }
  | { type: 'removeIngredient'; dayId: string; entryId: string; index: number };

export function planReducer(plan: Plan, action: PlanAction): Plan {
  switch (action.type) {
    case 'replacePlan':
      // 同期(#6)で取得した plan を採用する。mutation 入口を通らないので、日付順・一意・不正 date 除去を
      // ここで通し、#9 の不変条件（sortDays/日付一意）が replace で破れないようにする。
      return normalizePlan(action.plan);
    case 'setTier':
      return setTargetTier(plan, action.tier);
    case 'addDay':
      return addDay(plan, createDay(action.id, { label: action.label, date: action.date }));
    case 'removeDay':
      return removeDay(plan, action.dayId);
    case 'setDayDate':
      return setDayDate(plan, action.dayId, action.date);
    case 'setDayLabel':
      return setDayLabel(plan, action.dayId, action.label);
    case 'addEntry':
      return addEntry(
        plan,
        action.dayId,
        createEntry(action.id, action.category, action.sv, action.dishName, action.meal),
      );
    case 'updateEntry':
      return updateEntry(plan, action.dayId, action.entryId, action.patch);
    case 'removeEntry':
      return removeEntry(plan, action.dayId, action.entryId);
    case 'addIngredient':
      return addIngredient(
        plan,
        action.dayId,
        action.entryId,
        createIngredient(action.name, action.amount, action.unit),
      );
    case 'removeIngredient':
      return removeIngredient(plan, action.dayId, action.entryId, action.index);
    default: {
      // 網羅チェック: PlanAction に case を足し忘れると型エラーになる。
      // 実行時に未知 action が来ても state を壊さず据え置く。
      const _exhaustive: never = action;
      void _exhaustive;
      return plan;
    }
  }
}
