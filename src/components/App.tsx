import { useEffect, useReducer, useState } from 'react';
import { addDay, createDay, createEmptyPlan, nextDayLabel } from '../core';
import type { Plan } from '../core';
import { PlanView } from './PlanView';
import { ShoppingList } from './ShoppingList';
import { ArchiveView } from './ArchiveView';
import { SyncView } from './SyncView';
import { InstallPrompt } from './InstallPrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { planReducer } from '../lib/planReducer';
import { clearPlan, loadPlan, savePlan } from '../lib/persistence';
import { newId } from '../lib/id';
import '../styles/app.css';

type View = 'plan' | 'shopping' | 'archive' | 'sync';

const VIEWS: { id: View; label: string }[] = [
  { id: 'plan', label: '献立' },
  { id: 'shopping', label: '買い物リスト' },
  { id: 'archive', label: 'アーカイブ' },
  { id: 'sync', label: '同期' },
];

// 1日ぶん（ベース＝日付なしの "1日目"）を用意して、開いてすぐ入力できる初期 plan。日付は後から選べる。
function freshPlan(): Plan {
  return addDay(createEmptyPlan('basic'), createDay(newId(), { label: nextDayLabel([]) }));
}

// 保存があり中身が1日以上あれば復元、無ければ/空なら fresh plan を返す。
function initPlan(): Plan {
  const saved = loadPlan();
  return saved && saved.days.length > 0 ? saved : freshPlan();
}

function AppInner() {
  const [plan, dispatch] = useReducer(planReducer, undefined, initPlan);
  const [view, setView] = useState<View>('plan');

  // 変更のたびに localStorage へ保存（#3 で前倒し。同期コードは #6 P4）。
  useEffect(() => {
    savePlan(plan);
  }, [plan]);

  // 1件でも入力した後（価値を体験した後）にだけインストール誘導を出す。
  const engaged = plan.days.some((day) => day.entries.length > 0);

  return (
    <main className="container app">
      <InstallPrompt engaged={engaged} />
      <h1>komameshi</h1>
      <p className="lead">その日の献立を5区分（つ／SV）で記録し、過不足と買い物リストを確認します。</p>

      <nav className="views" aria-label="画面切替">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            className={view === v.id ? 'view-tab is-active' : 'view-tab'}
            aria-current={view === v.id}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </nav>

      {view === 'plan' && <PlanView plan={plan} dispatch={dispatch} />}
      {view === 'shopping' && <ShoppingList plan={plan} />}
      {view === 'archive' && <ArchiveView plan={plan} dispatch={dispatch} />}
      {view === 'sync' && <SyncView plan={plan} dispatch={dispatch} />}

      <p className="app-note">
        入力はこの端末のこのブラウザに保存されます。別端末と共有するには「同期」タブをご利用ください。
      </p>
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
