import { canAddDay, MAX_DAYS, nextDayLabel } from '../core';
import type { Plan } from '../core';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';

// 「献立」ビュー: 目標SV設定＋日ごとの入力・過不足バー（P1）。#4 でツールを多ビュー化し App から分離。
export function PlanView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  return (
    <>
      <TargetTierSelector
        tier={plan.targetTier}
        onChange={(tier) => dispatch({ type: 'setTier', tier })}
      />

      <div className="days">
        {plan.days.map((day) => (
          <DayEditor
            key={day.id}
            day={day}
            tier={plan.targetTier}
            dispatch={dispatch}
            canRemove={plan.days.length > 1}
          />
        ))}
      </div>

      <button
        type="button"
        className="btn-add-day"
        disabled={!canAddDay(plan)}
        onClick={() => dispatch({ type: 'addDay', id: newId(), label: nextDayLabel(plan.days) })}
      >
        ＋ 日を追加（{plan.days.length}/{MAX_DAYS}）
      </button>
    </>
  );
}
