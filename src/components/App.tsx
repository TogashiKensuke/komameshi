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
import { UnreadableDataNotice } from './UnreadableDataNotice';
import { useViewScroll } from './useViewScroll';
import { planReducer } from '../lib/planReducer';
import {
  clearUnreadableCopy,
  keepUnreadablePlan,
  loadPlan,
  readSavedPlanText,
  readUnreadableCopy,
  resolveInitialPlan,
  savePlan,
} from '../lib/persistence';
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
  const [unreadable, setUnreadable] = useState(keepUnreadablePlan);
  const [view, setView] = useState<View>('plan');
  const [saleDraft, setSaleDraft] = useState(EMPTY_SALE_DRAFT);
  const [saveFailed, setSaveFailed] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [keepSyncMounted, setKeepSyncMounted] = useState(false);
  const { areaRef, rememberPosition } = useViewScroll<View>(view, 'plan');

  function persist(): boolean {
    const saved = savePlan(plan);
    setSaveFailed(!saved);
    return saved;
  }

  // 変更のたびに localStorage へ保存（#3 で前倒し。同期コードは #6 P4）。
  // 失敗（容量超過・プライベートモード等）は必ず利用者に伝える。黙って捨てると
  // 「入力できているつもりでリロードすると全部消えている」になるため。
  // 控えを残せていない元データが保存場所にある間は書かない（書くと元データが失われる・#56）。
  const canSave = unreadable.original === null;
  useEffect(() => {
    if (canSave) persist();
  }, [plan, canSave]);

  // 別のタブが先に片付けていると、画面に出ているものとは別のデータを消してしまう。
  // 端末の中身が画面と違えば何も消さず、再読み込みを勧める。
  function whenUnchanged(discard: () => void) {
    const unchanged =
      readUnreadableCopy() === unreadable.copy &&
      (unreadable.original === null || readSavedPlanText() === unreadable.original);
    if (unchanged) {
      discard();
    } else if (
      window.confirm(
        '別のタブで保存データが変わったため、何も消していません。再読み込みして最新の状態を表示しますか？この画面で保存されていない入力は失われます。',
      )
    ) {
      location.reload();
    }
  }

  function discardCopy() {
    clearUnreadableCopy();
    // 控えが空いたので、待っていた元データがあればここで次の控えになる。
    const next = keepUnreadablePlan();
    setUnreadable(next);
    // 控えが容量を塞いで保存に失敗していたなら、次の入力を待たずに書き直す。
    // 失敗していないときは書かない（別のタブが保存した新しい献立を、控えを消すだけの操作で潰さない）。
    if (saveFailed && next.original === null) persist();
  }

  // 先に消さず、いまの献立で直接上書きする。書けなかったときに元データまで失わないため。
  function replaceOriginal() {
    if (persist()) setUnreadable({ ...unreadable, original: null });
  }

  // 同期の通信中に別のタブへ移ったら、同期の画面を隠したまま残す（#62）。外すと、足した料理が取り込み前の退避に
  // 入らず、戻ったときに通信中のボタンも押せてしまう。結果を読んでから離れたときは、ふだんどおり外す。
  function changeView(next: View) {
    if (view === 'sync' && next !== 'sync') setKeepSyncMounted(syncBusy);
    rememberPosition();
    setView(next);
  }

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

      <UnreadableDataNotice
        unreadable={unreadable}
        onDiscardCopy={() => whenUnchanged(discardCopy)}
        onReplaceOriginal={() => whenUnchanged(replaceOriginal)}
      />

      {/* 失うものがある時だけ警告する。プライベートモードの初回訪問者は plan が空なので、
          何も入力していない段階でいきなりアラートを浴びない（読み物→/app の入口を潰さない）。
          元データの置き換えに失敗したときは、押した結果を伝えるため空でも出す。 */}
      {saveFailed && (hasData || !canSave) && (
        <p className="save-error" role="alert">
          この端末に保存できませんでした（保存容量がいっぱい、またはブラウザのプライベートモードの可能性があります）。
          このまま入力は続けられますが、<strong>閉じると失われます</strong>。「同期」タブでコードを発行すると入力中の献立を
          サーバへ預けられます。{ARCHIVE_NOT_SYNCED_HINT}「アーカイブ」タブの書き出しでお控えください。
        </p>
      )}

      <div ref={areaRef}>
        <nav className="views" aria-label="画面切替">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              className={view === v.id ? 'view-tab pill-tab is-active' : 'view-tab pill-tab'}
              aria-current={view === v.id}
              onClick={() => changeView(v.id)}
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
        {(view === 'sync' || keepSyncMounted) && (
          <div hidden={view !== 'sync'}>
            <SyncView plan={plan} dispatch={dispatch} canSave={canSave} onBusyChange={setSyncBusy} />
          </div>
        )}

        <p className="app-note">
          {canSave && '入力はこの端末のこのブラウザに保存されます。'}別端末と共有するには「同期」タブをご利用ください。
        </p>
      </div>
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
