import { useMemo, useState } from 'react';
import { canAddDay, hasDayWithDate, isValidIsoDate, ISO_DATE_MAX, ISO_DATE_MIN, MAX_DAYS, nextDate } from '../core';
import type { Plan } from '../core';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { ExamplesPanel } from './ExamplesPanel';
import { newId } from '../lib/id';
import { todayIso } from '../lib/clock';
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
              // 他の日が使っている日付（重複入力の即時フィードバック用）。
              takenDates={plan.days.filter((d) => d.id !== day.id && d.date).map((d) => d.date!)}
            />
          ))}
        </div>

        <AddDayControl plan={plan} dispatch={dispatch} />
      </div>

      <aside className="plan-aside">
        <ExamplesPanel />
      </aside>
    </div>
  );
}

// 追加する日付を選んで日を足す。既定は「最新日の翌日」（無ければ今日）。同じ日付は追加できない。
function AddDayControl({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  // 既定は plan 由来で毎回算出（日の削除・同期取り込みにも追従。todayIso は日付なし時のみ効く）。
  const suggested = useMemo(() => nextDate(plan.days, todayIso()), [plan.days]);
  // ユーザーが手で選んだ日付だけ override。追加後に null へ戻すと suggested（＝翌日）へ自動で戻る。
  const [override, setOverride] = useState<string | null>(null);
  const date = override ?? suggested;

  const duplicate = date !== '' && hasDayWithDate(plan.days, date);
  // 範囲外（最新日が 9999-12-31 のとき nextDate が 10000-01-01 を返す等）は無反応ボタンにしない。
  const disabled = !canAddDay(plan) || !isValidIsoDate(date) || duplicate;

  function add() {
    if (disabled) return;
    dispatch({ type: 'addDay', id: newId(), date });
    setOverride(null);
  }

  return (
    <div className="add-day">
      <input
        type="date"
        className="add-day-input"
        value={date}
        min={ISO_DATE_MIN}
        max={ISO_DATE_MAX}
        aria-label="追加する日付"
        onChange={(e) => setOverride(e.target.value)}
      />
      <button type="button" className="btn-add-day" disabled={disabled} onClick={add}>
        ＋ 日を追加（{plan.days.length}/{MAX_DAYS}）
      </button>
      {duplicate && <span className="add-day-note">この日は既にあります</span>}
    </div>
  );
}
