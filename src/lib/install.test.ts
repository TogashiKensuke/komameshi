import { describe, expect, it } from 'vitest';
import { decideInstallHint } from './install';
import type { InstallEnv } from './install';

const base: InstallEnv = {
  isStandalone: false,
  isIos: false,
  hasDeferredPrompt: false,
  dismissed: false,
};

describe('decideInstallHint', () => {
  it('Android の beforeinstallprompt があれば android', () => {
    expect(decideInstallHint({ ...base, hasDeferredPrompt: true })).toBe('android');
  });

  it('iOS かつ prompt 無しなら ios', () => {
    expect(decideInstallHint({ ...base, isIos: true })).toBe('ios');
  });

  it('インストール済み(standalone)なら none', () => {
    expect(decideInstallHint({ ...base, isIos: true, isStandalone: true })).toBe('none');
    expect(decideInstallHint({ ...base, hasDeferredPrompt: true, isStandalone: true })).toBe('none');
  });

  it('誘導を消していたら none', () => {
    expect(decideInstallHint({ ...base, hasDeferredPrompt: true, dismissed: true })).toBe('none');
    expect(decideInstallHint({ ...base, isIos: true, dismissed: true })).toBe('none');
  });

  it('該当しない環境（デスクトップ等）は none', () => {
    expect(decideInstallHint(base)).toBe('none');
  });

  it('android は ios より優先（beforeinstallprompt がある iOS 風偽装でも android）', () => {
    expect(decideInstallHint({ ...base, isIos: true, hasDeferredPrompt: true })).toBe('android');
  });
});
