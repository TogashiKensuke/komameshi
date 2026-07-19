import { describe, expect, it } from 'vitest';
import { archivedDayLabel, daySummary, formatDayDate, formatSvRange } from './labels';
import { createEntry } from '../core';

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

describe('daySummary', () => {
  it('品数と区分内訳を「 / 」でつなぐ', () => {
    const entries = [
      createEntry('e1', { category: 'shushoku', sv: 2, dishName: 'ごはん' }),
      createEntry('e2', { category: 'fukusai', sv: 1, dishName: 'サラダ' }),
    ];
    expect(daySummary(entries)).toBe('2品 / 主食2、副菜1');
  });

  it('料理が無い日は品数だけ（区切り記号を残さない）', () => {
    expect(daySummary([])).toBe('0品');
  });

  it('区分名の中黒（牛乳・乳製品）と区切りが混ざらない', () => {
    const entries = [
      createEntry('e1', { category: 'shusai', sv: 2, dishName: '生姜焼き' }),
      createEntry('e2', { category: 'milk', sv: 1, dishName: 'ヨーグルト' }),
    ];
    // 「主菜2・牛乳・乳製品1」だと2区分か3区分か読めないので、区切りは「、」にしてある。
    expect(daySummary(entries)).toBe('2品 / 主菜2、牛乳・乳製品1');
  });
});

describe('formatSvRange', () => {
  it('既定は全角「〜」区切りで畳まない（単一値でも min〜max。BalanceBars の aria 用）', () => {
    expect(formatSvRange({ min: 5, max: 7 })).toBe('5〜7');
    expect(formatSvRange({ min: 2, max: 2 })).toBe('2〜2');
  });
  it('separator で区切りを差し替える（ツールの可視ゲージは半角「–」）', () => {
    expect(formatSvRange({ min: 5, max: 7 }, { separator: '–' })).toBe('5–7');
  });
  it('collapseSingle で min===max を1値に畳む（目標SV表用）。幅ありは畳まない', () => {
    expect(formatSvRange({ min: 2, max: 2 }, { collapseSingle: true })).toBe('2');
    expect(formatSvRange({ min: 5, max: 7 }, { collapseSingle: true })).toBe('5〜7');
  });
});

describe('archivedDayLabel', () => {
  it('日付があれば整形した日付を優先、無ければ label、label 空なら既定文言', () => {
    expect(archivedDayLabel({ label: '1日目', date: '2026-07-01' })).toBe(formatDayDate('2026-07-01'));
    expect(archivedDayLabel({ label: '買い出し日' })).toBe('買い出し日');
    expect(archivedDayLabel({ label: '' })).toBe('（無題の日）');
  });
});
