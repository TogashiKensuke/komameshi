import eatingOutJson from '../data/eating-out-dishes.json';
import { DISHES } from './dishes';
import type { Dish } from './types';

// 「外食・中食でもよく食べる」目印（#39）。
//
// **このサイト独自の分類で、公式の早見表には無い**。統計ではなく編集判断で、付ける基準は次の2つ。
// - 店で1食として頼む料理（丼・すし・麺・粉もの・カレーやピラフなどのご飯もの・グラタン類）
// - 持ち帰りや惣菜売り場の定番（おにぎり・調理パン・揚げ物・点心・焼鳥・おでん）。
//   副菜は、きんぴらごぼう・ひじきの煮物・切り干し大根の煮物・ポテトサラダの4品だけに絞る
// 次のものには付けない（付けすぎると絞り込む意味が薄れるため）。
// - 定食の主菜になる、揚げ物以外の皿もの（ハンバーグ・しょうが焼き・さしみ・麻婆豆腐など）
// - 食卓の主食（ご飯・小、炊き込みご飯、白がゆ）と食事用のパン（ロールパン・クロワッサン・ぶどうパン・トースト類）
//
// data/eating-out-dishes.json に料理名だけを持つ。dishes.json に混ぜないのは dish-slugs.json と同じ理由
// （再抽出で上書きされる）に加え、公式由来の値と独自の分類を混ぜないため。SV はここに持たず、早見表の値を使う。
// 早見表に実在する名前を掲載順で並べ、どのジャンルにも1品以上あること（eating-out.test.ts が確かめる）。

const EATING_OUT_NAMES: ReadonlySet<string> = new Set(eatingOutJson);

/** 外食・中食でもよく食べる料理として、このサイトが目印を付けた料理か。 */
export function isEatingOutDish(dish: Pick<Dish, 'name'>): boolean {
  return EATING_OUT_NAMES.has(dish.name);
}

/** 目印を付けた料理（早見表の掲載順）。 */
export function eatingOutDishes(): Dish[] {
  return DISHES.filter(isEatingOutDish);
}
