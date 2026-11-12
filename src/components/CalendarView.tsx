import { useEffect, useMemo, useState } from 'react';
import {
  clampMonth,
  countUndatedDays,
  dayOfMonth,
  groupEntriesByMeal,
  indexDaysByDate,
  isSameMonth,
  monthGrid,
  monthOf,
  shiftMonth,
} from '../core';
import type { Day, DayRecord, Plan, YearMonth } from '../core';
import {
  activeDayLabel,
  CATEGORY_LABELS,
  daySummary,
  dishCountLabel,
  formatDayDate,
  mealLabel,
  WEEKDAY_LABELS,
} from '../lib/labels';
import { todayIso } from '../lib/clock';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';
import { WeeklyReview } from './WeeklyReview';

// 「カレンダー」ビュー（#19）: 編集中の献立とアーカイブ（履歴）を日付で1つの月グリッドに並べ、
// 過去の日を見返して、その献立をアクティブな日へコピーする。
// 表示は読み取り専用（復元・完全削除はアーカイブタブが担当）で、唯一の書き込みが「コピー」。
// 月グリッドと日付索引の組み立ては core/calendar.ts の純粋関数に委ねる。
export function CalendarView({
  plan,
  dispatch,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  const [today, setToday] = useState(todayIso);
  const currentMonth = clampMonth(monthOf(today));
  const [month, setMonth] = useState<YearMonth>(currentMonth);
  const [selected, setSelected] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  // 描画のたびに現在時刻を読むと表示が揺れるので state に固定する。ただし PWA は
  // ホーム画面から起動したまま日付を跨ぐので、画面に戻ってきたタイミングで取り直す。
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setToday(todayIso());
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  // コピー結果の案内は「その日を見ている間」だけのもの。表示対象が動いたら必ず消す
  // （リセットを遷移ごとに書くと付け忘れるので、依存配列1箇所に集約する）。
  useEffect(() => setCopyNotice(null), [month, selected]);

  const byDate = useMemo(() => indexDaysByDate(plan), [plan]);
  const cells = useMemo(() => monthGrid(month).flat(), [month]);

  // 端（表示可能範囲の外）では shiftMonth が同じ月を返す。それを移動不可の判定に使う。
  const prevMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);

  function goToMonth(target: YearMonth) {
    setMonth(target);
    setSelected(null); // 表示中の月に無い日の詳細が残らないようにする
  }

  const selectedRecords = selected ? (byDate.get(selected) ?? []) : [];
  const monthHasRecord = cells.some((iso) => byDate.has(iso));
  // 記録のある最後の日付（Map のキーは追加順なので、月ジャンプ用に明示的に並べ替える）。
  const latestRecorded = [...byDate.keys()].sort().at(-1);
  const undated = countUndatedDays(plan);

  return (
    <section className="calendar">
      <WeeklyReview plan={plan} today={today} />

      <p className="app-note">
        日付を設定した献立と、アーカイブした記録を日付順に並べます。過去の日を選ぶと、その献立を今の日へコピーできます。
      </p>

      <div className="calendar-nav">
        <button
          type="button"
          className="btn-quiet"
          disabled={isSameMonth(prevMonth, month)}
          onClick={() => goToMonth(prevMonth)}
        >
          ← 前の月
        </button>
        <h3 className="calendar-title" aria-live="polite">
          {month.year}年{month.month}月
        </h3>
        <button
          type="button"
          className="btn-quiet"
          disabled={isSameMonth(nextMonth, month)}
          onClick={() => goToMonth(nextMonth)}
        >
          次の月 →
        </button>
        <button
          type="button"
          className="btn-quiet"
          disabled={isSameMonth(month, currentMonth)}
          onClick={() => goToMonth(currentMonth)}
        >
          今月
        </button>
      </div>

      <div className="calendar-grid">
        {WEEKDAY_LABELS.map((weekday) => (
          <div key={weekday} className="calendar-weekday" aria-hidden="true">
            {weekday}
          </div>
        ))}
        {cells.map((iso) => (
          <CalendarCell
            key={iso}
            iso={iso}
            records={byDate.get(iso) ?? []}
            month={month}
            isToday={iso === today}
            isSelected={iso === selected}
            onSelect={setSelected}
          />
        ))}
      </div>

      {byDate.size === 0 ? (
        // 新しい日には既定で日付が入るので、ここへ来るのは日付を外した日しか無い場合（と旧データ）。
        // 併せてアーカイブにも触れる: 日付があっても編集中は最大 MAX_DAYS 日で、
        // 過去を貯めるには退避が要る（片方だけ案内すると「言われたとおりにしたのに増えない」になる）。
        <p className="app-note">
          カレンダーに並ぶ日がまだありません。日付のない日は並べられないので、献立タブで日付を選んでください
          （新しく追加する日には自動で入ります）。過去を残すには、使い終わった日を献立タブで「アーカイブ」してください。
        </p>
      ) : (
        !monthHasRecord && (
          <p className="app-note">
            この月の記録はありません。
            {latestRecorded && (
              <button
                type="button"
                className="btn-quiet"
                onClick={() => goToMonth(monthOf(latestRecorded))}
              >
                記録のある直近の月へ
              </button>
            )}
          </p>
        )
      )}
      {byDate.size > 0 && undated.active + undated.archived > 0 && (
        // 0 件の側は書かない（「アーカイブ 0 件」はノイズなうえ、手当ての案内も要らない）。
        <p className="app-note">
          日付のない日はカレンダーに並べられません。
          {undated.active > 0 && `編集中が ${undated.active} 件（献立タブで日付を選べます）。`}
          {undated.archived > 0 &&
            `アーカイブが ${undated.archived} 件（一度「復元」してから日付を選んでください）。`}
        </p>
      )}

      {selected && (
        <div className="calendar-detail">
          <h3 className="calendar-detail-title">{formatDayDate(selected)}</h3>
          {/* このビュー唯一の書き込み（コピー）の結果は別タブにしか現れないので、読み上げにも乗せる。 */}
          {copyNotice && (
            <p className="calendar-copy-notice" role="status">
              {copyNotice}
            </p>
          )}
          {selectedRecords.length === 0 ? (
            <p className="app-note">この日の記録はありません。</p>
          ) : (
            selectedRecords.map((record) => (
              // 日の同一性は (source, id) の対（types.ts DaySource 参照）。
              <DayCard
                key={`${record.source}:${record.day.id}`}
                record={record}
                activeDays={plan.days}
                dispatch={dispatch}
                onCopied={setCopyNotice}
              />
            ))
          )}
        </div>
      )}
    </section>
  );
}

// 月グリッドの1セル。記録の有無を「地色＋品数」の2チャネルで示し、色だけに頼らない。
function CalendarCell({
  iso,
  records,
  month,
  isToday,
  isSelected,
  onSelect,
}: {
  iso: string;
  records: DayRecord[];
  month: YearMonth;
  isToday: boolean;
  isSelected: boolean;
  onSelect: (iso: string) => void;
}) {
  const dishes = records.reduce((total, record) => total + record.day.entries.length, 0);
  // 同じ日付に複数の記録（編集中＋退避済み等）があると品数が合算になる。そのままだと献立タブの
  // 表示と食い違って見えるので、件数を添えて「複数の記録の合計」であることを示す。
  const countLabel =
    records.length > 1 ? `${dishCountLabel(dishes)}（${records.length}件）` : dishCountLabel(dishes);

  const classes = ['calendar-cell'];
  if (!isSameMonth(monthOf(iso), month)) classes.push('is-outside');
  if (isToday) classes.push('is-today');
  if (isSelected) classes.push('is-selected');
  if (dishes > 0) classes.push('has-record');

  return (
    <button
      type="button"
      className={classes.join(' ')}
      // 色・位置だけに頼らず、読み上げでも日付と記録の有無が分かるようにする。
      aria-label={`${formatDayDate(iso)} ${dishes > 0 ? countLabel : '記録なし'}`}
      aria-pressed={isSelected}
      onClick={() => onSelect(iso)}
    >
      <span className="calendar-date">{dayOfMonth(iso)}</span>
      {dishes > 0 && <span className="calendar-count">{countLabel}</span>}
    </button>
  );
}

// 選んだ日付の記録1件（編集中 or 退避済み）。献立の内訳と「コピー先を選んでコピー」を持つ。
function DayCard({
  record,
  activeDays,
  dispatch,
  onCopied,
}: {
  record: DayRecord;
  activeDays: Day[];
  dispatch: (action: PlanAction) => void;
  onCopied: (notice: string) => void;
}) {
  const { day, source } = record;
  // コピー先はアクティブな日のみ（日を増やさないので MAX_DAYS・日付一意に触れない）。
  // 自分自身だけを除く。id が同じでも出どころが違えば別の日なので候補に残す（core の copyDayEntries と同じ判定）。
  const targets = activeDays
    .map((activeDay, index) => ({ id: activeDay.id, label: activeDayLabel(activeDay, index) }))
    .filter((target) => !(source === 'active' && target.id === day.id));
  const [toDayId, setToDayId] = useState('');
  // コピー済みの宛先。同じ宛先への二度押しで黙って2倍入るのを防ぐ（宛先を変えれば再び押せる）。
  const [copiedTo, setCopiedTo] = useState<string | null>(null);
  // 日の増減で選択が実在しなくなることがあるので、実在するものへ倒してから使う（controlled select の齟齬を防ぐ）。
  const selectedTarget = targets.find((target) => target.id === toDayId) ?? targets[0];
  const canCopy =
    day.entries.length > 0 && selectedTarget !== undefined && copiedTo !== selectedTarget.id;

  function copy() {
    if (!selectedTarget) return;
    dispatch({
      type: 'copyDayEntries',
      from: { id: day.id, source },
      toDayId: selectedTarget.id,
      ids: day.entries.map(() => newId()),
    });
    setCopiedTo(selectedTarget.id);
    onCopied(
      `${selectedTarget.label} に ${dishCountLabel(day.entries.length)} をコピーしました。過不足と買い物リストにも反映されます（献立タブでご確認ください）。`,
    );
  }

  return (
    <article className="calendar-day">
      <div className="calendar-day-head">
        <span className="calendar-day-source">{source === 'active' ? '編集中' : 'アーカイブ'}</span>
        <span className="calendar-day-summary">{daySummary(day.entries)}</span>
      </div>

      {day.entries.length === 0 ? (
        <p className="app-note">この日はまだ料理が入っていません。</p>
      ) : (
        <ul className="calendar-entries">
          {/* 並びは献立タブ・書き出しと同じ食事順（朝→昼→夜→その他）に揃える。 */}
          {groupEntriesByMeal(day.entries)
            .flatMap((group) => group.entries)
            .map((entry) => (
              <li key={entry.id} className="calendar-entry">
                <span className="calendar-entry-meal">{mealLabel(entry.meal)}</span>
                <span className="calendar-entry-dish">{entry.dishName}</span>
                <span className="calendar-entry-sv">
                  {CATEGORY_LABELS[entry.category]}
                  {entry.sv}つ
                </span>
              </li>
            ))}
        </ul>
      )}

      <div className="calendar-copy">
        {targets.length === 0 ? (
          <p className="app-note">コピー先になる日がありません（献立タブで日を追加してください）。</p>
        ) : (
          <>
            <label className="calendar-copy-target">
              <span>コピー先</span>
              <select value={selectedTarget?.id ?? ''} onChange={(e) => setToDayId(e.target.value)}>
                {targets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn-quiet" disabled={!canCopy} onClick={copy}>
              この日の献立をコピー
            </button>
          </>
        )}
        {/* タブ名（機構語）では役割差が伝わらないので、欠けている操作の在処を本文で示す。 */}
        {source === 'archive' && (
          <p className="app-note">この記録を献立へ戻す・完全に削除するには「アーカイブ」タブへ。</p>
        )}
      </div>
    </article>
  );
}
