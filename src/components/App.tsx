import { useEffect, useReducer, useState } from 'react';
import { hasAnyEntries, planHasAnyEntries } from '../core';
import type { Plan } from '../core';
import { PlanView } from './PlanView';
import { EMPTY_SALE_DRAFT, SaleMenuView } from './SaleMenuView';
import { ShoppingList } from './ShoppingList';
import { CalendarView } from './CalendarView';
import { ArchiveView } from './ArchiveView';
import { SyncView } from './SyncView';
import { InstallPrompt } from './InstallPrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { planReducer } from '../lib/planReducer';
import { loadPlan, resolveInitialPlan, savePlan } from '../lib/persistence';
import { newId } from '../lib/id';
import { resetSavedData } from '../lib/recovery';
import { todayIso } from '../lib/clock';
import { ARCHIVE_NOT_SYNCED_HINT } from '../lib/labels';
import '../styles/app.css';

type View = 'plan' | 'sale' | 'shopping' | 'calendar' | 'archive' | 'sync';

const VIEWS: { id: View; label: string }[] = [
  { id: 'plan', label: '献立' },
  { id: 'sale', label: '特売から献立' },
  { id: 'shopping', label: '買い物リスト' },
  { id: 'calendar', label: 'カレンダー' },
  { id: 'archive', label: 'アーカイブ' },
  { id: 'sync', label: '同期' },
];

// 起動時の初期 plan（純粋な resolveInitialPlan に委譲）。副作用（id 採番・今日）だけここで解決する。
// 初期日にも日付を入れて、最初からカレンダーに載るようにする。
function initPlan(): Plan {
  return resolveInitialPlan(loadPlan(), { freshId: newId(), today: todayIso() });
}

function AppInner() {
  const [plan, dispatch] = useReducer(planReducer, undefined, initPlan);
  const [view, setView] = useState<View>('plan');
  const [saleDraft, setSaleDraft] = useState(EMPTY_SALE_DRAFT);
  const [saveFailed, setSaveFailed] = useState(false);

  // 変更のたびに localStorage へ保存（#3 で前倒し。同期コードは #6 P4）。
  // 失敗（容量超過・プライベートモード等）は必ず利用者に伝える。黙って捨てると
  // 「入力できているつもりでリロードすると全部消えている」になるため。
  useEffect(() => {
    setSaveFailed(!savePlan(plan));
  }, [plan]);

  // 1件でも入力した後（価値を体験した後）にだけインストール誘導を出す。
  const engaged = hasAnyEntries(plan.days);
  // 保存失敗の警告は「失うものがあるか」で出す。最後の1日をアーカイブすると空の日が補充される（reducer）ため、
  // 「アクティブは空・アーカイブに実データ」は正常に起きる。engaged だけで判定すると、
  // 履歴しか持たない人にこそ警告が届かない。
  const hasData = planHasAnyEntries(plan);

  return (
    <main className="container app">
      {/* ページ見出し(h1)とリードは app.astro に静的(SSR)で置く（初期 HTML に本文を出し、低価値判定を避ける・#15）。
          ここは島＝ツール本体に専念する。 */}
      <InstallPrompt engaged={engaged} />

      {/* 失うものがある時だけ警告する。プライベートモードの初回訪問者は plan が空なので、
          何も入力していない段階でいきなりアラートを浴びない（読み物→/app の入口を潰さない）。 */}
      {saveFailed && hasData && (
        <p className="save-error" role="alert">
          この端末に保存できませんでした（保存容量がいっぱい、またはブラウザのプライベートモードの可能性があります）。
          このまま入力は続けられますが、<strong>閉じると失われます</strong>。「同期」タブでコードを発行すると入力中の献立を
          サーバへ預けられます。{ARCHIVE_NOT_SYNCED_HINT}「アーカイブ」タブの書き出しでお控えください。
        </p>
      )}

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
      {view === 'sale' && (
        <SaleMenuView plan={plan} dispatch={dispatch} draft={saleDraft} onDraftChange={setSaleDraft} />
      )}
      {view === 'shopping' && <ShoppingList plan={plan} />}
      {view === 'calendar' && <CalendarView plan={plan} dispatch={dispatch} />}
      {view === 'archive' && <ArchiveView plan={plan} dispatch={dispatch} />}
      {view === 'sync' && <SyncView plan={plan} dispatch={dispatch} />}

      <p className="app-note">
        入力はこの端末のこのブラウザに保存されます。別端末と共有するには「同期」タブをご利用ください。
      </p>
    </main>
  );
}

// 島のルート。初期化/描画エラーで fallback が固着しないよう ErrorBoundary で包む。
// onReset（壊れた保存データを消して開き直す）の手続きは lib/recovery.ts。
export default function App() {
  return (
    <ErrorBoundary onReset={() => resetSavedData()}>
      <AppInner />
    </ErrorBoundary>
  );
}
