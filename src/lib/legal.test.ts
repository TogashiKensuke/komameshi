import { describe, expect, it } from 'vitest';
import { DISCLAIMER_ITEMS, shouldShowNotice } from './legal';

describe('shouldShowNotice', () => {
  it('未 dismiss（null）なら出す', () => {
    expect(shouldShowNotice(null)).toBe(true);
  });
  it('dismiss 済み（"1"）なら出さない（再表示しない）', () => {
    expect(shouldShowNotice('1')).toBe(false);
  });
});

describe('DISCLAIMER_ITEMS', () => {
  it('spec §11 の必須4項目を持つ', () => {
    expect(DISCLAIMER_ITEMS).toHaveLength(4);
  });
});
