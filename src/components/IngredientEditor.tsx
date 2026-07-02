import type { Entry } from '../core';
import { IngredientListEditor } from './IngredientListEditor';
import type { PlanAction } from '../lib/planReducer';

// 既存エントリの食材編集: 一覧の値は entry.ingredients、追加/除去は dispatch へ橋渡しする
// （UI は IngredientListEditor を共用。追加フォーム EntryForm も同じ UI を local state で使う）。#4 P2。
export function IngredientEditor({
  dayId,
  entry,
  dispatch,
}: {
  dayId: string;
  entry: Entry;
  dispatch: (action: PlanAction) => void;
}) {
  return (
    <IngredientListEditor
      ingredients={entry.ingredients ?? []}
      onAdd={({ name, amount, unit }) =>
        dispatch({ type: 'addIngredient', dayId, entryId: entry.id, name, amount, unit })
      }
      onRemove={(index) => dispatch({ type: 'removeIngredient', dayId, entryId: entry.id, index })}
    />
  );
}
