import { useEffect, useState } from 'react';
import {
  CALCULATOR_ITEMS,
  calculatorDay,
  calculatorItemForDishSlug,
  calculatorItemFrom,
  calculatorSuggestionPool,
  DEFAULT_TIER,
  findCalculatorItem,
  isExampleSource,
} from '../core';
import type { CalculatorItem, CalculatorSource, TargetTier } from '../core';
import { BalanceBars } from './BalanceBars';
import { DishSuggestions } from './DishSuggestions';
import { TargetTierSelector } from './TargetTierSelector';
import { CATEGORY_LABELS, DISH_GENRE_LABELS, dishSvText } from '../lib/labels';
import { PAGES } from '../lib/nav';
import { CALCULATOR_DISH_PARAM } from '../lib/reading';
import '../styles/app.css';

// SV計算ページ（#29）の計算機。料理を選ぶたびに区分ごとの合計と過不足が出る。保存はしない（記録はツールの役目）。
// 判定・提案の部品はツールと共通（BalanceBars / DishSuggestions）で、過不足の判定規則を二重に持たない。
// 提案の候補だけは選択肢と同じデータから出す（core の calculatorSuggestionPool の doc）。

const SUGGESTION_POOL = calculatorSuggestionPool();

/** 選択肢グループの見出し。早見表はジャンル名、料理例は「料理例（区分名）」。 */
function sourceLabel(source: CalculatorSource): string {
  return isExampleSource(source) ? `料理例（${CATEGORY_LABELS[source]}）` : DISH_GENRE_LABELS[source];
}

export function Calculator() {
  const [tier, setTier] = useState<TargetTier>(DEFAULT_TIER);
  const [items, setItems] = useState<CalculatorItem[]>([]);
  const [selected, setSelected] = useState('');

  // 料理別ページ（#31）の「SV計算で試す」から ?dish=<slug> で来たら、その料理を最初の1品にする。
  // SSR の初期 HTML と食い違わないよう、URL は水和の後に読む。
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get(CALCULATOR_DISH_PARAM);
    const item = slug ? calculatorItemForDishSlug(slug) : undefined;
    if (item) setItems((prev) => (prev.length === 0 ? [item] : prev));
  }, []);
  const day = calculatorDay(items);

  function add(name: string) {
    const item = findCalculatorItem(name);
    if (item) setItems((prev) => [...prev, item]);
  }

  return (
    <div className="calc">
      <TargetTierSelector tier={tier} onChange={setTier} />

      <form
        className="calc-form"
        onSubmit={(event) => {
          event.preventDefault();
          add(selected);
        }}
      >
        <label className="field field-dish">
          <span>料理を選ぶ</span>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">（料理名）</option>
            {CALCULATOR_ITEMS.map((group) => (
              <optgroup key={group.source} label={sourceLabel(group.source)}>
                {group.items.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-add" disabled={selected === ''}>
          追加
        </button>
      </form>

      {items.length > 0 && (
        <div className="calc-picked">
          <ul className="calc-items">
            {items.map((item, i) => (
              <li key={i} className="calc-item">
                <span className="calc-item-name">{item.name}</span>
                <span className="calc-item-sv">{dishSvText(item)}</span>
                <button
                  type="button"
                  className="btn-quiet"
                  aria-label={`${item.name}を外す`}
                  onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-quiet" onClick={() => setItems([])}>
            すべて外す
          </button>
        </div>
      )}

      <BalanceBars day={day} tier={tier} />
      <DishSuggestions
        day={day}
        tier={tier}
        examples={SUGGESTION_POOL}
        onAdd={(s) =>
          setItems((prev) => [...prev, findCalculatorItem(s.dishName) ?? calculatorItemFrom(s.category, s.sv, s.dishName)])
        }
      />

      <p className="calc-cta">
        毎日の記録や、何日分かの買い物リストは<a href={PAGES.app.href}>ツール</a>でどうぞ（この端末に保存されます）。
      </p>
    </div>
  );
}
