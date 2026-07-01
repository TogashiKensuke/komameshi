import { dayBalance } from '../core';
import type { Day, TargetTier } from '../core';
import { CATEGORY_LABELS, STATUS_LABELS } from '../lib/labels';

// トラックの目盛り上限に足す固定ヘッドルーム（つ）。目標上限の少し先まで見せて over を可視化する。
const HEADROOM = 2;

// その日の5区分の過不足バー（独自UI・公式コマ不使用）。dayBalance を CATEGORIES 順で描く。
// 色（under/ok/over）に加えて数値と状態ラベルを併記し、色覚に依存せず読めるようにする。
export function BalanceBars({ day, tier }: { day: Day; tier: TargetTier }) {
  const balance = dayBalance(day, tier);
  return (
    <ul className="balance" aria-label="区分ごとの過不足">
      {balance.map((row) => {
        // スケールは total に依存させず「目標上限 + 固定ヘッドルーム」で固定する。
        // こうすると同じ区分では目標ティックの画面位置が入力値によらず一定になる
        //（scale は区分ごとに違うので、位置が揃うのは区分内。ok 帯自体はバンド描画せず色で示す）。
        // over で total>scale のときは fill を 100% でキャップし、数値と色（琥珀）で超過を伝える。
        const scale = row.range.max + HEADROOM;
        const pct = (value: number) => `${Math.min(100, (value / scale) * 100)}%`;
        // 単一値区分（min===max、例 牛乳/果物=2）は目標が「点」。min と max のティックが重なるので
        // max だけを目標ティックとして描く（点の右が over ゾーン）。
        const showMinTick = row.range.min < row.range.max;
        return (
          <li key={row.category} className={`balance-row status-${row.status}`}>
            <span className="balance-label">{CATEGORY_LABELS[row.category]}</span>
            <div
              className="balance-track"
              role="img"
              aria-label={`${CATEGORY_LABELS[row.category]} 合計${row.total}つ、目標${row.range.min}〜${row.range.max}つ、${STATUS_LABELS[row.status]}`}
            >
              <span className="balance-fill" style={{ width: pct(row.total) }} />
              {showMinTick && <span className="balance-tick" style={{ left: pct(row.range.min) }} />}
              <span className="balance-tick balance-tick-goal" style={{ left: pct(row.range.max) }} />
            </div>
            <span className="balance-value">
              {row.total} <span className="balance-range">/ {row.range.min}–{row.range.max}</span>
            </span>
            <span className="balance-status">{STATUS_LABELS[row.status]}</span>
          </li>
        );
      })}
    </ul>
  );
}
