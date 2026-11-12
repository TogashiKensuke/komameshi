import featuresJson from '../data/dish-features.json';
import slugsJson from '../data/dish-slugs.json';
import { DISHES, dishCategories } from './dishes';
import { examplesByCategory } from './examples';
import { CATEGORIES } from './types';
import type { Category, Dish } from './types';

// 料理別ページ（/dishes/<slug>/・#31）の純粋ロジック。
//
// **個別ページを作るのは、手書きの解説（data/dish-features.json）がある料理だけ**（殿判断 2026-11-12）。
// 早見表100品を機械的に1ページずつ出すと、各ページの固有情報が数字数個になり、検索エンジンの
// 大量生成コンテンツ対策に当たり得るため（devil FUNDAMENTAL）。残りは早見表（/dishes/）の表の中に留める。
// slug は100品すべてに持たせておく（計算ページの ?dish= と、将来ページを足すときのため）。
//
// URL の英字名（slug）は data/dish-slugs.json に料理名 → slug で持つ。dishes.json に混ぜないのは、
// あちらが PDF からの機械抽出物で、再抽出（`pnpm dishes:extract`）で上書きされるため。
// 対応の網羅・一意・書式は dish-pages.test.ts が確かめる（料理を足したのに slug が無い、を落とす）。

const SLUGS = slugsJson as Record<string, string>;
/**
 * slug → その料理の個別ページの中身（公開日と手書きの解説の段落）。公開日はページごとに持つ
 * （1ページだけ足した・直したときに、ほかのページの日付まで動かさないため）。
 * 解説に書いた数値（「〇〇は主食2つ・…」「基本形で3〜5つ」）は dish-pages.test.ts が早見表・目標値と照合する。
 */
export interface DishFeature {
  published: string;
  notes: string[];
}
const FEATURES = featuresJson as Record<string, DishFeature>;

/** 料理の URL 用の英字名。 */
export function dishSlug(dish: Pick<Dish, 'name'>): string {
  const slug = SLUGS[dish.name];
  if (!slug) throw new Error(`dish-slugs.json に「${dish.name}」の slug が無い`);
  return slug;
}

/** slug から料理を引く（計算ページの ?dish= の受け口）。 */
export function findDishBySlug(slug: string): Dish | undefined {
  return DISHES.find((dish) => SLUGS[dish.name] === slug);
}

/** 個別ページを持つ料理（手書きの解説がある料理）か。早見表に無い料理名（料理例など）は false。 */
export function hasDishPage(dish: Pick<Dish, 'name'>): boolean {
  return featureOf(dish) !== undefined;
}

/** その料理の個別ページの中身。早見表に無い料理名や、個別ページの無い料理は undefined（例外を出さない）。 */
function featureOf(dish: Pick<Dish, 'name'>): DishFeature | undefined {
  const slug = SLUGS[dish.name];
  return slug === undefined ? undefined : FEATURES[slug];
}

/** 個別ページを持つ料理（早見表の掲載順）。料理別ページの getStaticPaths が使う。 */
export function featuredDishes(): Dish[] {
  return DISHES.filter(hasDishPage);
}

/** その料理の手書きの解説。個別ページの無い料理は空。 */
export function dishNotes(dish: Pick<Dish, 'name'>): string[] {
  return featureOf(dish)?.notes ?? [];
}

/** 個別ページの公開日。個別ページの無い料理は undefined。 */
export function dishPagePublished(dish: Pick<Dish, 'name'>): string | undefined {
  return featureOf(dish)?.published;
}

/** その料理に無い区分を、別の一品で補う案。 */
export interface Complement {
  category: Category;
  sv: number;
  examples: string[];
}

/**
 * その料理だけでは0つになる区分と、その区分を「1つ」ぶん足せる料理例（料理例の最小 SV の行から最大3つ）。
 * 料理別ページの「組み合わせるなら」に使う。果物も含める（早見表の料理はどれも果物0つ）。
 */
export function complementsFor(dish: Pick<Dish, 'sv'>, perCategory = 3): Complement[] {
  const has = new Set(dishCategories(dish));
  return CATEGORIES.filter((category) => !has.has(category)).flatMap((category) => {
    const row = examplesByCategory(category)[0];
    return row ? [{ category, sv: row.sv, examples: row.examples.slice(0, perCategory) }] : [];
  });
}

/**
 * 同じジャンルで、区分の組み合わせが近い料理（内部リンク用）。区分の集合が同じものを先に、
 * 次に共通する区分の多いものを並べる。同順位は早見表の掲載順。
 */
export function similarDishes(dish: Dish, limit = 5): Dish[] {
  const mine = dishCategories(dish);
  return DISHES.filter((other) => other.genre === dish.genre && other.name !== dish.name)
    .map((other, index) => {
      const theirs = dishCategories(other);
      const shared = theirs.filter((c) => mine.includes(c)).length;
      const same = shared === mine.length && theirs.length === mine.length ? 1 : 0;
      return { other, index, same, shared };
    })
    .sort((a, b) => b.same - a.same || b.shared - a.shared || a.index - b.index)
    .slice(0, limit)
    .map(({ other }) => other);
}
