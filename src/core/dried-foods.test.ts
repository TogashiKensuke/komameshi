import { describe, expect, it } from 'vitest';
import { DRIED_FOODS, driedGramsForServing } from './index';

describe('乾物の戻し量（#80）', () => {
  // 調理法・食品番号・重量変化率の期待値は、出典（DRIED_FOOD_SOURCE）の表12 から書き写したもの。
  it('乾物ごとの重量変化率と、副菜1つ分（約70g）に要る乾燥の量', () => {
    expect(
      DRIED_FOODS.map((food) => [
        food.name,
        food.method,
        food.foodNumber,
        food.weightChangePercent,
        driedGramsForServing(food),
      ]),
    ).toEqual([
      ['切り干し大根', 'ゆで', '06334', 560, 13],
      ['素干しのわかめ', '水戻し', '09041', 590, 12],
      ['カットわかめ', '熱湯でさっと加熱', '09058', 1173, 6],
      ['きくらげ', 'ゆで', '08007', 1000, 7],
    ]);
  });
});
