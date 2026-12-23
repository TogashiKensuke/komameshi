import dishIngredientsJson from '../data/dish-ingredients.json';
import type { Ingredient } from './types';

/**
 * 料理名 → 主な食材と1人分の量（#41）。家で作りやすい料理だけを持つ（全料理ぶんは無い）。
 *
 * **量はこのサイト独自の目安で、公式の値ではない**。SV は持たず、早見表・料理例の値を使う。
 * - 野菜・きのこ・いもの合計は、公式の目安「副菜1つ＝主材料 約70g」に料理の副菜SVを掛けた量に合わせる
 * - 肉・魚・卵・大豆製品は「主菜1つ＝たんぱく質 約6g」、ご飯などは「主食1つ＝炭水化物 約40g」から見当をつけた概算
 * - 調味料は載せない
 *
 * dishes.json に混ぜないのは、再抽出で上書きされるのと、公式由来の値と独自の目安を混ぜないため。
 * 買い物リストは同名・同単位で合算するので、同じ食材は必ず同じ名前・同じ単位で書く。
 */
export const DISH_INGREDIENTS = dishIngredientsJson as Record<string, Ingredient[]>;

export const SALE_INGREDIENT_GROUPS = ['meat', 'seafood', 'eggSoy', 'vegetable', 'milk', 'fruit'] as const;
export type SaleIngredientGroup = (typeof SALE_INGREDIENT_GROUPS)[number];

/** 特売として選べる食材。米・パン・麺・乾物など、常備しがちなものは選択肢に出さない。 */
export const SALE_INGREDIENTS: Record<SaleIngredientGroup, readonly string[]> = {
  meat: ['鶏もも肉', '豚こま切れ肉', '豚ロース肉', '豚ひき肉', '合いびき肉', '牛こま切れ肉', 'ウィンナー'],
  seafood: ['生鮭', 'さば', 'あじ', 'さんま', 'まぐろ（刺身用）', 'かつお（刺身用）', 'えび'],
  eggSoy: ['卵', '豆腐', '納豆'],
  vegetable: [
    'キャベツ',
    '白菜',
    'レタス',
    'ほうれん草',
    '小松菜',
    '春菊',
    'ブロッコリー',
    'トマト',
    'きゅうり',
    'ピーマン',
    'かぼちゃ',
    'もやし',
    'にら',
    'ねぎ',
    '玉ねぎ',
    'にんじん',
    '大根',
    'ごぼう',
    'じゃがいも',
    '里芋',
    'しめじ',
  ],
  milk: ['牛乳', 'ヨーグルト'],
  fruit: ['りんご', 'みかん', 'かき（果物）', '桃', 'ぶどう', '梨'],
};

/** 出回る時期が限られる食材。特売に選ばれたときだけ献立に入れる。 */
export const SEASONAL_INGREDIENTS: readonly string[] = [
  'さんま',
  'かつお（刺身用）',
  '春菊',
  'みかん',
  'かき（果物）',
  '桃',
  'ぶどう',
  '梨',
];
