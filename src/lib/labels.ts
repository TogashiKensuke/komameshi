import type { BalanceStatus, Category, TargetTier } from '../core';

// UI 表示ラベルの正準（唯一の定義箇所）。
// src/core はフレームワーク非依存でコード名しか持たないため、日本語表示名はここに集約する。
// 区分の並び順は core の CATEGORIES を正準とし、ここでは名前だけを対応づける。

export const CATEGORY_LABELS: Record<Category, string> = {
  shushoku: '主食',
  fukusai: '副菜',
  shusai: '主菜',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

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
