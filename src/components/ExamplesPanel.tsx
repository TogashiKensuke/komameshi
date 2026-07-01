import { CATEGORIES, EXAMPLES } from '../core';
import type { Category } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';

// 料理例の常設リファレンス（「何つ？」の目安）。入力の datalist 補完に加えて、区分ごとに一覧で見せる。
// PC は右サイドバー・スマホは折りたたみ（CSS でレイアウト）。邪魔にならない場所に置く。
function itemsFor(category: Category): { name: string; sv: number }[] {
  return EXAMPLES.filter((example) => example.category === category)
    .sort((a, b) => a.sv - b.sv)
    .flatMap((example) => example.examples.map((name) => ({ name, sv: example.sv })));
}

// details は既定で閉じる（スマホで長い壁にしない）。PC では CSS で常に開いた表示にする（examples-body）。
export function ExamplesPanel() {
  return (
    <details className="examples">
      <summary className="examples-summary">料理例（「何つ？」の目安）</summary>
      <div className="examples-body">
        {CATEGORIES.map((category) => {
          const items = itemsFor(category);
          if (items.length === 0) return null;
          return (
            <div className="examples-cat" key={category}>
              <h4 className="examples-cat-name subheading">{CATEGORY_LABELS[category]}</h4>
              <ul className="examples-list">
                {items.map((item, index) => (
                  <li key={`${category}-${index}`}>
                    <span className="examples-dish">{item.name}</span>
                    <span className="examples-sv">{item.sv}つ</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
}
