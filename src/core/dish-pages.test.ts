import { describe, expect, it } from 'vitest';
import {
  calculatorItemForDishSlug,
  complementsFor,
  DISHES,
  dishNotes,
  dishSv,
  dishPagePublished,
  dishSlug,
  featuredDishes,
  findDishBySlug,
  hasDishPage,
  similarDishes,
  TARGETS,
  DEFAULT_TIER,
} from './index';
import type { Category } from './index';
import featuresJson from '../data/dish-features.json';

describe('料理の slug（#31）', () => {
  it('早見表の全品に slug があり、一意で、URL に使える書式（英小文字・数字・ハイフン）', () => {
    const slugs = DISHES.map(dishSlug);
    expect(new Set(slugs).size).toBe(DISHES.length);
    for (const slug of slugs) expect(slug, slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('slug と料理が往復する', () => {
    for (const dish of DISHES) expect(findDishBySlug(dishSlug(dish))).toBe(dish);
    expect(findDishBySlug('no-such-dish')).toBeUndefined();
  });

  it('全品の slug から計算ページの料理を引ける（?dish= の受け口が黙って無反応にならない）', () => {
    for (const dish of DISHES) expect(calculatorItemForDishSlug(dishSlug(dish)), dish.name).toBeDefined();
  });
});

describe('個別ページを持つ料理（殿判断: 手書きの解説がある10〜20品だけ）', () => {
  it('件数は10〜20品で、どれも解説が2段落以上ある', () => {
    const featured = featuredDishes();
    expect(featured.length).toBeGreaterThanOrEqual(10);
    expect(featured.length).toBeLessThanOrEqual(20);
    for (const dish of featured) expect(dishNotes(dish).length, dish.name).toBeGreaterThanOrEqual(2);
  });

  it('公開済みの URL を消さない（消すならリダイレクトを用意してからこの一覧を直す）', () => {
    const published = [
      'curry-rice', 'ramen', 'gyudon', 'katsudon', 'oyakodon', 'chahan', 'omurice', 'zaru-soba',
      'kake-udon', 'yakisoba', 'hamburger', 'nikujaga', 'gyoza', 'mabo-dofu', 'tori-karaage',
    ];
    const current = new Set(featuredDishes().map(dishSlug));
    for (const slug of published) expect(current.has(slug), slug).toBe(true);
  });

  it('解説のある slug はすべて早見表の料理に対応する（打ち間違いで黙ってページが消えない）', () => {
    for (const slug of Object.keys(featuresJson)) expect(findDishBySlug(slug), slug).toBeDefined();
  });

  it('個別ページの公開日は YYYY-MM-DD で、全ページにある（抜けると JSON-LD と署名が黙って欠ける）', () => {
    for (const dish of featuredDishes()) {
      expect(dishPagePublished(dish), dish.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('解説の無い料理は個別ページを持たない', () => {
    const plain = DISHES.find((dish) => !hasDishPage(dish));
    expect(plain, '全品に解説がある（このテストの前提が崩れた）').toBeDefined();
    expect(dishNotes(plain!)).toEqual([]);
    expect(hasDishPage({ name: '早見表に無い料理' })).toBe(false);
  });
});

describe('complementsFor（その料理に無い区分を補う案）', () => {
  it('ラーメン（主食のみ）には副菜・主菜・牛乳・乳製品・果物を補う案を出す', () => {
    const ramen = DISHES.find((dish) => dish.name === 'ラーメン')!;
    expect(complementsFor(ramen).map((c) => c.category)).toEqual(['fukusai', 'shusai', 'milk', 'fruit']);
  });

  it('その料理が持つ区分は補わない・料理例の最小 SV で出す', () => {
    const curry = DISHES.find((dish) => dish.name === 'カレーライス')!;
    const result = complementsFor(curry);
    expect(result.map((c) => c.category)).toEqual(['milk', 'fruit']);
    expect(result.every((c) => c.sv === 1 && c.examples.length > 0)).toBe(true);
  });
});

describe('similarDishes（内部リンク用の近い料理）', () => {
  it('同じジャンルから、区分の組み合わせが同じ料理を先に出し、自分は含めない', () => {
    const gyudon = DISHES.find((dish) => dish.name === '牛丼')!;
    const result = similarDishes(gyudon);
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((dish) => dish.genre === gyudon.genre && dish.name !== '牛丼')).toBe(true);
    const keys = (d: typeof gyudon) => Object.keys(d.sv).sort().join();
    expect(keys(result[0])).toBe(keys(gyudon));
  });
});

// 解説本文に手で書いた数値を、早見表・目標値と照合する（devil 指摘 2026-11-12）。早見表を取り込み直したり
// 数値を直したりしたときに、同じページの表と本文が黙って食い違うのを防ぐ。書式を決めて機械的に読む:
// - 「<料理名>は主食2つ・副菜1つ・主菜2つ」… 区分を並べた内訳。並べた区分以外は 0 として照合する
// - 「<区分>の1日の目安は基本形で3〜5つ」… 目標値
const LABEL_TO_CATEGORY: Record<string, Category> = {
  主食: 'shushoku',
  副菜: 'fukusai',
  主菜: 'shusai',
  '牛乳・乳製品': 'milk',
  果物: 'fruit',
};
const PART = String.raw`(主食|副菜|主菜|牛乳・乳製品|果物)(\d+(?:\.\d+)?)つ`;
const BREAKDOWN = new RegExp(`は(${PART}(?:・${PART})*)`, 'g');
const TARGET = /(主食|副菜|主菜)の1日の目安は基本形で(\d+)〜(\d+)つ/g;

describe('解説本文の数値（早見表・目標値との照合）', () => {
  const notes = DISHES.flatMap((dish) => dishNotes(dish));
  // 長い名前を先に当てる（「ラーメン」より「チャーシューメン」）
  const byLength = [...DISHES].sort((a, b) => b.name.length - a.name.length);

  it('「<料理名>は主食Nつ・…」の内訳が早見表と一致する', () => {
    let checked = 0;
    for (const note of notes) {
      for (const match of note.matchAll(BREAKDOWN)) {
        const before = note.slice(0, match.index);
        const dish = byLength.find((d) => before.endsWith(d.name));
        if (!dish) continue; // 料理名で始まらない文（「主菜の1日の目安は…」等）は対象外
        const stated = Object.fromEntries(
          [...match[1].matchAll(new RegExp(PART, 'g'))].map((m) => [LABEL_TO_CATEGORY[m[1]], Number(m[2])]),
        );
        for (const [label, category] of Object.entries(LABEL_TO_CATEGORY)) {
          expect(stated[category] ?? 0, `${dish.name}の${label}（「${match[0]}」）`).toBe(dishSv(dish, category));
        }
        checked++;
      }
    }
    // 照合が空振りしていないこと（書式が崩れて1件も拾えなくなったら気づく）
    expect(checked).toBeGreaterThanOrEqual(15);
  });

  it('どの料理ページも、冒頭で自分の内訳を「早見表の<料理名>は…」の照合できる書式で述べている', () => {
    for (const dish of featuredDishes()) {
      const first = dishNotes(dish)[0] ?? '';
      expect(first.startsWith(`早見表の${dish.name}は`), dish.name).toBe(true);
      expect([...first.matchAll(BREAKDOWN)].length, dish.name).toBeGreaterThan(0);
    }
  });

  it('「<区分>の1日の目安は基本形でN〜Nつ」が目標値と一致する', () => {
    let checked = 0;
    for (const note of notes) {
      for (const match of note.matchAll(TARGET)) {
        const range = TARGETS[DEFAULT_TIER][LABEL_TO_CATEGORY[match[1]]];
        expect([Number(match[2]), Number(match[3])], match[0]).toEqual([range.min, range.max]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
