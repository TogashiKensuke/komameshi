import { useId, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { examplesFor, normalizeRecipeUrl, normalizeSv, RECIPE_URL_MAX_LENGTH, SV_MAX, SV_STEP } from '../core';
import type { Category, Ingredient, Meal } from '../core';
import { CategoryOptions } from './CategoryOptions';
import { IngredientListEditor } from './IngredientListEditor';

export interface EntryDraft {
  category: Category;
  sv: number;
  dishName: string;
  meal?: Meal;
  recipeUrl?: string;
  ingredients?: Ingredient[];
}

// 1エントリ（区分・SV・料理名・レシピURL・食材）の入力フォーム。食事は所属セクションで確定するのでフォームには
// 持たない（meal は prop で受け、そのまま登録する）。料理名は category×sv の例（examplesFor）を datalist で補完。
// レシピURL・食材も追加時に入れられる（殿 2026-07-02: 追加後に開き直さないと入れられなかったのを解消。
// 折りたたみビューは軽いままなので追加/編集フォームが伸びるのは許容）。食材UIは IngredientListEditor を編集行と共用。
// URL 欄は type="text"（type="url" だと不正URLでネイティブ検証が form 送信ごと止め、任意項目が料理登録を阻害する）。
export function EntryForm({
  meal,
  onAdd,
  onCancel,
}: {
  meal?: Meal;
  onAdd: (draft: EntryDraft) => void;
  onCancel?: () => void;
}) {
  const [category, setCategory] = useState<Category>('shushoku');
  const [sv, setSv] = useState(1);
  const [dishName, setDishName] = useState('');
  const [recipeUrl, setRecipeUrl] = useState('');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  // 食材パネル（子）の保留入力・開閉を料理登録のたびにリセットするための remount キー。
  const [addSeq, setAddSeq] = useState(0);
  const dishRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const suggestions = examplesFor(category, sv);

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const name = dishName.trim();
    // 空の料理名と、数値化できない SV は弾く。SV は 0.5 刻み/上限へ正規化してから登録する。
    if (name === '' || !Number.isFinite(sv)) {
      if (name === '') dishRef.current?.focus(); // 無反応を避け、料理名欄へ誘導する。
      return;
    }
    onAdd({
      category,
      sv: normalizeSv(sv),
      dishName: name,
      meal,
      recipeUrl: normalizeRecipeUrl(recipeUrl),
      ingredients: ingredients.length ? ingredients : undefined,
    });
    setDishName('');
    setRecipeUrl('');
    setIngredients([]);
    // 食材パネルの保留入力（未「追加」の name/amount/unit）・開閉を次の料理へ持ち越さない。
    setAddSeq((s) => s + 1);
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      <label className="field">
        <span>区分</span>
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          <CategoryOptions />
        </select>
      </label>

      <label className="field field-sv">
        <span>SV（つ）</span>
        <input
          type="number"
          min={SV_STEP}
          max={SV_MAX}
          step={SV_STEP}
          value={sv}
          onChange={(e) => setSv(Number(e.target.value))}
        />
      </label>

      <label className="field field-dish">
        <span>料理名</span>
        <input
          type="text"
          ref={dishRef}
          list={listId}
          value={dishName}
          placeholder={suggestions[0] ?? '例: ごはん中盛り'}
          onChange={(e) => setDishName(e.target.value)}
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>

      <label className="field field-recipe">
        <span>レシピURL（任意）</span>
        <input
          type="text"
          inputMode="url"
          maxLength={RECIPE_URL_MAX_LENGTH}
          value={recipeUrl}
          placeholder="https://…"
          onChange={(e) => setRecipeUrl(e.target.value)}
        />
      </label>

      <IngredientListEditor
        key={addSeq}
        ingredients={ingredients}
        onAdd={(ing) => setIngredients((prev) => [...prev, ing])}
        onRemove={(index) => setIngredients((prev) => prev.filter((_, i) => i !== index))}
      />

      <button type="submit" className="btn-add">
        追加
      </button>
      {onCancel && (
        <button type="button" className="btn-quiet" onClick={onCancel}>
          閉じる
        </button>
      )}
    </form>
  );
}
