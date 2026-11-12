import { dayBalance } from '../core';
import type { Day, TargetTier } from '../core';
import { gaugeGeometry } from '../lib/gauge';
import { STATUS_LABELS, formatSvRange } from '../lib/labels';
import { CategoryMark } from './CategoryMark';

// その日の5区分の過不足ゲージ（独自UI・公式コマ不使用）。dayBalance を CATEGORIES 順で描く。
// 塗りは区分色（食材由来）でアイデンティティを、状態(不足/適量/過剰)は行全体の淡いティント＋状態バッジ＋
// 目標帯に対する塗り位置で示す（行ティントで不足・過剰が一目。色覚に依存せず数値・ラベルでも読める）。
export function BalanceBars({ day, tier }: { day: Day; tier: TargetTier }) {
  const balance = dayBalance(day, tier);
  return (
    <ul className="balance" aria-label="区分ごとの過不足">
      {balance.map((row) => {
        // 目盛りの決め方（固定スケール・超過の頭打ち・単一値区分の目標帯）は lib/gauge が正本（共有画像と共用）。
        const gauge = gaugeGeometry(row);
        const bandLeft = gauge.bandStart * 100;
        const bandRight = 100 - gauge.bandEnd * 100;
        return (
          <li key={row.category} className={`balance-row status-${row.status}`}>
            <CategoryMark category={row.category} className="balance-label" />
            {/* トラックは role=img でこの行の状態を一文で読み上げる（区分名は直前の .balance-label が
                読むので aria からは省く）。可視の .balance-value は同じ数値の見た目表現なので
                aria-hidden にし、スクリーンリーダーでの二重読み上げを避ける。 */}
            <div
              className="balance-track"
              role="img"
              aria-label={`合計${row.total}つ、目標${formatSvRange(row.range)}つ、${STATUS_LABELS[row.status]}`}
            >
              <span className="balance-target" style={{ left: `${bandLeft}%`, right: `${bandRight}%` }} />
              <span
                className="balance-fill"
                style={{ width: `${gauge.fill * 100}%`, background: `var(--cat-${row.category})` }}
              />
            </div>
            <span className="balance-value" aria-hidden="true">
              <span className="balance-now">{row.total}</span>
              <span className="balance-range">/{formatSvRange(row.range, { separator: '–' })}</span>
              <span className="balance-status">{STATUS_LABELS[row.status]}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
