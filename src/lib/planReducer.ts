import {
  addDay,
  addEntry,
  createDay,
  createEntry,
  removeDay,
  removeEntry,
  setDayLabel,
  setTargetTier,
} from '../core';
import type { Category, Plan, TargetTier } from '../core';

// plan 状態の React reducer。core/plan.ts の純粋関数へ委譲するだけの薄いアダプタ。
// id は副作用（採番）なので dispatch 側で作って action に載せる（reducer 自体は副作用なし）。
export type PlanAction =
  | { type: 'setTier'; tier: TargetTier }
  | { type: 'addDay'; id: string; label: string }
  | { type: 'removeDay'; dayId: string }
  | { type: 'setDayLabel'; dayId: string; label: string }
  | { type: 'addEntry'; dayId: string; id: string; category: Category; sv: number; dishName: string }
  | { type: 'removeEntry'; dayId: string; entryId: string };

export function planReducer(plan: Plan, action: PlanAction): Plan {
  switch (action.type) {
    case 'setTier':
      return setTargetTier(plan, action.tier);
    case 'addDay':
      return addDay(plan, createDay(action.id, action.label));
    case 'removeDay':
      return removeDay(plan, action.dayId);
    case 'setDayLabel':
      return setDayLabel(plan, action.dayId, action.label);
    case 'addEntry':
      return addEntry(
        plan,
        action.dayId,
        createEntry(action.id, action.category, action.sv, action.dishName),
      );
    case 'removeEntry':
      return removeEntry(plan, action.dayId, action.entryId);
    default: {
      // 網羅チェック: PlanAction に case を足し忘れると型エラーになる。
      // 実行時に未知 action が来ても state を壊さず据え置く。
      const _exhaustive: never = action;
      void _exhaustive;
      return plan;
    }
  }
}
