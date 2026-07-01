import { CATEGORIES } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';

// 5区分の <option> 群。区分セレクタを持つ EntryForm / EntryRow で共用し、順序・ラベルを1箇所に。
export function CategoryOptions() {
  return (
    <>
      {CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {CATEGORY_LABELS[category]}
        </option>
      ))}
    </>
  );
}
