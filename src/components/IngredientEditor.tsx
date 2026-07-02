import { useId, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { normalizeAmount } from '../core';
import type { Entry } from '../core';
import {
  INGREDIENT_ADD_LABEL,
  INGREDIENT_HINT,
  INGREDIENT_SECTION_LABEL,
  UNIT_SUGGESTIONS,
} from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';

// 1エントリの食材（任意）の一覧＋追加フォーム（#4 P2）。入れた食材だけが買い物リストに集約される。
// 追加フォームは折りたたみ（食材を使わない人が主要動線=過不足確認を邪魔しないため／殿確定）。
// Ingredient は id を持たないので、除去は位置(index)指定。
export function IngredientEditor({
  dayId,
  entry,
  dispatch,
}: {
  dayId: string;
  entry: Entry;
  dispatch: (action: PlanAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(1);
  const [unit, setUnit] = useState('');
  const unitListId = useId();
  const ingredients = entry.ingredients ?? [];

  function add(event: SyntheticEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    // 正規化後の amount で妥当性を判定する（生値 0.0004 が正規化で 0 になる穴を塞ぐ）。
    const normalized = normalizeAmount(amount);
    if (trimmedName === '' || trimmedUnit === '' || !(normalized > 0)) return;
    dispatch({
      type: 'addIngredient',
      dayId,
      entryId: entry.id,
      name: trimmedName,
      amount: normalized,
      unit: trimmedUnit,
    });
    setName('');
    setAmount(1);
    setUnit('');
    // 連続入力できるよう開いたままにする。
  }

  return (
    <div className="ingredients">
      {ingredients.length > 0 && (
        <ul className="ingredient-list">
          {ingredients.map((ing, index) => (
            // Ingredient に id が無いため index を key に使う（短い一覧・並べ替えなし）。
            <li key={index} className="ingredient-item">
              <span>
                {ing.name} {ing.amount}
                {ing.unit}
              </span>
              <button
                type="button"
                className="btn-danger btn-x"
                aria-label={`${ing.name} を削除`}
                onClick={() =>
                  dispatch({ type: 'removeIngredient', dayId, entryId: entry.id, index })
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="ingredient-panel">
          <p className="ingredient-section">{INGREDIENT_SECTION_LABEL}</p>
          <p className="ingredient-hint">{INGREDIENT_HINT}</p>
          <form className="ingredient-form" onSubmit={add}>
            <input
              type="text"
              className="ingredient-name"
              placeholder="食材"
              aria-label="食材名"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              type="number"
              className="ingredient-amount"
              min="0"
              step="any"
              aria-label="分量"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            <input
              type="text"
              className="ingredient-unit"
              list={unitListId}
              placeholder="単位"
              aria-label="単位"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
            <datalist id={unitListId}>
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <button type="submit" className="btn-quiet">
              追加
            </button>
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
              閉じる
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          className="btn-quiet ingredient-toggle"
          onClick={() => setOpen(true)}
        >
          {INGREDIENT_ADD_LABEL}
        </button>
      )}
    </div>
  );
}
