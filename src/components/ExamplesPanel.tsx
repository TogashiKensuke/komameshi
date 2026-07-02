import { useState } from 'react';
import { CATEGORIES, EXAMPLES } from '../core';
import type { Category } from '../core';
import { CATEGORY_LABELS } from '../lib/labels';

// 料理例の常設リファレンス（「何つ？」の目安）。区分ごとに一覧で見せる。
function itemsFor(category: Category): { name: string; sv: number }[] {
  return EXAMPLES.filter((example) => example.category === category)
    .sort((a, b) => a.sv - b.sv)
    .flatMap((example) => example.examples.map((name) => ({ name, sv: example.sv })));
}

// 開閉は React state で明示制御する。以前は details+CSS で「PC は常に開く」を実現していたが、
// 新しい Chrome は折りたたみの隠蔽が ::details-content 側に移り、子要素への display:block 上書きが
// 効かず開けなくなった（料理例が出ないバグ）。client:only 島なので初期化時に matchMedia を1回読み、
// PC(≥1080px)は既定オープン・スマホは畳む。以後はユーザーのトグルに従う。
export function ExamplesPanel() {
  const [open, setOpen] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1080px)').matches,
  );
  return (
    <section className="examples">
      <h3 className="examples-heading">
        <button
          type="button"
          className="examples-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="examples-caret" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          料理例（「何つ？」の目安）
        </button>
      </h3>
      {open && (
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
      )}
    </section>
  );
}
