import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { normalizeAmount } from '../core';
import type { Ingredient } from '../core';
import {
  INGREDIENT_ADD_LABEL,
  INGREDIENT_HINT,
  INGREDIENT_SECTION_LABEL,
  UNIT_SUGGESTIONS,
} from '../lib/labels';

// 食材（任意）の一覧＋追加の制御コンポーネント。値(ingredients)と onAdd/onRemove を受け、
// 既存エントリ用 IngredientEditor（dispatch 橋渡し）と、追加フォーム EntryForm（local state）が共用する。
// EntryForm の <form> 内にも置けるよう内部は <form> を使わない（ネスト form 回避）。追加はボタン onClick と
// Enter キーで行い、Enter は外側フォームを巻き込まない。追加パネルは折りたたみ（食材を使わない人の
// 主要動線=過不足確認を邪魔しない）。Ingredient は id を持たないので除去は位置(index)指定。
export function IngredientListEditor({
  ingredients,
  onAdd,
  onRemove,
}: {
  ingredients: Ingredient[];
  onAdd: (ingredient: Ingredient) => void;
  onRemove: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(1);
  const [unit, setUnit] = useState('');
  const unitListId = useId();

  function add() {
    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    // 正規化後の amount で妥当性を判定する（生値 0.0004 が正規化で 0 になる穴を塞ぐ）。
    const normalized = normalizeAmount(amount);
    if (trimmedName === '' || trimmedUnit === '' || !(normalized > 0)) return;
    onAdd({ name: trimmedName, amount: normalized, unit: trimmedUnit });
    setName('');
    setAmount(1);
    setUnit('');
    // 連続入力できるよう開いたままにする。
  }

  // 外側フォーム（EntryForm）を巻き込まず、Enter でこの食材だけ追加する。
  // IME 変換確定の Enter（isComposing / keyCode 229）は無視する。native <form> の暗黙送信は変換中を
  // 抑止するが、手動ハンドラは自前で弾かないと日本語の食材名（例「豚肉」）確定で誤追加してしまう。
  function onKeyDownAdd(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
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
                onClick={() => onRemove(index)}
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
          <div className="ingredient-form">
            <input
              type="text"
              className="ingredient-name"
              placeholder="食材"
              aria-label="食材名"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={onKeyDownAdd}
            />
            <input
              type="number"
              className="ingredient-amount"
              min="0"
              step="any"
              aria-label="分量"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              onKeyDown={onKeyDownAdd}
            />
            <input
              type="text"
              className="ingredient-unit"
              list={unitListId}
              placeholder="単位"
              aria-label="単位"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              onKeyDown={onKeyDownAdd}
            />
            <datalist id={unitListId}>
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <button type="button" className="btn-quiet ingredient-add-btn" onClick={add}>
              追加
            </button>
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
              閉じる
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-quiet ingredient-toggle" onClick={() => setOpen(true)}>
          {INGREDIENT_ADD_LABEL}
        </button>
      )}
    </div>
  );
}
