import { describe, it, expect } from 'vitest';
import { hasAdSlot } from './ads';

// 配信 on/off の唯一の判定。env の slot 値の揺れ（未設定・空白）を安全側に倒せるかを固定する（#17）。
describe('hasAdSlot', () => {
  it('実値の slot なら true（配信する）', () => {
    expect(hasAdSlot('1234567890')).toBe(true);
  });

  it('空文字なら false（env 未設定 → 出さない）', () => {
    expect(hasAdSlot('')).toBe(false);
  });

  it('空白のみなら false（env の空設定の揺れを吸収）', () => {
    expect(hasAdSlot('   ')).toBe(false);
    expect(hasAdSlot('\t\n')).toBe(false);
  });

  it('前後に空白があっても中身があれば true', () => {
    expect(hasAdSlot('  1234567890  ')).toBe(true);
  });
});
