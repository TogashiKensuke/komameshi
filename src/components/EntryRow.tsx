import { CATEGORIES, normalizeSv, SV_MAX, SV_STEP } from '../core';
import type { Category, Entry, EntryPatch } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';
import { IngredientEditor } from './IngredientEditor';
import type { PlanAction } from '../lib/planReducer';

// 1エントリの行。区分/料理名/SV をインライン編集できる（updateEntry は ingredients を保持するので
// 「SV 修正で食材が全消し」の破壊操作にならない）。SV は離れたとき（blur）に 0.5 グリッドへ寄せる。
export function EntryRow({
  dayId,
  entry,
  dispatch,
}: {
  dayId: string;
  entry: Entry;
  dispatch: (action: PlanAction) => void;
}) {
  function applyPatch(patch: EntryPatch) {
    dispatch({ type: 'updateEntry', dayId, entryId: entry.id, patch });
  }

  return (
    <li className="entry">
      <div className="entry-main">
        <select
          className="entry-cat"
          aria-label="区分"
          value={entry.category}
          onChange={(e) => applyPatch({ category: e.target.value as Category })}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <input
          className="entry-dish"
          type="text"
          aria-label="料理名"
          value={entry.dishName}
          onChange={(e) => applyPatch({ dishName: e.target.value })}
        />
        <input
          className="entry-sv"
          type="number"
          aria-label="SV（つ）"
          min={SV_STEP}
          max={SV_MAX}
          step={SV_STEP}
          value={entry.sv}
          onChange={(e) => {
            const n = Number(e.target.value);
            applyPatch({ sv: Number.isFinite(n) ? n : 0 });
          }}
          onBlur={() => applyPatch({ sv: normalizeSv(entry.sv) })}
        />
        <button
          type="button"
          className="btn-danger"
          aria-label={`${entry.dishName} を削除`}
          onClick={() => dispatch({ type: 'removeEntry', dayId, entryId: entry.id })}
        >
          削除
        </button>
      </div>
      <IngredientEditor dayId={dayId} entry={entry} dispatch={dispatch} />
    </li>
  );
}
