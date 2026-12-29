import { useState } from 'react';
import { defaultDayLabel, groupEntriesByMeal, ISO_DATE_MAX, ISO_DATE_MIN } from '../core';
import type { Day, Entry, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { DishSuggestions } from './DishSuggestions';
import { MealSection } from './MealSection';
import { ShareBalanceButton } from './ShareBalanceButton';
import { archiveEvictConfirm, archiveEvictHint, formatDayDate } from '../lib/labels';
import { newId } from '../lib/id';
import { todayIso } from '../lib/clock';
import type { PlanAction } from '../lib/planReducer';
import { trackToolEvent } from '../lib/tool-events';

// 1日ぶんの編集ブロック: 見出し（日付があれば日付・無ければ通し番号）・日付入力（既定で入る。外せる）・
// 過不足ゲージ・食事ごとのセクション。日の識別は「通し番号 or 日付」だけを見せ、名前ラベルは
// UI に出さない（番号で十分）。data 上の label はアーカイブ表示用の自動値として保持する
// （編集中の画面＝献立/買い物/書き出しは位置の通し番号 index+1 を使う）。
export function DayEditor({
  day,
  index,
  tier,
  dispatch,
  takenDates,
  evictedDayLabel,
}: {
  day: Day;
  /** plan.days 内の位置（0 始まり）。見出しの通し番号（index+1）に使う。 */
  index: number;
  tier: TargetTier;
  dispatch: (action: PlanAction) => void;
  /** 他の日が使っている日付。重複入力を無反応にせずメッセージで返すために受け取る。 */
  takenDates: string[];
  /**
   * この日を退避したとき押し出されて消える記録の表示名（消えるものが無ければ null）。
   * 件数と上限ではなく「何が消えるか」を受け取るのは、消える対象の決定を core に置いたまま
   * UI では名指しで同意を取れるようにするため（core の nextEvictedArchiveDay）。
   */
  evictedDayLabel: string | null;
}) {
  const groups = groupEntriesByMeal(day.entries);
  // 重複日付は setDayDate が無言で無視するので、UI 側で気づけるよう理由を表示する。
  const [duplicate, setDuplicate] = useState(false);
  // 退避を取りやめたことを伝える（confirm を拒否しても押しても無反応、に見せない）。
  const [canceled, setCanceled] = useState(false);
  // 空の日は退避しても無意味＋履歴を汚すので不可（disabled の理由 = この1つの述語）。
  const canArchive = day.entries.length > 0;
  // 消した料理の控え（末尾が最新）。食事ごとに、最後に消したものから1件ずつ戻せる。画面だけの状態で、保存も同期もしない。
  const [removedEntries, setRemovedEntries] = useState<{ entry: Entry; mealIndex: number }[]>([]);
  // 同期の取り込みで先に戻っていた料理は除く。
  const undoableEntries = removedEntries.filter(
    (removal) => !day.entries.some((entry) => entry.id === removal.entry.id),
  );

  function archiveThisDay() {
    // 完全削除（ArchiveView）に confirm があるのに、押し出しによる消滅だけ無告知なのは
    // 保護レベルの不揃いなので、同じ重みで、何が消えるかを名指しして確認する。
    if (evictedDayLabel && !window.confirm(archiveEvictConfirm(evictedDayLabel))) {
      setCanceled(true);
      return;
    }
    setCanceled(false);
    // 補充される日の既定日付は reducer が「退避後の plan」に対して決める（いま退避した日と
    // 同じ日付にすると、その履歴が復元できなくなるため）。ここでは今日だけ渡す。
    dispatch({ type: 'archiveDay', dayId: day.id, refillId: newId(), today: todayIso() });
  }

  function changeDate(value: string) {
    if (value !== '' && takenDates.includes(value)) {
      setDuplicate(true);
      return;
    }
    setDuplicate(false);
    dispatch({ type: 'setDayDate', dayId: day.id, date: value });
  }

  return (
    <section className="day">
      <header className="day-header">
        <div className="day-heading">
          <span
            className="day-heading-text"
            // 見た目は数字のみ。SR には文脈が要るので未日付時は「N日目」を読ませる（"N日目" の生成元は core に一本化）。
            aria-label={day.date ? undefined : defaultDayLabel(index + 1)}
          >
            {day.date ? formatDayDate(day.date) : index + 1}
          </span>
          <input
            type="date"
            className="day-date-input"
            value={day.date ?? ''}
            min={ISO_DATE_MIN}
            max={ISO_DATE_MAX}
            aria-label="日付"
            onChange={(e) => changeDate(e.target.value)}
          />
          {duplicate && <span className="day-date-note">この日付は他の日にあります</span>}
        </div>
        <button
          type="button"
          className="btn-quiet"
          // 消さずにアーカイブへ退避（完全削除はアーカイブ画面から）。#13。最後の1日でも可＝空になる場合は
          // reducer がまっさらな1日を補充する（refillId を渡す）。空の日は退避しても無意味＋履歴を汚すので不可。
          disabled={!canArchive}
          title={canArchive ? undefined : '料理を追加すると退避できます'}
          onClick={archiveThisDay}
        >
          アーカイブ
        </button>
        {/* 押す前に「引き換えに何が消えるか」を出す（confirm は押した後の最後の砦）。
            ボタンの外に出すのは、読み上げのボタン名を「アーカイブ」のまま保つため。 */}
        {evictedDayLabel && canArchive && (
          <span className="day-archive-warn">{archiveEvictHint(evictedDayLabel)}</span>
        )}
        {canceled && (
          <span className="day-date-note" role="status">
            アーカイブを取りやめました
          </span>
        )}
      </header>

      <BalanceBars day={day} tier={tier} />
      {/* 提案から足した料理は食事を決めずに入れる（「その他」に並ぶ）。どの食事で食べるかは提案の時点では分からないため。 */}
      <DishSuggestions
        day={day}
        tier={tier}
        onAdd={(suggestion) => {
          dispatch({ type: 'addEntry', dayId: day.id, id: newId(), ...suggestion });
          trackToolEvent('entry_add');
        }}
      />
      <ShareBalanceButton day={day} index={index} tier={tier} />

      {groups.map((group) => {
        const lastRemoved = undoableEntries.filter((removal) => removal.entry.meal === group.meal).at(-1);
        // 朝/昼/夜は常に表示（空でも追加できる）。「その他」は既存エントリか、元に戻せる料理がある時だけ。
        if (group.meal === undefined && group.entries.length === 0 && !lastRemoved) return null;
        return (
          <MealSection
            key={group.meal ?? 'unset'}
            dayId={day.id}
            meal={group.meal}
            entries={group.entries}
            dispatch={dispatch}
            removedEntry={lastRemoved?.entry ?? null}
            onBeforeRemoveEntry={(entry, mealIndex) =>
              // 取り込みで戻った料理をもう一度消したときは、同じ料理の古い控えと入れ替える。
              setRemovedEntries((prev) => [
                ...prev.filter((removal) => removal.entry.id !== entry.id),
                { entry, mealIndex },
              ])
            }
            onUndoRemove={() => {
              if (!lastRemoved) return;
              dispatch({ type: 'restoreEntry', dayId: day.id, ...lastRemoved });
              setRemovedEntries((prev) => prev.filter((removal) => removal.entry.id !== lastRemoved.entry.id));
            }}
          />
        );
      })}
    </section>
  );
}
