import { canAddDay, MAX_DAYS, nextDayLabelForPlan, toIcs } from '../core';
import type { Plan } from '../core';
import { DayEditor } from './DayEditor';
import { TargetTierSelector } from './TargetTierSelector';
import { ExamplesPanel } from './ExamplesPanel';
import { newId } from '../lib/id';
import { nowIcsStamp } from '../lib/clock';
import { planIcsEvents, planRows } from '../lib/exporters';
import { downloadCsv, downloadIcs } from '../lib/download';
import type { PlanAction } from '../lib/planReducer';

// 「献立」ビュー: 目標SV設定＋日ごとの入力・過不足ゲージ。PC は本体＋料理例サイドバーの2カラム、
// スマホは1カラム（料理例は下部に折りたたみ）。
export function PlanView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  return (
    <div className="plan-layout">
      <div className="plan-main">
        <TargetTierSelector
          tier={plan.targetTier}
          onChange={(tier) => dispatch({ type: 'setTier', tier })}
        />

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
            />
          ))}
        </div>

        <div className="add-day">
          <button
            type="button"
            className="btn-add-day"
            disabled={!canAddDay(plan)}
            // ベース＝日付なしの日を足す（既定ラベル "N日目"。アーカイブ横断で採番し衝突を防ぐ）。
            // 日付は各日の日付入力で後から選べる。
            onClick={() => dispatch({ type: 'addDay', id: newId(), label: nextDayLabelForPlan(plan) })}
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
  const hasEntries = plan.days.some((day) => day.entries.length > 0);
  // .ics は日付ありの日だけが対象。日付なしの日しか無いと空になるのでボタンを無効化する。
  const hasDatedEntries = plan.days.some((day) => day.date && day.entries.length > 0);
  return (
    <div className="exports">
      <div className="export-group">
        <h3 className="export-title">献立を書き出し</h3>
        <div className="export-actions">
          <button
            type="button"
            className="btn-quiet"
            disabled={!hasEntries}
            onClick={() => downloadCsv('komameshi-plan.csv', planRows(plan))}
          >
            CSV
          </button>
          <button
            type="button"
            className="btn-quiet"
            disabled={!hasDatedEntries}
            onClick={() => downloadIcs('komameshi-plan.ics', toIcs(planIcsEvents(plan), nowIcsStamp()))}
          >
            カレンダー（.ics）
          </button>
        </div>
        <p className="export-note">
          CSV は Excel・スプレッドシートで開けます（日付・数値は取り込み先で書式が変わる場合があります）。.ics は
          日付を選んだ日だけが対象で、Google カレンダー等に取り込めます（入れ直す時は重複を避けるため既存の予定を消してください）。
        </p>
      </div>
    </div>
  );
}
