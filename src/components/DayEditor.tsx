import { useState } from 'react';
import { groupEntriesByMeal, ISO_DATE_MAX, ISO_DATE_MIN } from '../core';
import type { Day, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { MealSection } from './MealSection';
import { dayDisplayLabel } from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';

// 1日ぶんの編集ブロック: 見出し（日付があれば日付・無ければ名前）・名前入力・日付入力（任意で選ぶ）・
// 過不足バー・食事ごとのセクション。ベースは名前で識別し、日付は各日で後から選べる。
export function DayEditor({
  day,
  tier,
  dispatch,
  canArchive,
  takenDates,
}: {
  day: Day;
  tier: TargetTier;
  dispatch: (action: PlanAction) => void;
  /** アーカイブできるか（最後の1日は退避させない＝常に1日以上を残す）。 */
  canArchive: boolean;
  /** 他の日が使っている日付。重複入力を無反応にせずメッセージで返すために受け取る。 */
  takenDates: string[];
}) {
  const groups = groupEntriesByMeal(day.entries);
  // 重複日付は setDayDate が無言で無視するので、UI 側で気づけるよう理由を表示する。
  const [duplicate, setDuplicate] = useState(false);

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
          <span className="day-heading-text">{dayDisplayLabel(day)}</span>
          <input
            type="date"
            className="day-date-input"
            value={day.date ?? ''}
            min={ISO_DATE_MIN}
            max={ISO_DATE_MAX}
            aria-label="日付"
            onChange={(e) => changeDate(e.target.value)}
          />
          <input
            type="text"
            className="day-label-input"
            value={day.label}
            placeholder="名前（例: 1日目）"
            aria-label="日の名前"
            onChange={(e) => dispatch({ type: 'setDayLabel', dayId: day.id, label: e.target.value })}
          />
          {duplicate && <span className="day-date-note">この日付は他の日にあります</span>}
        </div>
        {canArchive && (
          <button
            type="button"
            className="btn-quiet"
            // 消さずにアーカイブへ退避（完全削除はアーカイブ画面から）。#13
            onClick={() => dispatch({ type: 'archiveDay', dayId: day.id })}
          >
            アーカイブ
          </button>
        )}
      </header>

      <BalanceBars day={day} tier={tier} />

      {groups.map((group) => {
        // 朝/昼/夜は常に表示（空でも追加できる）。「その他」は既存エントリがある時だけ。
        if (group.meal === undefined && group.entries.length === 0) return null;
        return (
          <MealSection
            key={group.meal ?? 'unset'}
            dayId={day.id}
            meal={group.meal}
            entries={group.entries}
            dispatch={dispatch}
          />
        );
      })}
    </section>
  );
}
