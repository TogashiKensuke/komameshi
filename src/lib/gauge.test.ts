import { describe, expect, it } from 'vitest';
import { gaugeGeometry } from './gauge';

describe('gaugeGeometry（画面のゲージと共有画像の目盛り）', () => {
  it('スケールは目標上限＋2つで固定し、合計・目標帯をその比率で返す', () => {
    // 上限 6 → スケール 8
    expect(gaugeGeometry({ total: 4, range: { min: 5, max: 6 } })).toEqual({
      fill: 0.5,
      bandStart: 5 / 8,
      bandEnd: 6 / 8,
    });
  });

  it('スケールを超えた合計は 1 で頭打ち', () => {
    expect(gaugeGeometry({ total: 20, range: { min: 2, max: 2 } }).fill).toBe(1);
  });

  it('単一値区分の目標帯は幅ゼロ', () => {
    const { bandStart, bandEnd } = gaugeGeometry({ total: 0, range: { min: 2, max: 2 } });
    expect(bandStart).toBe(bandEnd);
  });
});
