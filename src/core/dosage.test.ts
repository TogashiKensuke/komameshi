import { describe, expect, it } from 'vitest';
import { ACTIVITIES, DOSAGE_SOURCE, SEXES, TARGETS, dosageTargets, dosageTier } from './index';
import type { Activity, Sex, TargetTier } from './index';

// 公式チャート（チェックブック）の値を直書きで固定する。targets.json が食い違えばここで落ちる。
const OFFICIAL = {
  low: { shushoku: [4, 5], fukusai: [5, 6], shusai: [3, 4], milk: [2, 2], fruit: [2, 2] },
  basic: { shushoku: [5, 7], fukusai: [5, 6], shusai: [3, 5], milk: [2, 2], fruit: [2, 2] },
  high: { shushoku: [6, 8], fukusai: [6, 7], shusai: [4, 6], milk: [2, 3], fruit: [2, 3] },
} as const;

describe('適量の表（公式チャートと一致）', () => {
  for (const tier of ['low', 'basic', 'high'] as TargetTier[]) {
    it(`${tier} の数値が公式と一致する`, () => {
      for (const [category, [min, max]] of Object.entries(OFFICIAL[tier])) {
        expect(TARGETS[tier][category as keyof (typeof TARGETS)[typeof tier]], category).toEqual({ min, max });
      }
    });
  }

  // pages/examples.astro で、副菜を主食と並んで多く必要と書いている根拠（#79）。
  it('どの目安でも、主食と副菜は残りの3区分より多い', () => {
    for (const [tier, target] of Object.entries(TARGETS)) {
      for (const major of ['shushoku', 'fukusai'] as const) {
        for (const minor of ['shusai', 'milk', 'fruit'] as const) {
          expect(target[major].min, `${tier} ${major} > ${minor}`).toBeGreaterThan(target[minor].min);
          expect(target[major].max, `${tier} ${major} > ${minor}`).toBeGreaterThan(target[minor].max);
        }
      }
    }
  });

  it('出典URLと確認日を持つ', () => {
    expect(DOSAGE_SOURCE.url).toBe('https://www.maff.go.jp/j/syokuiku/pdf/check_book.pdf');
    expect(DOSAGE_SOURCE.checkedAt).toBe('2026-12-22');
  });
});

describe('dosageTier（性別×年齢×活動量）', () => {
  const cases: [Sex, number, Activity, TargetTier][] = [
    ['female', 18, 'low', 'low'],
    ['female', 69, 'low', 'low'],
    ['female', 18, 'normal', 'basic'],
    ['female', 69, 'normal', 'basic'],
    ['female', 70, 'low', 'low'],
    ['female', 70, 'normal', 'low'],
    ['female', 90, 'normal', 'low'],
    ['male', 18, 'low', 'basic'],
    ['male', 69, 'low', 'basic'],
    ['male', 18, 'normal', 'high'],
    ['male', 69, 'normal', 'high'],
    ['male', 70, 'low', 'low'],
    ['male', 70, 'normal', 'basic'],
  ];
  for (const [sex, age, activity, tier] of cases) {
    it(`${sex} ${age}歳 ${activity} → ${tier}`, () => {
      expect(dosageTier(sex, age, activity)).toBe(tier);
    });
  }

  it('18歳未満・非整数・非有限は対象外', () => {
    for (const age of [17, 0, -1, 18.5, NaN, Infinity]) {
      for (const sex of SEXES) {
        for (const activity of ACTIVITIES) {
          expect(dosageTier(sex, age, activity), `${sex} ${age} ${activity}`).toBeUndefined();
        }
      }
    }
  });

  it('dosageTargets は区分の目標レンジを返す', () => {
    expect(dosageTargets('male', 30, 'normal')).toEqual(TARGETS.high);
    expect(dosageTargets('male', 10, 'normal')).toBeUndefined();
  });
});
