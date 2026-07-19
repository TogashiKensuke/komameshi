import {
  archivedDays,
  archivedDaysNewestFirst,
  archiveSnapshot,
  canAddDay,
  hasAnyEntries,
  hasDayWithDate,
  isArchiveFull,
  MAX_DAYS,
} from '../core';
import type { Plan } from '../core';
import {
  ARCHIVE_EXPORT_NOTE,
  ARCHIVE_LIMIT_NOTICE,
  archivedDayLabel,
  daySummary,
} from '../lib/labels';
import { archiveRows } from '../lib/exporters';
import { downloadCsv, downloadJson } from '../lib/download';
import { todayIso } from '../lib/clock';
import { ExportGroup } from './ExportGroup';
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
  const archive = archivedDays(plan);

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
  const items = archivedDaysNewestFirst(plan); // 表示は新しい順（配列規約は core が持つ）

  function purge(dayId: string) {
    if (window.confirm('この記録を完全に削除しますか？元に戻せません。')) {
      dispatch({ type: 'deleteArchivedDay', dayId });
    }
  }

  return (
    <section className="archive">
      <p className="app-note">
        退避した日の記録です（買い物リスト・過不足には含みません）。「復元」で編集中の献立へ戻せます。
        日付順に見返す・献立をコピーするなら「カレンダー」タブへ。
      </p>
      {activeIsFull && (
        <p className="app-note">
          編集中の献立が上限（{MAX_DAYS}日）のため復元できません。献立を1つアーカイブすると戻せます。
        </p>
      )}
      {isArchiveFull(plan) && <p className="app-note">{ARCHIVE_LIMIT_NOTICE}</p>}
      <ul className="archive-list">
        {items.map((day) => {
          // 日付ありの日は、同じ日付がアクティブにあると復元で衝突する（addDay が拒否する）。
          const dateClash = day.date !== undefined && hasDayWithDate(plan.days, day.date);
          const canRestore = !activeIsFull && !dateClash;
          return (
            <li key={day.id} className="archive-item">
              <div className="archive-header">
                <span className="archive-day-label">{archivedDayLabel(day)}</span>
                <span className="archive-summary">{daySummary(day.entries)}</span>
                {/* 上限時は上部注記が全件不可を説明するので、個別の日付衝突理由は出さない。
                    要約とは別の span にするのは、要約内の区切り（「、」）と混ざって読めなくなるため。 */}
                {dateClash && !activeIsFull && (
                  <span className="archive-clash-note">同じ日付が編集中の献立にあります</span>
                )}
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

      <ArchiveExport plan={plan} />
    </section>
  );
}

// アーカイブを端末外へ出す唯一の導線。同期は archive を運ばず、上限超過・完全削除・保存容量超過は
// いずれも復旧手段が無いので、「消える前に控えを取る」手段をこの画面に置く。
// 2形式を出すのは役割が違うため: CSV は人が読む/表計算で開く用、JSON は構造を保った控え用
// （CSV は食材メモ・id を落とすので、それだけでは元に戻せない）。
function ArchiveExport({ plan }: { plan: Plan }) {
  // 中身の有無は archive の実データで判断する（書き出し結果の行数から逆算しない）。
  const hasEntries = hasAnyEntries(archivedDays(plan));
  const disabledReason = hasEntries ? undefined : '料理の入った記録がありません';
  // 控えは複数回取るので、ファイル名に日付を入れてどれが新しいか分かるようにする。
  const stamp = todayIso();
  return (
    <ExportGroup title="アーカイブを書き出し" note={ARCHIVE_EXPORT_NOTE}>
      <button
        type="button"
        className="btn-quiet"
        disabled={!hasEntries}
        title={disabledReason}
        onClick={() => downloadCsv(`komameshi-archive-${stamp}.csv`, archiveRows(plan))}
      >
        CSV（表で見る）
      </button>
      <button
        type="button"
        className="btn-quiet"
        disabled={!hasEntries}
        title={disabledReason}
        onClick={() => downloadJson(`komameshi-archive-${stamp}.json`, archiveSnapshot(plan))}
      >
        JSON（控え用）
      </button>
    </ExportGroup>
  );
}
