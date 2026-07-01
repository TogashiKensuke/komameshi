import { useId, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { examplesFor, normalizeSv, SV_MAX, SV_STEP } from '../core';
import type { Category, Meal } from '../core';
import { CategoryOptions } from './CategoryOptions';

export interface EntryDraft {
  category: Category;
  sv: number;
  dishName: string;
  meal?: Meal;
}

// 1エントリ（区分・SV・料理名）の入力フォーム。食事は所属セクションで確定するのでフォームには持たない
// （meal は prop で受け、そのまま登録する）。料理名は category×sv の例（examplesFor）を datalist で補完。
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
  const listId = useId();

  const suggestions = examplesFor(category, sv);

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const name = dishName.trim();
    // 空の料理名と、数値化できない SV は弾く。SV は 0.5 刻み/上限へ正規化してから登録する。
    if (name === '' || !Number.isFinite(sv)) return;
    onAdd({ category, sv: normalizeSv(sv), dishName: name, meal });
    setDishName('');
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
