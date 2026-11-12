import type { CSSProperties } from 'react';
import type { Category } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';

/**
 * 区分のしるし（区分色のドット＋区分名）。React 側で区分色トークン（--cat-*）を組み立てる唯一の場所で、
 * Astro 側の CategoryChip.astro と対になる。見た目（チップ／ゲージの行見出し等）は className で選ぶ。
 */
export function CategoryMark({ category, className }: { category: Category; className?: string }) {
  return (
    <span className={className} style={{ '--chip-color': `var(--cat-${category})` } as CSSProperties}>
      <span className="cat-dot" />
      {CATEGORY_LABELS[category]}
    </span>
  );
}
