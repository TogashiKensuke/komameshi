import type { CSSProperties } from 'react';
import { dayBalance } from '../core';
import type { Day, TargetTier } from '../core';
import { CATEGORY_LABELS, STATUS_LABELS } from '../lib/labels';

// トラックの目盛り上限に足す固定ヘッドルーム（つ）。目標上限の少し先まで見せて over を可視化する。
const HEADROOM = 2;

// その日の5区分の過不足ゲージ（独自UI・公式コマ不使用）。dayBalance を CATEGORIES 順で描く。
// 塗りは区分色（食材由来）でアイデンティティを、状態(不足/適量/過剰)は行全体の淡いティント＋状態バッジ＋
// 目標帯に対する塗り位置で示す（行ティントで不足・過剰が一目。色覚に依存せず数値・ラベルでも読める）。
export function BalanceBars({ day, tier }: { day: Day; tier: TargetTier }) {
  const balance = dayBalance(day, tier);
  return (
    <ul className="balance" aria-label="区分ごとの過不足">
      {balance.map((row) => {
        // スケールは total に依存させず「目標上限 + 固定ヘッドルーム」で固定する（同区分でティック位置が一定）。
        // over で total>scale のときは fill を 100% でキャップし、数値と状態チップで超過を伝える。
        const scale = row.range.max + HEADROOM;
        const pct = (value: number) => Math.min(100, (value / scale) * 100);
        // 目標帯（min〜max）。単一値区分（min===max、例 牛乳/果物=2）は幅ゼロの点になる。
        const bandLeft = pct(row.range.min);
        const bandRight = 100 - pct(row.range.max);
        return (
          <li key={row.category} className={`balance-row status-${row.status}`}>
            <span className="balance-label">
              <span
                className="cat-dot"
                style={{ '--chip-color': `var(--cat-${row.category})` } as CSSProperties}
              />
              {CATEGORY_LABELS[row.category]}
            </span>
            {/* トラックは role=img でこの行の状態を一文で読み上げる（区分名は直前の .balance-label が
                読むので aria からは省く）。可視の .balance-value は同じ数値の見た目表現なので
                aria-hidden にし、スクリーンリーダーでの二重読み上げを避ける。 */}
            <div
              className="balance-track"
              role="img"
              aria-label={`合計${row.total}つ、目標${row.range.min}〜${row.range.max}つ、${STATUS_LABELS[row.status]}`}
            >
              <span className="balance-target" style={{ left: `${bandLeft}%`, right: `${bandRight}%` }} />
              <span
                className="balance-fill"
                style={{ width: `${pct(row.total)}%`, background: `var(--cat-${row.category})` }}
              />
            </div>
            <span className="balance-value" aria-hidden="true">
              <span className="balance-now">{row.total}</span>
              <span className="balance-range">
                /{row.range.min}–{row.range.max}
              </span>
              <span className="balance-status">{STATUS_LABELS[row.status]}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
