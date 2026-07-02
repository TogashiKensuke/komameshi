import { describe, expect, it } from 'vitest';
import { isValidIsoDate } from '../core';
import { todayIso } from './clock';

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
