import { groupEntriesByMeal } from '../core';
import type { Day, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { MealSection } from './MealSection';
import type { PlanAction } from '../lib/planReducer';

// 1日ぶんの編集ブロック: 日ラベル・過不足バー（日単位で1つ）・食事ごとのセクション。
export function DayEditor({
  day,
  tier,
  dispatch,
  canRemove,
}: {
  day: Day;
  tier: TargetTier;
  dispatch: (action: PlanAction) => void;
  canRemove: boolean;
}) {
  const groups = groupEntriesByMeal(day.entries);

  return (
    <section className="day">
      <header className="day-header">
        <input
          className="day-label"
          value={day.label}
          aria-label="日のラベル"
          onChange={(e) => dispatch({ type: 'setDayLabel', dayId: day.id, label: e.target.value })}
        />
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
