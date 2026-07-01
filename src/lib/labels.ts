import type { BalanceStatus, Category, Meal, TargetTier } from '../core';

// UI の日本語文言の正準（表示ラベル＋入力補完候補）。
// src/core はフレームワーク非依存でコード名しか持たないため、日本語文言はここに集約する。
// 区分の並び順は core の CATEGORIES を正準とし、ここでは名前だけを対応づける。

export const CATEGORY_LABELS: Record<Category, string> = {
  shushoku: '主食',
  fukusai: '副菜',
  shusai: '主菜',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

/** 食事の区切りラベル（朝・昼・夜）。未指定は MEAL_UNSET_LABEL。 */
export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: '朝食',
  lunch: '昼食',
  dinner: '夕食',
};
export const MEAL_UNSET_LABEL = 'その他';

/** 目標SVの3択ラベル（docs/glossary.md 目標SV）。 */
export const TIER_LABELS: Record<TargetTier, string> = {
  low: '少なめ',
  basic: '基本形',
  high: '多め',
};

/** 過不足の状態ラベル。色だけに頼らずテキストでも状態を伝える（アクセシビリティ）。 */
export const STATUS_LABELS: Record<BalanceStatus, string> = {
  under: '不足',
  ok: '適量',
  over: '過剰',
};

/** 食材の単位入力の補完候補（datalist）。自由入力を妨げない目安リスト。 */
export const UNIT_SUGGESTIONS = [
  '個',
  'g',
  'ml',
  '本',
  '枚',
  '合',
  'パック',
  '袋',
  '束',
  'かけ',
  '缶',
  '大さじ',
  '小さじ',
  'カップ',
];
