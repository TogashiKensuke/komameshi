import { useEffect, useRef, useState } from 'react';
import { isValidHttpUrl, MEALS, normalizeRecipeUrl, normalizeSv, RECIPE_URL_MAX_LENGTH, SV_MAX, SV_STEP } from '../core';
import type { Category, Entry, EntryPatch, Meal } from '../core';
import { CategoryMark } from './CategoryMark';
import { CategoryOptions } from './CategoryOptions';
import { IngredientEditor } from './IngredientEditor';
import { CATEGORY_LABELS, dishNameOrDefault, MEAL_LABELS, MEAL_UNSET_LABEL } from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';

// 1エントリの行。既定は折りたたみ（区分色チップ＋料理名＋SV のコンパクト表示）で、区分が一目で分かる。
// 行をクリックすると編集フォーム（区分/料理名/SV/レシピURL/食材）を開き、「閉じる」で畳む（殿 2026-07-02）。
// 削除は破壊操作なので折りたたみ行には出さず、編集を開いた中だけに置く（コンパクトな行での誤タップを避ける）。
// updateEntry は ingredients を保持するので「SV 修正で食材が全消し」にならない。SV は blur で 0.5 グリッドへ寄せる。
export function EntryRow({
  dayId,
  entry,
  dispatch,
  onBeforeRemove,
}: {
  dayId: string;
  entry: Entry;
  dispatch: (action: PlanAction) => void;
  /** 「削除」を押したとき、消える前に呼ぶ（元に戻す控えと、フォーカスの移し先を残してもらう）。 */
  onBeforeRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const summaryRef = useRef<HTMLButtonElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);
  const wasEditing = useRef(editing);

  // 開閉でフォーカスを移し、キーボード/AT 利用者が文脈を失わないようにする（マウント時は動かさない）。
  useEffect(() => {
    if (editing && !wasEditing.current) firstFieldRef.current?.focus();
    else if (!editing && wasEditing.current) summaryRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function applyPatch(patch: EntryPatch) {
    dispatch({ type: 'updateEntry', dayId, entryId: entry.id, patch });
  }

  // 折りたたみ表示: 区分色チップで区分を明示し、料理名（縮む唯一の列）と SV を1行で。
  if (!editing) {
    return (
      <li className="entry entry-collapsed">
        <button
          type="button"
          className="entry-summary"
          ref={summaryRef}
          onClick={() => setEditing(true)}
          aria-label={`${dishNameOrDefault(entry)}（${CATEGORY_LABELS[entry.category]}・${entry.sv}つ）を編集`}
        >
          <CategoryMark category={entry.category} className="cat-chip" />
          <span className="entry-summary-dish">{entry.dishName || '（名称未入力）'}</span>
          <span className="entry-summary-sv">{entry.sv}つ</span>
          <span className="entry-summary-chevron" aria-hidden="true">›</span>
        </button>
      </li>
    );
  }

  return (
    <li className="entry entry-editing">
      <div className="entry-main">
        <select
          className="entry-cat"
          aria-label="区分"
          ref={firstFieldRef}
          value={entry.category}
          onChange={(e) => applyPatch({ category: e.target.value as Category })}
        >
          <CategoryOptions />
        </select>
        {/* 食事の付け替え。「あと一品」の提案から足した料理は食事なし（その他）で入るので、後から朝・昼・夜へ移せるようにする。 */}
        <select
          className="entry-cat"
          aria-label="食事"
          value={entry.meal ?? ''}
          onChange={(e) => applyPatch({ meal: (e.target.value || undefined) as Meal | undefined })}
        >
          {MEALS.map((meal) => (
            <option key={meal} value={meal}>
              {MEAL_LABELS[meal]}
            </option>
          ))}
          <option value="">{MEAL_UNSET_LABEL}</option>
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
          aria-label={`${dishNameOrDefault(entry)} を削除`}
          onClick={() => {
            onBeforeRemove();
            dispatch({ type: 'removeEntry', dayId, entryId: entry.id });
          }}
        >
          削除
        </button>
      </div>

      <div className="entry-recipe">
        <input
          type="text"
          className="entry-recipe-input"
          inputMode="url"
          maxLength={RECIPE_URL_MAX_LENGTH}
          placeholder="レシピの参考URL（任意）"
          aria-label="レシピの参考URL"
          value={entry.recipeUrl ?? ''}
          // 未設定は undefined に統一（'' を保存に残さない）。表示側 isValidHttpUrl がリンク化の門番。
          onChange={(e) => applyPatch({ recipeUrl: normalizeRecipeUrl(e.target.value) })}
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

      <button type="button" className="btn-quiet entry-close" onClick={() => setEditing(false)}>
        閉じる
      </button>
    </li>
  );
}
