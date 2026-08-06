import { describe, expect, it } from 'vitest';
import { ADSENSE_CLIENT, ADSENSE_LOADER_SRC, AD_LABEL, hasAdSlot } from './ads';

// 「slot が設定済みか」という判定そのものの性質は lib/env の isConfigured 側（env.test.ts）で固定する。
// ここは ads.ts 固有のこと——loader URL の組み立てと、呼び出し側から見た hasAdSlot の名前——を見る。

describe('ADSENSE_LOADER_SRC', () => {
  it('パブリッシャー ID を定数から組み立てる（loader と ins で pub がずれない）', () => {
    expect(ADSENSE_LOADER_SRC).toContain(ADSENSE_CLIENT);
    expect(ADSENSE_LOADER_SRC).toBe(
      `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`,
    );
  });

  it('パブリッシャー ID は ca-pub- 形式（親ドメイン共通の固定値）', () => {
    expect(ADSENSE_CLIENT).toMatch(/^ca-pub-\d+$/);
  });
});

describe('AD_LABEL', () => {
  it('広告と分かる文言（誤クリック防止・規約対応。ADR-0003）', () => {
    expect(AD_LABEL).toContain('広告');
  });
});

describe('hasAdSlot', () => {
  // AdSlot.astro が hasAdSlot(unitId) の形で呼ぶので、名前ごと生きていることだけ確かめる。
  it('slot の有無で配信可否を返す', () => {
    expect(hasAdSlot('1234567890')).toBe(true);
    expect(hasAdSlot('')).toBe(false);
  });
});
