import { describe, expect, it } from 'vitest';
import { addDaysIso, isValidIsoDate, weekdayOf } from './date';

describe('isValidIsoDate', () => {
  it('妥当な YYYY-MM-DD を通す', () => {
    expect(isValidIsoDate('2026-07-01')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true); // 閏年
  });

  it('形式違い・実在しない日は弾く', () => {
    expect(isValidIsoDate('2026-7-1')).toBe(false); // ゼロ埋めなし
    expect(isValidIsoDate('2026/07/01')).toBe(false); // 区切り違い
    expect(isValidIsoDate('2026-02-30')).toBe(false); // 実在しない日
    expect(isValidIsoDate('2026-13-01')).toBe(false); // 月が範囲外
    expect(isValidIsoDate('2025-02-29')).toBe(false); // 平年の 2/29
    expect(isValidIsoDate('10000-01-01')).toBe(false); // 5桁年（<input type=date> が返し得る）は弾く
    expect(isValidIsoDate('')).toBe(false);
  });
});

describe('addDaysIso', () => {
  it('月・年をまたいで加算する', () => {
    expect(addDaysIso('2026-07-01', 1)).toBe('2026-07-02');
    expect(addDaysIso('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('負の日数で遡る', () => {
    expect(addDaysIso('2026-08-01', -1)).toBe('2026-07-31');
    expect(addDaysIso('2027-01-01', -1)).toBe('2026-12-31');
  });
});

describe('weekdayOf', () => {
  // ネイティブ Date（UTC）と同じ基準で曜日が出ることを確認する（0=日〜6=土）。
  it('曜日番号を返す', () => {
    for (const iso of ['2026-07-01', '2026-07-05', '2024-02-29']) {
      expect(weekdayOf(iso)).toBe(new Date(`${iso}T00:00:00Z`).getUTCDay());
    }
  });
});
