import { useState } from 'react';
import type { Entry, Meal } from '../core';
import { EntryRow } from './EntryRow';
import { EntryForm } from './EntryForm';
import { categorySummary, mealLabel } from '../lib/labels';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';
import { trackToolEvent } from '../lib/tool-events';

// 1食事ぶんのセクション: 見出し＋SV小計＋エントリ＋「＋料理を追加」。追加した食事は所属セクションで確定する
// ので誤入力が起きない。「その他」は既存（食事未指定）エントリの表示のみで、追加は朝/昼/夜から行う。
export function MealSection({
  dayId,
  meal,
  entries,
  dispatch,
}: {
  dayId: string;
  meal: Meal | undefined;
  entries: Entry[];
  dispatch: (action: PlanAction) => void;
}) {
  const [adding, setAdding] = useState(false);
  const canAdd = meal !== undefined;
  // 過不足グラフは日単位で1つのまま、食事ごとの内訳をテキストで補う（殿確定）。
  const subtotal = categorySummary(entries);

  return (
    <div className="meal-section">
      <div className="meal-heading-row">
        <h4 className="meal-heading subheading">{mealLabel(meal)}</h4>
        {subtotal && <span className="meal-subtotal">{subtotal}</span>}
      </div>

      {entries.length > 0 && (
        <ul className="entries">
          {entries.map((entry) => (
            <EntryRow key={entry.id} dayId={dayId} entry={entry} dispatch={dispatch} />
          ))}
        </ul>
      )}

      {canAdd &&
        (adding ? (
          <EntryForm
            meal={meal}
            onAdd={(draft) => {
              dispatch({ type: 'addEntry', dayId, id: newId(), ...draft });
              trackToolEvent('entry_add');
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" className="btn-quiet meal-add" onClick={() => setAdding(true)}>
            ＋ 料理を追加
          </button>
        ))}
    </div>
  );
}
