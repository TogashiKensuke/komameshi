import { describe, expect, it } from 'vitest';
import { dayDisplayLabel, formatDayDate } from './labels';

// 曜日はネイティブ Date（UTC）と同じ基準で出す（date.ts weekdayOf と一致）。
function expectedWeekday(iso: string): string {
  return ['日', '月', '火', '水', '木', '金', '土'][new Date(`${iso}T00:00:00Z`).getUTCDay()];
}

describe('formatDayDate', () => {
  it('「M/D（曜）」形式にする（ゼロ埋めしない）', () => {
    expect(formatDayDate('2026-07-01')).toBe(`7/1（${expectedWeekday('2026-07-01')}）`);
    expect(formatDayDate('2026-12-25')).toBe(`12/25（${expectedWeekday('2026-12-25')}）`);
  });
});

describe('dayDisplayLabel', () => {
  it('日付があれば整形した日付を優先、無ければ label、label 空なら既定文言', () => {
    expect(dayDisplayLabel({ label: '1日目', date: '2026-07-01' })).toBe(formatDayDate('2026-07-01'));
    expect(dayDisplayLabel({ label: '買い出し日' })).toBe('買い出し日');
    expect(dayDisplayLabel({ label: '' })).toBe('（無題の日）');
  });
});
