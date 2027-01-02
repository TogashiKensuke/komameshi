import {
  addDay,
  addEntry,
  addIngredient,
  archiveDay,
  copyDayEntries,
  createDay,
  createEntry,
  createIngredient,
  deleteArchivedDay,
  ensureAtLeastOneDay,
  importDays,
  normalizePlan,
  removeEntry,
  removeIngredient,
  restoreDay,
  restoreEntry,
  setDayDate,
  setTargetTier,
  updateEntry,
} from '../core';
import type { Category, Day, DaySource, Entry, EntryPatch, Ingredient, Meal, Plan, TargetTier } from '../core';

// plan 状態の React reducer。core/plan.ts の純粋関数へ委譲するだけの薄いアダプタ。
// id は副作用（採番）なので dispatch 側で作って action に載せる（reducer 自体は副作用なし）。
export type PlanAction =
  | { type: 'replacePlan'; plan: Plan }
  | { type: 'setTier'; tier: TargetTier }
  | { type: 'addDay'; id: string; label: string; date?: string }
  | { type: 'setDayDate'; dayId: string; date: string }
  // アーカイブ（#13）: アクティブな日は「アーカイブ」で退避し、完全削除はアーカイブ画面（deleteArchivedDay）から。
  // refillId/today: 最後の1日をアーカイブして空になったとき補充する日の id と「今日」
  //（採番も現在時刻も副作用なので dispatch 側で解決する）。既定日付は**退避後の plan**に対して
  // 決める必要があるので、日付そのものではなく today を渡す（いま退避した日と衝突させないため）。
  | { type: 'archiveDay'; dayId: string; refillId: string; today?: string }
  | { type: 'restoreDay'; dayId: string }
  | { type: 'deleteArchivedDay'; dayId: string }
  | {
      type: 'addEntry';
      dayId: string;
      id: string;
      category: Category;
      sv: number;
      dishName: string;
      meal?: Meal;
      recipeUrl?: string;
      ingredients?: Ingredient[];
    }
  // カレンダーの「この日をコピー」（#19）: 過去/他の日の献立を、既存の編集中の日へ丸ごと追記する。
  // ids は複製後の entry id（件数はコピー元の献立数と一致させる。採番は副作用なので dispatch 側で作る）。
  | { type: 'copyDayEntries'; from: { id: string; source: DaySource }; toDayId: string; ids: string[] }
  // 特売からの1週間献立（#41）: 編集中の日を入れ替える。記録済みの日はアーカイブへ移る。
  | { type: 'importDays'; days: Day[] }
  | { type: 'updateEntry'; dayId: string; entryId: string; patch: EntryPatch }
  | { type: 'removeEntry'; dayId: string; entryId: string }
  | { type: 'restoreEntry'; dayId: string; entry: Entry; mealIndex: number }
  | { type: 'addIngredient'; dayId: string; entryId: string; name: string; amount: number; unit: string }
  | { type: 'removeIngredient'; dayId: string; entryId: string; index: number };

export function planReducer(plan: Plan, action: PlanAction): Plan {
  switch (action.type) {
    case 'replacePlan':
      // 同期(#6)で取得した plan を採用する。mutation 入口を通らないので normalizePlan で
      // 日付順・日付と id の一意・不正 date 除去を通す（#9 の不変条件を保つ）。
      // アーカイブ(#13)は端末ローカル専用なので、取り込みでは**ローカルの archive を保持**する
      //（同期 plan は archive を持たない＝全置換で履歴が消えるのを防ぐ）。
      // 正規化より先に合わせるのは、取り込んだ日とアーカイブの id の重なりも直すため（#92）。
      return normalizePlan({ ...action.plan, archive: plan.archive });
    case 'setTier':
      return setTargetTier(plan, action.tier);
    case 'addDay':
      return addDay(plan, createDay(action.id, { label: action.label, date: action.date }));
    case 'setDayDate':
      return setDayDate(plan, action.dayId, action.date);
    case 'archiveDay': {
      const after = archiveDay(plan, action.dayId);
      // 退避が実際に起きて空になった時だけ補充（no-op/元から空には幻の日を足さない）。
      // ≥1日の担保と label 一意採番は core の ensureAtLeastOneDay に集約（起動時 resolveInitialPlan と同一）。
      return after === plan
        ? after
        : ensureAtLeastOneDay(after, { id: action.refillId, today: action.today });
    }
    case 'restoreDay':
      return restoreDay(plan, action.dayId);
    case 'deleteArchivedDay':
      return deleteArchivedDay(plan, action.dayId);
    case 'addEntry':
      return addEntry(
        plan,
        action.dayId,
        createEntry(action.id, {
          category: action.category,
          sv: action.sv,
          dishName: action.dishName,
          meal: action.meal,
          recipeUrl: action.recipeUrl,
          ingredients: action.ingredients,
        }),
      );
    case 'copyDayEntries':
      return copyDayEntries(plan, action.from, action.toDayId, action.ids);
    case 'importDays':
      return importDays(plan, action.days);
    case 'updateEntry':
      return updateEntry(plan, action.dayId, action.entryId, action.patch);
    case 'removeEntry':
      return removeEntry(plan, action.dayId, action.entryId);
    case 'restoreEntry':
      return restoreEntry(plan, action.dayId, action.entry, action.mealIndex);
    case 'addIngredient':
      return addIngredient(
        plan,
        action.dayId,
        action.entryId,
        createIngredient(action.name, action.amount, action.unit),
      );
    case 'removeIngredient':
      return removeIngredient(plan, action.dayId, action.entryId, action.index);
    default: {
      // 網羅チェック: PlanAction に case を足し忘れると型エラーになる。
      // 実行時に未知 action が来ても state を壊さず据え置く。
      const _exhaustive: never = action;
      void _exhaustive;
      return plan;
    }
  }
}
