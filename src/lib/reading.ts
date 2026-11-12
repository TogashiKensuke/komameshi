import { dishSlug } from '../core';
import type { Category, Dish } from '../core';
// core のデータ（区分・料理）と内部ルート（nav.ts）を結びつける場所。nav.ts は import を持てず（冒頭の注記）、
// core は URL を知らないので、「この区分ならこの記事」「この料理ならこの URL」はここに置く。
import { PAGES } from './nav';
import type { ReadingPage } from './nav';

/**
 * 不足している区分から送る読み物（一品提案 #30・週のふり返り #38）。その区分を直接扱う記事があればそれ、
 * 無ければ「区分から」料理例を引くページへ倒す（どの区分でも行き先がある）。
 * nav.ts に置かないのは、nav.ts を import の無いファイルに保つため（nav.ts 冒頭の注記）。
 */
export function readingPageForCategory(category: Category): ReadingPage {
  switch (category) {
    case 'fukusai':
      return PAGES.sideDishes;
    case 'fruit':
      return PAGES.juice;
    default:
      return PAGES.examples;
  }
}

/** 計算ページで最初の1品を指定するクエリ名（料理別ページ → 計算ページ。読む側は Calculator）。 */
export const CALCULATOR_DISH_PARAM = 'dish';

/** 料理別ページ（#31）の URL。早見表（/dishes/）の配下に置く。 */
export function dishPageHref(dish: Pick<Dish, 'name'>): string {
  return `${PAGES.dishes.href}${dishSlug(dish)}/`;
}

/** その料理を最初の1品にした計算ページの URL。 */
export function calculatorHrefForDish(dish: Pick<Dish, 'name'>): string {
  return `${PAGES.calculator.href}?${CALCULATOR_DISH_PARAM}=${dishSlug(dish)}`;
}
