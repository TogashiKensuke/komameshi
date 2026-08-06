import { describe, expect, it } from 'vitest';
import { isConfigured, normalizePublicEnv } from './env';

// 第三者タグの出し分けはすべてここを通る（切り出した経緯は env.ts の冒頭）。

describe('normalizePublicEnv', () => {
  it('未設定（undefined）は空文字に畳む', () => {
    expect(normalizePublicEnv(undefined)).toBe('');
  });

  it('前後の空白を落とす（env の打ち込み揺れを吸収する）', () => {
    expect(normalizePublicEnv('  G-ABC  ')).toBe('G-ABC');
    expect(normalizePublicEnv('   ')).toBe('');
  });

  it('中身のある値はそのまま返す', () => {
    expect(normalizePublicEnv('1234567890')).toBe('1234567890');
  });
});

describe('isConfigured', () => {
  it('実値なら true', () => {
    expect(isConfigured('G-XXXXXXX')).toBe(true);
    expect(isConfigured('0')).toBe(true);
  });

  it('未設定・空白のみなら false（空白だけの env をセット済みとみなさない）', () => {
    expect(isConfigured(undefined)).toBe(false);
    expect(isConfigured('')).toBe(false);
    expect(isConfigured('   ')).toBe(false);
    expect(isConfigured('\t\n')).toBe(false);
  });
});
