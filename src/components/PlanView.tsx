import {
  canAddDay,
  hasAnyEntries,
  MAX_DAYS,
  newDayDefaults,
  nextEvictedArchiveDay,
  toIcs,
} from '../core';
import type { Plan } from '../core';
import { archivedDayLabel } from '../lib/labels';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { ExamplesPanel } from './ExamplesPanel';
import { SampleDayPrompt } from './SampleDayPrompt';
import { ExportGroup } from './ExportGroup';
import { newId } from '../lib/id';
import { nowIcsStamp, todayIso } from '../lib/clock';
import { planIcsEvents, planRows } from '../lib/exporters';
import { downloadCsv, downloadIcs } from '../lib/download';
import type { PlanAction } from '../lib/planReducer';
import { trackToolEvent } from '../lib/tool-events';

// 「献立」ビュー: 目標SV設定＋日ごとの入力・過不足ゲージ。PC は本体＋料理例サイドバーの2カラム、
// スマホは1カラム（料理例は下部に折りたたみ）。
export function PlanView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  // 上限に達していると、次の退避で archive の先頭が押し出される。どの日が消えるかは全日で同じ。
  const evicted = nextEvictedArchiveDay(plan);

  // 日付と label の既定値は core が決める（newDayDefaults）。ここは副作用（id 採番・今日）だけ解決する。
  function addDayWithDefaults() {
    dispatch({ type: 'addDay', id: newId(), ...newDayDefaults(plan, todayIso()) });
  }

  return (
    <div className="plan-layout">
      <div className="plan-main">
        <TargetTierSelector
          tier={plan.targetTier}
          onChange={(tier) => dispatch({ type: 'setTier', tier })}
        />

        <SampleDayPrompt plan={plan} />

        <div className="days">
          {plan.days.map((day, index) => (
            <DayEditor
              key={day.id}
              day={day}
              index={index}
              tier={plan.targetTier}
              dispatch={dispatch}
              // 他の日が使っている日付（重複入力の即時フィードバック用）。
              takenDates={plan.days.filter((d) => d.id !== day.id && d.date).map((d) => d.date!)}
              // 「何件あるか」ではなく「押したら何が消えるか」を渡す（判定の出所は core）。
              evictedDayLabel={evicted ? archivedDayLabel(evicted) : null}
            />
          ))}
        </div>

        <div className="add-day">
          <button
            type="button"
            className="btn-add-day"
            disabled={!canAddDay(plan)}
            onClick={addDayWithDefaults}
          >
            ＋ 日を追加
          </button>
          <span className="add-day-count">
            {plan.days.length}/{MAX_DAYS}
          </span>
        </div>

        <PlanExport plan={plan} />
      </div>

      <aside className="plan-aside">
        <ExamplesPanel />
      </aside>
    </div>
  );
}

// 献立（全日）を CSV / カレンダー(.ics) で書き出す。買い物リストの日絞り込みとは独立に全日を対象にする。
function PlanExport({ plan }: { plan: Plan }) {
  const hasEntries = hasAnyEntries(plan.days);
  // .ics は日付ありの日だけが対象。日付なしの日しか無いと空になるのでボタンを無効化する。
  const hasDatedEntries = plan.days.some((day) => day.date && day.entries.length > 0);
  return (
    <ExportGroup
      title="献立を書き出し"
      note={
        'CSV は Excel・スプレッドシートで開けます（日付・数値は取り込み先で書式が変わる場合があります）。' +
        '.ics は日付を選んだ日だけが対象で、Google カレンダー等に取り込めます' +
        '（入れ直す時は重複を避けるため既存の予定を消してください）。'
      }
    >
      <button
        type="button"
        className="btn-quiet"
        disabled={!hasEntries}
        onClick={() => {
          downloadCsv('komameshi-plan.csv', planRows(plan));
          trackToolEvent('plan_export');
        }}
      >
        CSV
      </button>
      <button
        type="button"
        className="btn-quiet"
        disabled={!hasDatedEntries}
        onClick={() => {
          downloadIcs('komameshi-plan.ics', toIcs(planIcsEvents(plan), nowIcsStamp()));
          trackToolEvent('plan_export');
        }}
      >
        カレンダー（.ics）
      </button>
    </ExportGroup>
  );
}
