import { useEffect, useReducer, useState } from 'react';
import type { Plan } from '../core';
import { PlanView } from './PlanView';
import { ShoppingList } from './ShoppingList';
import { ArchiveView } from './ArchiveView';
import { SyncView } from './SyncView';
import { InstallPrompt } from './InstallPrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { planReducer } from '../lib/planReducer';
import { clearPlan, loadPlan, resolveInitialPlan, savePlan } from '../lib/persistence';
import { newId } from '../lib/id';
import { GUIDE_ANCHOR_ID } from '../lib/links';
import '../styles/app.css';

type View = 'plan' | 'shopping' | 'archive' | 'sync';

const VIEWS: { id: View; label: string }[] = [
  { id: 'plan', label: '献立' },
  { id: 'shopping', label: '買い物リスト' },
  { id: 'archive', label: 'アーカイブ' },
  { id: 'sync', label: '同期' },
];

// 起動時の初期 plan（純粋な resolveInitialPlan に委譲）。補充日 id だけ副作用の newId で渡す。
function initPlan(): Plan {
  return resolveInitialPlan(loadPlan(), newId());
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
      <p className="lead">
        食事バランスガイドの5区分（つ／SV）で、その日の献立を記録し、過不足と買い物リストを確認します。{' '}
        <a className="lead-link" href={`/#${GUIDE_ANCHOR_ID}`}>
          食事バランスガイドとは？
        </a>
      </p>

      <nav className="views" aria-label="画面切替">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            className={view === v.id ? 'view-tab pill-tab is-active' : 'view-tab pill-tab'}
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
