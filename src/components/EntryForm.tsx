import { useId, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { CATEGORIES, examplesFor, normalizeSv, SV_MAX, SV_STEP } from '../core';
import type { Category } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';

export interface EntryDraft {
  category: Category;
  sv: number;
  dishName: string;
}

// 1エントリ（区分・SV・料理名）の入力フォーム。料理名は category×sv の例（examplesFor）を
// datalist で補完する。SV はユーザーが直接入力する設計（栄養計算はしない）。
export function EntryForm({ onAdd }: { onAdd: (draft: EntryDraft) => void }) {
  const [category, setCategory] = useState<Category>('shushoku');
  const [sv, setSv] = useState(1);
  const [dishName, setDishName] = useState('');
  const listId = useId();

  const suggestions = examplesFor(category, sv);

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const name = dishName.trim();
    // 空の料理名と、数値化できない SV は弾く。SV は 0.5 刻み/上限へ正規化してから登録する
    // （number 入力の min/step/max は type 入力を強制しないため、送信時にドメイン側で正す）。
    if (name === '' || !Number.isFinite(sv)) return;
    onAdd({ category, sv: normalizeSv(sv), dishName: name });
    setDishName('');
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      <label className="field">
        <span>区分</span>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as Category)}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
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
    </form>
  );
}
