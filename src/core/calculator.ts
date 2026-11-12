import { findDishBySlug } from './dish-pages';
import { DISHES, dishCategories, dishesByGenre } from './dishes';
import { EXAMPLES } from './examples';
import { CATEGORIES, DISH_GENRES } from './types';
import type { Category, CategoryExample, Day, Dish, DishGenre, Entry } from './types';

// SV計算ページ（#29）の純粋ロジック。料理を選ぶ → 区分ごとに合計 → 既存の dayBalance で過不足を出す。
// 計算そのものは新しく作らず、選んだ料理を Day に詰め替えて balance.ts に渡す（判定規則を二重に持たない）。

/** 計算ページで選べる料理1件。早見表の Dish と同じ「料理名 → 区分ごとの SV」の形。 */
export type CalculatorItem = Pick<Dish, 'name' | 'sv'>;

/** 計算ページの料理の出どころ。早見表はジャンル、料理例は区分でまとめる（選択肢のグループ分け）。 */
export type CalculatorSource = DishGenre | Category;

/** 出どころが料理例（区分でまとめたもの）か。グループ見出しを区分名にするか、ジャンル名にするかの分岐。 */
export function isExampleSource(source: CalculatorSource): source is Category {
  return (CATEGORIES as readonly string[]).includes(source);
}

/** 1区分だけの料理（料理例・一品提案）を、計算ページの料理の形にする。 */
export function calculatorItemFrom(category: Category, sv: number, name: string): CalculatorItem {
  return { name, sv: { [category]: sv } };
}

/**
 * 早見表と**別の名前で同じ料理を違う値で**持つ料理例（理由は core/dishes.ts の doc）。両方を並べると、
 * 同じ料理なのに選び方しだいで合計が変わる計算機になるので、料理例の側を出さない。
 * 同じ名前の重複（納豆・冷奴など。値も同じ）は名前で自動的に除くので、ここには挙げない。
 */
const EXAMPLES_SUPERSEDED_BY_DISHES = ['スパゲッティ', 'ハンバーグステーキ'];

const dishNames = new Set(DISHES.map((dish) => dish.name));

/**
 * 計算ページで選べる料理。早見表（dishes.json）の全品に、料理例（examples.json）を足す。
 * 料理例を足すのは、早見表に無い日常の量（ごはん中盛り・焼き魚・野菜サラダ）と、早見表にほぼ無い
 * 牛乳・乳製品と果物を選べるようにするため。早見表と重なる料理は早見表の側を残す。
 */
export const CALCULATOR_ITEMS: { source: CalculatorSource; items: CalculatorItem[] }[] = [
  ...DISH_GENRES.map((genre) => ({ source: genre, items: dishesByGenre(genre) })),
  ...CATEGORIES.map((category) => ({
    source: category,
    items: EXAMPLES.filter((example) => example.category === category).flatMap((example) =>
      example.examples
        .filter((name) => !dishNames.has(name) && !EXAMPLES_SUPERSEDED_BY_DISHES.includes(name))
        .map((name) => calculatorItemFrom(category, example.sv, name)),
    ),
  })),
].filter((group) => group.items.length > 0);

/** 名前から料理を引く（選択肢の value は料理名なので、選ばれた名前を料理へ戻すために使う）。 */
export function findCalculatorItem(name: string): CalculatorItem | undefined {
  for (const group of CALCULATOR_ITEMS) {
    const found = group.items.find((item) => item.name === name);
    if (found) return found;
  }
  return undefined;
}

/** 料理別ページの「計算ページで試す」（?dish=<slug>）の slug から、計算ページの料理を引く。 */
export function calculatorItemForDishSlug(slug: string): CalculatorItem | undefined {
  const dish = findDishBySlug(slug);
  return dish && findCalculatorItem(dish.name);
}

/**
 * 計算ページの「あと一品」の候補の元。選択肢のうち**1区分だけの料理**を、suggestionsFor が受け取る
 * 「区分 × SV → 料理名」の形にまとめる。提案を選択肢と同じデータから出すことで、提案で入る料理と
 * プルダウンで選べる料理の値が食い違わないようにする。
 */
export function calculatorSuggestionPool(): CategoryExample[] {
  const pool = new Map<string, CategoryExample>();
  for (const item of CALCULATOR_ITEMS.flatMap((group) => group.items)) {
    const categories = dishCategories(item);
    if (categories.length !== 1) continue;
    const [category] = categories;
    const sv = item.sv[category]!;
    const key = `${category}:${sv}`;
    const row = pool.get(key) ?? { category, sv, examples: [] };
    row.examples.push(item.name);
    pool.set(key, row);
  }
  return [...pool.values()];
}

/**
 * 選んだ料理を、過不足判定に渡せる Day に詰め替える。複合料理（カレーライス等）は区分ごとに1件ずつに分ける
 * （Entry は1区分しか持てないため）。id は表示にしか使わないので位置から振る。
 */
export function calculatorDay(items: CalculatorItem[]): Day {
  const entries: Entry[] = items.flatMap((item, i) =>
    dishCategories(item).map((category) => ({
      id: `${i}-${category}`,
      category,
      sv: item.sv[category]!,
      dishName: item.name,
    })),
  );
  return { id: 'calculator', label: '', entries };
}
