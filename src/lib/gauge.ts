import type { CategoryBalance } from '../core';

// 過不足ゲージの目盛り（画面の BalanceBars と共有画像 #37 が共有する）。同じ日の同じ区分なら、
// 画面と画像でバーの長さ・目標帯の位置が一致するよう、比率の計算をここ1箇所に置く。

/** トラックの目盛り上限に足す固定ヘッドルーム（つ）。目標上限の少し先まで見せて over を可視化する。 */
const HEADROOM = 2;

export interface GaugeGeometry {
  /** 塗りの長さ（トラック幅に対する 0〜1）。目盛り上限を超えた分は 1 で頭打ち（超過は数値と状態で伝える）。 */
  fill: number;
  /** 目標帯の始点・終点（0〜1）。単一値区分（min===max）は幅ゼロの点になる。 */
  bandStart: number;
  bandEnd: number;
}

/**
 * スケールは total に依存させず「目標上限 + 固定ヘッドルーム」で固定する（同区分でティック位置が一定）。
 */
export function gaugeGeometry(row: Pick<CategoryBalance, 'total' | 'range'>): GaugeGeometry {
  const scale = row.range.max + HEADROOM;
  const ratio = (value: number) => Math.min(1, value / scale);
  return { fill: ratio(row.total), bandStart: ratio(row.range.min), bandEnd: ratio(row.range.max) };
}
