import type { Day, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { EntryForm } from './EntryForm';
import { CATEGORY_LABELS } from '../lib/labels';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';

// 1日ぶんの編集ブロック: 日ラベル・過不足バー・エントリ一覧・追加フォーム。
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
            className="btn-quiet"
            onClick={() => dispatch({ type: 'removeDay', dayId: day.id })}
          >
            この日を削除
          </button>
        )}
      </header>

      <BalanceBars day={day} tier={tier} />

      {day.entries.length > 0 && (
        <ul className="entries">
          {day.entries.map((entry) => (
            <li key={entry.id} className="entry">
              <span className="entry-cat">{CATEGORY_LABELS[entry.category]}</span>
              <span className="entry-dish">{entry.dishName}</span>
              <span className="entry-sv">{entry.sv}つ</span>
              <button
                type="button"
                className="btn-quiet"
                aria-label={`${entry.dishName} を削除`}
                onClick={() => dispatch({ type: 'removeEntry', dayId: day.id, entryId: entry.id })}
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )}

      <EntryForm
        onAdd={(draft) =>
          dispatch({ type: 'addEntry', dayId: day.id, id: newId(), ...draft })
        }
      />
    </section>
  );
}
