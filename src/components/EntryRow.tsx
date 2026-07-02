import { isValidHttpUrl, normalizeSv, SV_MAX, SV_STEP } from '../core';
import type { Category, Entry, EntryPatch } from '../core';
import { CategoryOptions } from './CategoryOptions';
import { IngredientEditor } from './IngredientEditor';
import type { PlanAction } from '../lib/planReducer';

// 1エントリの行。区分/料理名/SV/レシピURL をインライン編集できる（updateEntry は ingredients を保持するので
// 「SV 修正で食材が全消し」の破壊操作にならない）。SV は離れたとき（blur）に 0.5 グリッドへ寄せる。
// 食事はこの行が属するセクション見出しで示すので、行内には持たない。
// レシピURL・食材は「入力時点では不要な後付け情報」なので、クイック追加(EntryForm)ではなく行が確定してから
// 行内で足す（EntryForm を最小に保つ方針。#14）。表示リンク化は isValidHttpUrl が唯一の門番。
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
          <CategoryOptions />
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

      <div className="entry-recipe">
        <input
          type="url"
          className="entry-recipe-input"
          inputMode="url"
          maxLength={2000}
          placeholder="レシピの参考URL（任意）"
          aria-label="レシピの参考URL"
          value={entry.recipeUrl ?? ''}
          // trim して空なら undefined（「未設定」を undefined に統一。'' を保存に残さない）。
          onChange={(e) => applyPatch({ recipeUrl: e.target.value.trim() || undefined })}
        />
        {entry.recipeUrl && isValidHttpUrl(entry.recipeUrl) && (
          <a
            className="entry-recipe-link"
            href={entry.recipeUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            レシピを開く ↗
          </a>
        )}
      </div>

      <IngredientEditor dayId={dayId} entry={entry} dispatch={dispatch} />
    </li>
  );
}
