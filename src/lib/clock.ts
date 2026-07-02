// 現在時刻に依存する日付ヘルパー（副作用あり＝「時計」）。純粋な ISO 日付計算は core/date.ts が持つ。
// core を純粋（テスト可能・決定的）に保つため、「今日」だけをこの UI 層に切り出す。
import { formatIsoParts } from '../core';

/** 今日（ローカルのカレンダー日）を YYYY-MM-DD で返す。UTC ではなくユーザーの見る日付に合わせる。 */
export function todayIso(): string {
  const now = new Date();
  return formatIsoParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** .ics の DTSTAMP 用に現在時刻を UTC の YYYYMMDDTHHMMSSZ で返す（toIcs へ注入する生成時刻）。 */
export function nowIcsStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
