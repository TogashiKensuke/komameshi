import { useState } from 'react';
import { createEntry, planHasAnyEntries, SAMPLE_DAY } from '../core';
import type { Day, DishSuggestion, Plan } from '../core';
import { BalanceBars } from './BalanceBars';
import { CategoryMark } from './CategoryMark';
import { DishSuggestions } from './DishSuggestions';
import { trackToolEvent } from '../lib/tool-events';

/** お試し表示の日。保存しないので id は表示用の固定値でよい。 */
function sampleDay(extra: DishSuggestion[]): Day {
  const entries = [...SAMPLE_DAY, ...extra].map((entry, i) => createEntry(`sample-${i}`, entry));
  return { id: 'sample', label: 'サンプル', entries };
}

// 初回の「サンプルの1日を見てみる」（#36）。初めて開いた人が入力せずに過不足ゲージと一品提案を体験できるようにする。
// **利用者の記録には書き込まない**（plan に dispatch しない）。お試しの日はこの画面の state だけに持ち、
// 閉じれば消える。保存・同期・カレンダー・ふり返りに混ざることは無い。
// 出すのは記録が1件も無いとき（アーカイブ含む）だけ。
export function SampleDayPrompt({ plan }: { plan: Plan }) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<DishSuggestion[]>([]);

  if (planHasAnyEntries(plan)) return null;

  if (!open) {
    return (
      <div className="sample-note">
        <span>まず雰囲気を見たいときは、サンプルの献立で試せます（記録には残りません）。</span>
        <button
          type="button"
          className="btn-add"
          onClick={() => {
            setOpen(true);
            trackToolEvent('sample_open');
          }}
        >
          サンプルの1日を見てみる
        </button>
      </div>
    );
  }

  const day = sampleDay(added);
  return (
    <section className="day sample-day" aria-label="サンプルの1日">
      <header className="day-header">
        <span className="day-heading-text">サンプル</span>
        <button
          type="button"
          className="btn-quiet"
          onClick={() => {
            setOpen(false);
            setAdded([]);
          }}
        >
          閉じて自分の記録をはじめる
        </button>
      </header>
      <p className="sample-lead">
        この献立は保存されません。ゲージで足りない区分を確かめ、提案の「＋」を押すと計算に加わります。
      </p>
      <BalanceBars day={day} tier={plan.targetTier} />
      <DishSuggestions day={day} tier={plan.targetTier} onAdd={(s) => setAdded((prev) => [...prev, s])} />
      <ul className="sample-entries">
        {day.entries.map((entry) => (
          <li key={entry.id}>
            <CategoryMark category={entry.category} className="cat-chip" /> {entry.dishName}（{entry.sv}つ）
          </li>
        ))}
      </ul>
    </section>
  );
}
