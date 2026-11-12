import type { Category } from '../core';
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
