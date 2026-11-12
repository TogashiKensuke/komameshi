import { dayBalance, shortfallOf, suggestionsFor } from '../core';
import type { CategoryExample, Day, DishSuggestion, TargetTier } from '../core';
import { CategoryMark } from './CategoryMark';
import { readingPageForCategory } from '../lib/reading';

// 不足している区分に「あと一品」を提案する（#30）。過不足ゲージの直下に置き、不足が分かった次の行動を出す。
// 候補の選び方は core の suggestionsFor が正本。ここは並べて、押されたら onAdd を呼ぶだけ。
/** 一度に提案する区分の数。 */
const MAX_CATEGORIES = 2;

// ツールの日カード・お試しのサンプル日・計算ページ（#29）で共用する（追加先がそれぞれ違うので onAdd で受ける）。
// 候補の元（examples）は既定で料理例。計算ページは自分の選択肢から出すために差し替える。
export function DishSuggestions({
  day,
  tier,
  onAdd,
  examples,
}: {
  day: Day;
  tier: TargetTier;
  onAdd: (suggestion: DishSuggestion) => void;
  examples?: CategoryExample[];
}) {
  // 何も記録していない日は全区分が不足になり、候補が十数件並ぶだけになる。最初の1品は利用者に任せる。
  // 記録の途中でも出す（「その日が終わったか」は食事の入れ方に依存して判定できない）。代わりに見出しで
  // 「今の記録で」と断り、ゲージと同じく途中経過の不足であることを示す。
  if (day.entries.length === 0) return null;
  const rows = dayBalance(day, tier)
    .map((balance) => ({ balance, suggestions: suggestionsFor(balance, examples) }))
    .filter((row) => row.suggestions.length > 0)
    // 不足の大きい区分から MAX_CATEGORIES まで。記録の途中は多くの区分が不足になり、全部並べると
    // 候補ボタンが十数個になって食事の入力欄を押し下げるため。
    .sort((a, b) => shortfallOf(b.balance) - shortfallOf(a.balance))
    .slice(0, MAX_CATEGORIES);
  if (rows.length === 0) return null;

  return (
    <section className="suggest" aria-label="あと一品の提案">
      <h4 className="suggest-heading subheading">今の記録で足りない区分に足すなら</h4>
      <ul className="suggest-list">
        {rows.map(({ balance, suggestions }) => {
          const reading = readingPageForCategory(balance.category);
          return (
            <li key={balance.category} className="suggest-row">
              <span className="suggest-label">
                <CategoryMark category={balance.category} className="suggest-category" />
                あと{shortfallOf(balance)}つ
              </span>
              <span className="suggest-options">
                {suggestions.map((s) => (
                  <button
                    key={s.dishName}
                    type="button"
                    className="btn-quiet suggest-option"
                    onClick={() => onAdd(s)}
                  >
                    ＋ {s.dishName}（{s.sv}つ）
                  </button>
                ))}
                <a className="suggest-more" href={reading.href} aria-label={`ヒント: ${reading.title}`}>
                  ヒント
                </a>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
