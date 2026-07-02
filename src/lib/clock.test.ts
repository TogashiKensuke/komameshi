import { afterEach, describe, expect, it, vi } from 'vitest';
import { isValidIsoDate } from '../core';
import { nowIcsStamp, todayIso } from './clock';

describe('todayIso', () => {
  it('妥当な YYYY-MM-DD を返す', () => {
    expect(isValidIsoDate(todayIso())).toBe(true);
  });

  it('UTC ではなくローカル暦日を返す（ユーザーの見る「今日」に一致）', () => {
    const now = new Date();
    const expected = `${String(now.getFullYear()).padStart(4, '0')}-${String(
      now.getMonth() + 1,
    ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(todayIso()).toBe(expected);
  });
});

describe('nowIcsStamp', () => {
  afterEach(() => vi.useRealTimers());

  it('UTC の YYYYMMDDTHHMMSSZ を返す（ミリ秒除去・Z 保持）', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-01T12:34:56.789Z'));
    expect(nowIcsStamp()).toBe('20260701T123456Z');
  });
});
