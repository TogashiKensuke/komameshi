// ISO 日付（YYYY-MM-DD）の純粋ユーティリティ（#9 日付ベースの日管理・#11 カレンダー出力の土台）。
// フレームワーク非依存・副作用なし（「今日」など現在時刻に依存する処理は UI 層 src/lib/clock.ts が持つ）。
// タイムゾーンでの日ずれを避けるため、文字列を数値へ分解して UTC で計算する（ローカル TZ を混ぜない）。

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** <input type="date"> の許容範囲。isValidIsoDate が4桁年のみ許すのに合わせ、5桁年入力を UI でも防ぐ。 */
export const ISO_DATE_MIN = '2000-01-01';
export const ISO_DATE_MAX = '9999-12-31';

/** ISO 日付文字列を [年, 月, 日] の数値へ分解する（形式の妥当性は呼び出し側の isValidIsoDate 済み前提）。 */
export function parseIso(iso: string): [number, number, number] {
  const [y, mo, d] = iso.split('-').map(Number);
  return [y, mo, d];
}

/** 年月日から YYYY-MM-DD を組み立てる（ゼロ埋め）。addDaysIso と clock.todayIso で共用する。 */
export function formatIsoParts(y: number, mo: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * YYYY-MM-DD 形式（年はちょうど4桁）で、かつ実在する日付か（2026-02-30 のような桁は正しいが存在しない日を弾く）。
 * 年を4桁に固定するのは、&lt;input type="date"&gt; が返し得る5桁年（10000-01-01 等）を弾き、
 * 保存データに紛れ込むのを防ぐため（書き込み側 plan.ts の addDay/setDayDate でこのゲートを通す）。
 */
export function isValidIsoDate(value: string): boolean {
  const matched = ISO_DATE.exec(value);
  if (!matched) return false;
  const [, y, mo, d] = matched.map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  // Date は 2026-02-30 を 3/2 に繰り上げるので、分解値と一致するかで実在を判定する。
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** iso の n 日後（n が負なら前）を YYYY-MM-DD で返す。iso は妥当な ISO 日付である前提。 */
export function addDaysIso(iso: string, n: number): string {
  const [y, mo, d] = parseIso(iso);
  const dt = new Date(Date.UTC(y, mo - 1, d + n));
  return formatIsoParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** 曜日番号（0=日〜6=土）。表示の曜日ラベル（labels.ts formatDayDate）が使う。iso は妥当前提。 */
export function weekdayOf(iso: string): number {
  const [y, mo, d] = parseIso(iso);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}
