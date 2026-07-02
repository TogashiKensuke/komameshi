import { canAddDay, hasDayWithDate, MAX_ARCHIVE, MAX_DAYS } from '../core';
import type { Plan } from '../core';
import { categorySummary, dayDisplayLabel } from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';

// 「アーカイブ」ビュー（#13）: 退避した日を新しい順で読み取り表示し、復元 / 完全削除する。
// アーカイブは plan.archive（買い物リスト・過不足には含めない履歴）。
// 復元はアクティブが上限未満、かつ日付がアクティブと衝突しないときだけ（衝突は理由を表示）。
export function ArchiveView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  const archive = plan.archive ?? [];

  if (archive.length === 0) {
    return (
      <section className="archive">
        <p className="app-note">
          アーカイブした日はまだありません。献立タブの各日で「アーカイブ」を押すと、消さずにここへ退避できます。
        </p>
      </section>
    );
  }

  const activeIsFull = !canAddDay(plan); // アクティブが MAX_DAYS 到達なら復元不可
  const items = [...archive].reverse(); // 末尾が新しい → 新しい順で表示

  function purge(dayId: string) {
    if (window.confirm('この記録を完全に削除しますか？元に戻せません。')) {
      dispatch({ type: 'deleteArchivedDay', dayId });
    }
  }

  return (
    <section className="archive">
      <p className="app-note">
        退避した日の記録です（買い物リスト・過不足には含みません）。「復元」でアクティブな献立へ戻せます。
      </p>
      {activeIsFull && (
        <p className="app-note">
          アクティブが上限（{MAX_DAYS}日）のため復元できません。献立を1つアーカイブすると戻せます。
        </p>
      )}
      {archive.length >= MAX_ARCHIVE && (
        <p className="app-note">
          アーカイブは上限（{MAX_ARCHIVE}件）です。これ以上アーカイブすると、古いものから自動で消えます。
        </p>
      )}
      <ul className="archive-list">
        {items.map((day) => {
          const summary = categorySummary(day.entries);
          // 日付ありの日は、同じ日付がアクティブにあると復元で衝突する（addDay が拒否する）。
          const dateClash = day.date !== undefined && hasDayWithDate(plan.days, day.date);
          const canRestore = !activeIsFull && !dateClash;
          return (
            <li key={day.id} className="archive-item">
              <div className="archive-header">
                <span className="archive-day-label">{dayDisplayLabel(day)}</span>
                <span className="archive-summary">
                  {day.entries.length}品{summary && ` / ${summary}`}
                  {/* 上限時は上部注記が全件不可を説明するので、個別の日付衝突理由は出さない。 */}
                  {dateClash && !activeIsFull && ' ・同じ日付がアクティブにあります'}
                </span>
              </div>
              <div className="archive-actions">
                <button
                  type="button"
                  className="btn-quiet"
                  disabled={!canRestore}
                  onClick={() => dispatch({ type: 'restoreDay', dayId: day.id })}
                >
                  復元
                </button>
                <button type="button" className="btn-danger" onClick={() => purge(day.id)}>
                  完全に削除
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
