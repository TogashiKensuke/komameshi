import { useState } from 'react';
import { groupEntriesByMeal, ISO_DATE_MAX, ISO_DATE_MIN } from '../core';
import type { Day, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { MealSection } from './MealSection';
import { formatDayDate } from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';

// 1日ぶんの編集ブロック: 日付・過不足バー（日単位で1つ）・食事ごとのセクション。
export function DayEditor({
  day,
  tier,
  dispatch,
  canRemove,
  takenDates,
}: {
  day: Day;
  tier: TargetTier;
  dispatch: (action: PlanAction) => void;
  canRemove: boolean;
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
          <input
            type="date"
            className="day-date-input"
            value={day.date ?? ''}
            min={ISO_DATE_MIN}
            max={ISO_DATE_MAX}
            aria-label="日付"
            onChange={(e) => changeDate(e.target.value)}
          />
          <span className="day-heading-text">{formatDayDate(day.date)}</span>
          {duplicate && <span className="add-day-note">この日付は他の日にあります</span>}
        </div>
        {canRemove && (
          <button
            type="button"
            className="btn-danger"
            onClick={() => dispatch({ type: 'removeDay', dayId: day.id })}
          >
            この日を削除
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
