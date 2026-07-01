import { useEffect, useReducer } from 'react';
import { addDay, canAddDay, createDay, createEmptyPlan, MAX_DAYS, nextDayLabel } from '../core';
import type { Plan } from '../core';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { ErrorBoundary } from './ErrorBoundary';
import { planReducer } from '../lib/planReducer';
import { clearPlan, loadPlan, savePlan } from '../lib/persistence';
import { newId } from '../lib/id';
import '../styles/app.css';

// 1日ぶん用意して開いてすぐ入力できる初期 plan。
function freshPlan(): Plan {
  return addDay(createEmptyPlan('basic'), createDay(newId(), nextDayLabel([])));
}

// 保存があり中身が1日以上あれば復元、無ければ/空なら fresh plan を返す。
function initPlan(): Plan {
  const saved = loadPlan();
  return saved && saved.days.length > 0 ? saved : freshPlan();
}

function AppInner() {
  const [plan, dispatch] = useReducer(planReducer, undefined, initPlan);

  // 変更のたびに localStorage へ保存（#3 で前倒し。同期コードは #6 P4）。
  useEffect(() => {
    savePlan(plan);
  }, [plan]);

  return (
    <main className="container app">
      <h1>komameshi</h1>
      <p className="lead">その日の献立を5区分（つ／SV）で記録し、過不足を色分けで確認します。</p>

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
        onClick={() =>
          dispatch({ type: 'addDay', id: newId(), label: nextDayLabel(plan.days) })
        }
      >
        ＋ 日を追加（{plan.days.length}/{MAX_DAYS}）
      </button>

      <p className="app-note">入力はこの端末のこのブラウザに保存されます（同期は今後のアップデートで対応）。</p>
    </main>
  );
}

// 島のルート。初期化/描画エラーで fallback が固着しないよう ErrorBoundary で包む。
// onReset は、壊れた保存データで再読込を繰り返す復帰不能ループからの脱出導線。
export default function App() {
  return (
    <ErrorBoundary
      onReset={() => {
        clearPlan();
        location.reload();
      }}
    >
      <AppInner />
    </ErrorBoundary>
  );
}
