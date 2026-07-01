import { useState } from 'react';
import { CATEGORIES, categoryTotalsOf } from '../core';
import type { Entry, Meal } from '../core';
import { EntryRow } from './EntryRow';
import { EntryForm } from './EntryForm';
import { CATEGORY_LABELS, MEAL_LABELS, MEAL_UNSET_LABEL } from '../lib/labels';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';

// 食事ごとの SV 小計テキスト（例「主食2・副菜1」）。0 の区分は出さない。
// 過不足グラフは日単位で1つのまま、食事ごとの内訳をテキストで補う（殿確定）。
function subtotalText(entries: Entry[]): string {
  const totals = categoryTotalsOf(entries);
  return CATEGORIES.filter((category) => totals[category] > 0)
    .map((category) => `${CATEGORY_LABELS[category]}${totals[category]}`)
    .join('・');
}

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
  const subtotal = subtotalText(entries);

  return (
    <div className="meal-section">
      <div className="meal-heading-row">
        <h4 className="meal-heading subheading">{meal ? MEAL_LABELS[meal] : MEAL_UNSET_LABEL}</h4>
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
            onAdd={(draft) => dispatch({ type: 'addEntry', dayId, id: newId(), ...draft })}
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
