import { addDaysIso, ISO_DATE_MIN, isValidIsoDate } from './date';
import { addDay, archiveDay, archivedDays, MAX_ARCHIVE, MAX_DAYS } from './plan';
import type { Day, Plan } from './types';

// 作った献立を、編集中の日とまとめて入れ替える（#41 特売からの1週間献立）。記録済みの日は消さずに退避する。

/** 取り込むとアーカイブへ移る日（編集中のうち、料理が入っている日）。 */
export function daysArchivedByImport(plan: Plan): Day[] {
  return plan.days.filter((day) => day.entries.length > 0);
}

/** 記録済みの日を全部退避しても、アーカイブの古い記録が押し出されないか。 */
export function hasArchiveRoomForImport(plan: Plan): boolean {
  return archivedDays(plan).length + daysArchivedByImport(plan).length <= MAX_ARCHIVE;
}

/**
 * 編集中の日を days に入れ替える。料理の入っている日はアーカイブへ移し、空の日は捨てる。
 * 記録が消える取り込みはしない。古いアーカイブが押し出されるとき（hasArchiveRoomForImport が false）と、
 * days をそのまま入れられないとき（空・上限超え・日付の不正や重複）は、plan を同一参照で返す。
 */
export function importDays(plan: Plan, days: Day[]): Plan {
  if (days.length === 0 || !hasArchiveRoomForImport(plan)) return plan;
  const archived = daysArchivedByImport(plan).reduce((p, day) => archiveDay(p, day.id), plan);
  const imported = days.reduce(addDay, { ...archived, days: [] });
  return imported.days.length === days.length ? imported : plan;
}

/**
 * 取り込みの開始日の既定値。today 以降で、続く MAX_DAYS 日が記録のある日と重ならない最初の日。
 * アーカイブとも重ねないのは、同じ日付の日が編集中にあると復元できなくなるため（nextFreeDate と同じ理由）。
 * 決められないとき（端末時計が範囲外など）は undefined。
 */
export function defaultImportStart(plan: Plan, today: string): string | undefined {
  if (!isValidIsoDate(today)) return undefined;
  const recorded = [...daysArchivedByImport(plan), ...archivedDays(plan)].flatMap((day) => day.date ?? []);
  let start = today;
  for (const date of recorded.sort()) {
    if (date >= start && date <= addDaysIso(start, MAX_DAYS - 1)) start = addDaysIso(date, 1);
  }
  return isImportStart(start) ? start : undefined;
}

/** その日から MAX_DAYS 日分の日付を、すべて保存できるか。 */
export function isImportStart(date: string): boolean {
  if (!isValidIsoDate(date) || date < ISO_DATE_MIN) return false;
  return isValidIsoDate(addDaysIso(date, MAX_DAYS - 1));
}
