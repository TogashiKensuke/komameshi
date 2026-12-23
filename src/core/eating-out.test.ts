import { describe, expect, it } from 'vitest';
import eatingOutJson from '../data/eating-out-dishes.json';
import { DISHES, DISH_GENRES, dishesByGenre, eatingOutDishes, isEatingOutDish } from './index';

describe('外食・中食の目印のデータ（#39）', () => {
  it('早見表に実在する料理名だけを、重複なく掲載順で持つ（打ち間違い・再抽出での改名を落とす）', () => {
    expect(eatingOutJson).toEqual(eatingOutDishes().map((dish) => dish.name));
  });
});

describe('isEatingOutDish / eatingOutDishes', () => {
  it('外食・中食の代表的な料理を拾う', () => {
    const names = eatingOutDishes().map((dish) => dish.name);
    for (const name of ['牛丼', '天丼', 'うな重', 'かつ丼', 'ラーメン', 'ざるそば', 'ハンバーガー']) {
      expect(names).toContain(name);
    }
  });

  it('目印の無い料理と、早見表に無い料理名は拾わない', () => {
    expect(isEatingOutDish({ name: '納豆' })).toBe(false);
    expect(isEatingOutDish({ name: '早見表に無い料理' })).toBe(false);
  });

  it('早見表の料理そのものを返す（SV を別に持たない）', () => {
    for (const dish of eatingOutDishes()) expect(DISHES).toContain(dish);
  });

  it('どのジャンルにも目印の付いた料理がある（/dishes/ で絞り込んだとき見出しだけが残らない）', () => {
    for (const genre of DISH_GENRES) {
      expect(dishesByGenre(genre).some(isEatingOutDish), genre).toBe(true);
    }
  });
});
