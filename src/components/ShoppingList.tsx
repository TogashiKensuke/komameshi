import { useEffect, useMemo, useRef, useState } from 'react';
import { aggregateShoppingList, defaultDayLabel, keyOf, toMarkdown } from '../core';
import type { Plan } from '../core';
import { formatDayDate } from '../lib/labels';
import { shoppingRows } from '../lib/exporters';
import { downloadCsv, downloadTsv } from '../lib/download';

// 「買い物リスト」ビュー（#4 P2）: 選んだ日の全食材を同名・同単位で合算（core の aggregateShoppingList）。
// 倍率で全体を scale し、結果を Markdown でコピーできる（core の toMarkdown）。
export function ShoppingList({ plan }: { plan: Plan }) {
  const [scale, setScale] = useState(1);
  // 除外した日の id 集合（既定＝全選択）。新しい日は既定で含める（除外に入らないため）。
  // この絞り込みは「今このビューを見ている間」の一時フィルタ。献立タブへ移ると本コンポーネントは
  // アンマウントされ既定（全選択）に戻る（v1 では意図的。永続化するなら空選択時の手詰まり対策も要る）。
  const [excludedDays, setExcludedDays] = useState<ReadonlySet<string>>(() => new Set());

  // 空欄/0/負は 1 として集計する（表示は入力値のまま）。
  const effectiveScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const selectedPlan = useMemo(
    () => ({ ...plan, days: plan.days.filter((day) => !excludedDays.has(day.id)) }),
    [plan, excludedDays],
  );
  const items = useMemo(
    () => aggregateShoppingList(selectedPlan, effectiveScale),
    [selectedPlan, effectiveScale],
  );
  const markdown = useMemo(() => toMarkdown(items), [items]);

  function toggleDay(dayId: string) {
    setExcludedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  }

  return (
    <section className="shopping">
      {plan.days.length > 1 && (
        <fieldset className="day-picker">
          <legend>対象の日（指定日数ぶんを合算）</legend>
          <div className="day-picker-options">
            {plan.days.map((day, index) => (
              <label key={day.id} className="day-pick">
                <input
                  type="checkbox"
                  checked={!excludedDays.has(day.id)}
                  onChange={() => toggleDay(day.id)}
                />
                {/* 未日付は位置の通し番号("N日目")で示し、献立ビューの日番号と一致させる。 */}
                {day.date ? formatDayDate(day.date) : defaultDayLabel(index + 1)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="field field-scale">
        <span>倍率（入力量の何倍を買うか）</span>
        <input
          type="number"
          min="1"
          step="1"
          value={scale}
          onChange={(e) => setScale(Number(e.target.value))}
        />
      </label>

      {selectedPlan.days.length === 0 ? (
        <p className="app-note">対象の日を1つ以上選んでください。</p>
      ) : items.length === 0 ? (
        <p className="app-note">
          食材を入力すると、選んだ日ぶんの買い物リストがここにまとまります（食材入力は任意です）。
        </p>
      ) : (
        <ul className="shopping-list">
          {items.map((item) => (
            <li key={keyOf(item.name, item.unit)} className="shopping-item">
              <span className="shopping-name">{item.name}</span>
              <span className="shopping-amount">
                {item.amount}
                {item.unit}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="exports">
        <div className="export-group">
          <h3 className="export-title">買い物リストを書き出し</h3>
          <div className="export-actions">
            <button
              type="button"
              className="btn-quiet"
              disabled={items.length === 0}
              onClick={() => downloadCsv('komameshi-shopping.csv', shoppingRows(items))}
            >
              CSV
            </button>
            <button
              type="button"
              className="btn-quiet"
              disabled={items.length === 0}
              onClick={() => downloadTsv('komameshi-shopping.tsv', shoppingRows(items))}
            >
              TSV
            </button>
          </div>
          <p className="export-note">CSV は Excel・Google スプレッドシートで開けます。</p>
          <MarkdownExport markdown={markdown} />
        </div>
      </div>
    </section>
  );
}

function MarkdownExport({ markdown }: { markdown: string }) {
  const [copied, setCopied] = useState(false);
  const [needsManualCopy, setNeedsManualCopy] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resetTimer = useRef<number | undefined>(undefined);

  // アンマウント時に「コピーしました」表示のタイマーを片付ける。
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setNeedsManualCopy(false);
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // クリップボード API 不可（非セキュアコンテキスト等）は textarea を選択し、手動コピーを案内する。
      textareaRef.current?.focus();
      textareaRef.current?.select();
      setNeedsManualCopy(true);
    }
  }

  return (
    <div className="md-export">
      <div className="md-head">
        <span>Markdown（Obsidian などに貼り付け）</span>
        <button type="button" className="btn-quiet" onClick={copy}>
          {copied ? 'コピーしました' : 'コピー'}
        </button>
      </div>
      {needsManualCopy && (
        <p className="md-note">テキストを選択しました。手動でコピーしてください（Ctrl+C / 長押し）。</p>
      )}
      <textarea
        ref={textareaRef}
        className="md-text"
        readOnly
        rows={Math.min(12, markdown.split('\n').length + 1)}
        value={markdown}
        onFocus={(e) => e.currentTarget.select()}
      />
    </div>
  );
}
