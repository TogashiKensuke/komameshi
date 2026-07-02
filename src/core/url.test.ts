import { describe, expect, it } from 'vitest';
import { isValidHttpUrl } from './url';

describe('isValidHttpUrl', () => {
  it('http/https の絶対URLを通す', () => {
    expect(isValidHttpUrl('https://cookpad.com/recipe/123')).toBe(true);
    expect(isValidHttpUrl('http://example.com')).toBe(true);
  });

  it('別スキーム・相対・パース不能は弾く（javascript: 等の危険なスキームを排除）', () => {
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('ftp://example.com')).toBe(false);
    expect(isValidHttpUrl('/recipe/123')).toBe(false); // 相対
    expect(isValidHttpUrl('example.com')).toBe(false); // スキームなし
    expect(isValidHttpUrl('')).toBe(false);
  });
});
