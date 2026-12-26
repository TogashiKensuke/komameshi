import { useEffect, useMemo, useState } from 'react';
import {
  addDaysIso,
  aggregateShoppingList,
  buildWeeklyMenu,
  calculatorDay,
  daysArchivedByImport,
  defaultImportStart,
  hasArchiveRoomForImport,
  importDays,
  isArchiveFull,
  ISO_DATE_MAX,
  ISO_DATE_MIN,
  isImportStart,
  MAX_DAYS,
  MEALS,
  SALE_INGREDIENT_GROUPS,
  SALE_INGREDIENTS,
  unusedSaleIngredients,
  weeklyMenuDays,
} from '../core';
import type { MenuDish, Plan } from '../core';
import { newId } from '../lib/id';
import {
  activeDayLabel,
  categorySummary,
  importConfirm,
  IMPORT_ARCHIVE_FULL_NOTICE,
  INGREDIENT_AMOUNT_SCOPE,
  MEAL_LABELS,
  SALE_INGREDIENT_GROUP_LABELS,
} from '../lib/labels';
import type { PlanAction } from '../lib/planReducer';
import { trackToolEvent } from '../lib/tool-events';
import { TargetTierSelector } from './TargetTierSelector';
import { useToday } from './useToday';

// 「特売から献立」ビュー（#41）: 特売の食材を選ぶ → 1週間の献立を見る → 編集中の献立へ取り込む。
// 献立の組み方は core/weekly-menu.ts、記録を消さない取り込みは core/import-days.ts が持つ。
// 選択は App が持つ（取り込んだ結果をほかのタブで見て戻っても消えないように）。取り込むまで記録には書き込まない。

/** この画面の下書き。App が持ち、保存はしない。 */
export interface SaleMenuDraft {
  selected: string[];
  /** 利用者が選んだはじめる日。null は未指定で、自動で決める。 */
  startDate: string | null;
  imported: ImportedMenu | null;
}

/** 最後に取り込んだ献立。condition は取り込んだときの条件、dayId は最初の日の id。 */
interface ImportedMenu {
  condition: string;
  dayId: string;
  startDate: string;
  importedOn: string;
  hasArchived: boolean;
}

export const EMPTY_SALE_DRAFT: SaleMenuDraft = { selected: [], startDate: null, imported: null };

interface SaleMenuViewProps {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
  draft: SaleMenuDraft;
  onDraftChange: (draft: SaleMenuDraft) => void;
}

export function SaleMenuView({ plan, dispatch, draft, onDraftChange }: SaleMenuViewProps) {
  const { selected } = draft;
  const today = useToday();
  const startDate = resolveStartDate(plan, draft, today);
  const week = useMemo(() => buildWeeklyMenu(selected, plan.targetTier), [selected, plan.targetTier]);
  const unused = unusedSaleIngredients(week, selected);

  function toggle(name: string) {
    onDraftChange({
      ...draft,
      selected: selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name],
    });
  }

  return (
    <section className="sale-menu">
      <p className="sale-lead">
        特売の食材を選ぶと、それを使った朝・昼・夕の{MAX_DAYS}日分の献立ができます。
        取り込むまで、記録した献立は変わりません（目標SVの変更は、記録済みの日の過不足にも反映されます）。
      </p>

      <TargetTierSelector
        tier={plan.targetTier}
        onChange={(tier) => dispatch({ type: 'setTier', tier })}
      />

      {SALE_INGREDIENT_GROUPS.map((group) => (
        <fieldset key={group} className="day-picker">
          <legend>{SALE_INGREDIENT_GROUP_LABELS[group]}</legend>
          <div className="day-picker-options">
            {SALE_INGREDIENTS[group].map((name) => (
              <label key={name} className="day-pick">
                <input type="checkbox" checked={selected.includes(name)} onChange={() => toggle(name)} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {week.length === 0 ? (
        <p className="app-note">食材を1つ以上選ぶと、ここに献立が出ます。</p>
      ) : (
        <>
          {unused.length > 0 && (
            <p className="sale-warn">今回の献立に入らなかった食材: {unused.join('、')}</p>
          )}
          <div className="sale-week">
            {week.map((dishes, index) => (
              <MenuDayCard
                key={index}
                heading={activeDayLabel(
                  { date: isImportStart(startDate) ? addDaysIso(startDate, index) : undefined },
                  index,
                )}
                dishes={dishes}
                selected={selected}
              />
            ))}
          </div>
          <ImportPanel
            plan={plan}
            dispatch={dispatch}
            draft={draft}
            onDraftChange={onDraftChange}
            week={week}
            startDate={startDate}
            today={today}
          />
        </>
      )}
    </section>
  );
}

/**
 * はじめる日。取り込んだ直後は自動の値が次の空きへ動くので、取り込んだ日付のまま保つ。
 * 保つのは取り込んだ当日か、はじめる日を過ぎるまで。その後は自動に戻す
 * （アプリを開いたままの翌週に、先週の日付へ入れないため）。
 */
function resolveStartDate(plan: Plan, { startDate, imported }: SaleMenuDraft, today: string): string {
  if (startDate !== null) return startDate;
  if (
    imported &&
    (imported.importedOn === today || imported.startDate >= today) &&
    hasImportedDay(plan, imported)
  ) {
    return imported.startDate;
  }
  return defaultImportStart(plan, today) ?? '';
}

function hasImportedDay(plan: Plan, imported: ImportedMenu): boolean {
  return plan.days.some((day) => day.id === imported.dayId);
}

// 献立の食材一覧と取り込み。食材を先に見せるのは、一覧を見るためだけに取り込まなくて済むように。
function ImportPanel({
  plan,
  dispatch,
  draft,
  onDraftChange,
  week,
  startDate,
  today,
}: SaleMenuViewProps & { week: MenuDish[][]; startDate: string; today: string }) {
  const hasStart = isImportStart(startDate);
  const hasRoom = hasArchiveRoomForImport(plan);
  const days = useMemo(
    () => (hasStart ? weeklyMenuDays(week, { plan, startDate, newId }) : []),
    [week, plan, startDate, hasStart],
  );
  const items = aggregateShoppingList({ ...plan, days });

  // 結果の案内と二度押し防止は、取り込んだときと条件が同じで、取り込んだ日が編集中に残っている間だけ効かせる。
  // 献立や取り込み結果を左右する入力を増やしたら、ここにも足す。
  const condition = JSON.stringify([draft.selected, plan.targetTier, startDate]);
  const imported =
    draft.imported?.condition === condition && hasImportedDay(plan, draft.imported) ? draft.imported : null;
  const [isCanceled, setIsCanceled] = useState(false);
  useEffect(() => setIsCanceled(false), [condition]);

  function importMenu() {
    const archived = daysArchivedByImport(plan);
    if (archived.length > 0) {
      const message = importConfirm({
        archivedLabels: plan.days.flatMap((day, index) =>
          archived.includes(day) ? [activeDayLabel(day, index)] : [],
        ),
        startDate,
        fillsArchive: isArchiveFull(importDays(plan, days)),
      });
      if (!window.confirm(message)) {
        setIsCanceled(true);
        return;
      }
    }
    setIsCanceled(false);
    dispatch({ type: 'importDays', days });
    trackToolEvent('sale_import');
    onDraftChange({
      ...draft,
      startDate: null,
      imported: { condition, dayId: days[0].id, startDate, importedOn: today, hasArchived: archived.length > 0 },
    });
  }

  return (
    <>
      {items.length > 0 && (
        <details className="sale-items">
          <summary>この献立の食材を見る（{items.length}種類）</summary>
          <p>{items.map((item) => `${item.name} ${item.amount}${item.unit}`).join('、')}</p>
        </details>
      )}
      <p className="app-note">
        太字は選んだ特売の食材を使う料理です。量は目安です（当サイト独自の1人分の見積もりで、公式の値ではありません）。
        {INGREDIENT_AMOUNT_SCOPE}人数分は「買い物リスト」の倍率で増やせます。
      </p>

      <div className="sale-import">
        <label className="field">
          <span>はじめる日</span>
          <input
            type="date"
            className="day-date-input"
            value={startDate}
            min={ISO_DATE_MIN}
            max={ISO_DATE_MAX}
            onChange={(e) => onDraftChange({ ...draft, startDate: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="btn-add"
          disabled={!hasRoom || !hasStart || imported !== null}
          onClick={importMenu}
        >
          この献立を取り込む
        </button>
      </div>
      {!hasStart && <p className="app-note">はじめる日を選ぶと取り込めます。</p>}
      {!hasRoom && !imported && <p className="sale-warn">{IMPORT_ARCHIVE_FULL_NOTICE}</p>}
      {imported && (
        <p className="action-notice" role="status">
          {MAX_DAYS}日分を取り込みました。「献立」「カレンダー」で確認でき、食材は「買い物リスト」にまとまっています。
          食べたものが違う日は、次の献立を取り込む前に「献立」で直してください。
          {imported.hasArchived && 'これまでの記録は「アーカイブ」にあります。'}
        </p>
      )}
      {isCanceled && (
        <p className="action-notice" role="status">
          取り込みを取りやめました。記録は変わっていません。
        </p>
      )}
    </>
  );
}

// 1日分の献立（取り込む前の下書き）。複数の区分を持つ料理も1行で見せる。
function MenuDayCard({
  heading,
  dishes,
  selected,
}: {
  heading: string;
  dishes: MenuDish[];
  selected: string[];
}) {
  return (
    <article className="day">
      <h3 className="sale-day-heading">{heading}</h3>
      {MEALS.map((meal) => (
        <div key={meal} className="meal-section">
          <h4 className="meal-heading subheading">{MEAL_LABELS[meal]}</h4>
          <ul className="sale-dishes">
            {dishes
              .filter((dish) => dish.meal === meal)
              .map((dish) => (
                <li key={dish.name}>
                  {dish.ingredients.some((i) => selected.includes(i.name)) ? (
                    <strong>{dish.name}</strong>
                  ) : (
                    dish.name
                  )}
                </li>
              ))}
          </ul>
        </div>
      ))}
      <p className="meal-subtotal">{categorySummary(calculatorDay(dishes).entries)}</p>
    </article>
  );
}
