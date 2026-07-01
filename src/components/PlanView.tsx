import { canAddDay, MAX_DAYS, nextDayLabel } from '../core';
import type { Plan } from '../core';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { ExamplesPanel } from './ExamplesPanel';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';

// 「献立」ビュー: 目標SV設定＋日ごとの入力・過不足バー。PC は本体＋料理例サイドバーの2カラム、
// スマホは1カラム（料理例は下部に折りたたみ）。
export function PlanView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  return (
    <div className="plan-layout">
      <div className="plan-main">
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
      </div>

      <aside className="plan-aside">
        <ExamplesPanel />
      </aside>
    </div>
  );
}
