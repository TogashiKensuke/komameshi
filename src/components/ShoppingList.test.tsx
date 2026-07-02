// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ShoppingList } from './ShoppingList';
import type { Plan } from '../core';

afterEach(cleanup);

// 同名・同単位「米（合）」を日をまたいで持つ plan。0.5合 + 1合 = 1.5合 に集約される想定。
function planWithIngredients(): Plan {
  return {
    version: 3,
    targetTier: 'basic',
    days: [
      {
        id: 'd1',
        label: '1日目',
        date: '2026-07-01',
        entries: [
          { id: 'e1', category: 'shushoku', sv: 1.5, dishName: 'ごはん', ingredients: [{ name: '米', amount: 0.5, unit: '合' }] },
          { id: 'e2', category: 'shusai', sv: 2, dishName: '卵焼き', ingredients: [{ name: '卵', amount: 2, unit: '個' }] },
        ],
      },
      {
        id: 'd2',
        label: '2日目',
        date: '2026-07-02',
        entries: [
          { id: 'e3', category: 'shushoku', sv: 1.5, dishName: 'ごはん', ingredients: [{ name: '米', amount: 1, unit: '合' }] },
        ],
      },
    ],
  };
}

describe('ShoppingList（P2 受け入れ基準: 合算とMarkdown反映）', () => {
  it('同名・同単位を日をまたいで合算して表示する（米 0.5合 + 1合 = 1.5合）', () => {
    const { container } = render(<ShoppingList plan={planWithIngredients()} />);
    const items = [...container.querySelectorAll('.shopping-item')].map((el) => el.textContent);
    // 米 は2エントリぶんが1行に集約される（=品目数は2: 米・卵）。
    expect(items).toHaveLength(2);
    expect(items.some((t) => t?.includes('米') && t.includes('1.5合'))).toBe(true);
    expect(items.some((t) => t?.includes('卵') && t.includes('2個'))).toBe(true);
  });

  it('Markdown 出力に合算結果が反映される（貼り付け可能な形）', () => {
    const { container } = render(<ShoppingList plan={planWithIngredients()} />);
    const md = (container.querySelector('.md-text') as HTMLTextAreaElement).value;
    expect(md).toContain('- [ ] 米 1.5合');
    expect(md).toContain('- [ ] 卵 2個');
  });

  it('食材が無ければ案内文を出す', () => {
    const empty: Plan = { version: 3, targetTier: 'basic', days: [{ id: 'd', label: '1日目', date: '2026-07-01', entries: [] }] };
    const { container } = render(<ShoppingList plan={empty} />);
    expect(container.querySelectorAll('.shopping-item')).toHaveLength(0);
    expect(container.querySelector('.app-note')?.textContent).toContain('買い物リスト');
  });

  it('日選択で2日目を外すと、その日の食材（米1合）が集約から外れる（指定日数ぶん）', () => {
    const { container } = render(<ShoppingList plan={planWithIngredients()} />);
    // 2日目のチェックを外す（day-pick の2番目）。
    const checks = container.querySelectorAll<HTMLInputElement>('.day-pick input[type="checkbox"]');
    expect(checks).toHaveLength(2);
    fireEvent.click(checks[1]);
    const items = [...container.querySelectorAll('.shopping-item')].map((el) => el.textContent);
    // 1日目のみ: 米0.5合 + 卵2個。
    expect(items.some((t) => t?.includes('米') && t.includes('0.5合'))).toBe(true);
  });

  it('対象の日を全部外すと「日を選んでください」を出す（食材あり誤誘導を防ぐ）', () => {
    const { container } = render(<ShoppingList plan={planWithIngredients()} />);
    const checks = container.querySelectorAll<HTMLInputElement>('.day-pick input[type="checkbox"]');
    checks.forEach((c) => fireEvent.click(c));
    expect(container.querySelectorAll('.shopping-item')).toHaveLength(0);
    expect(container.querySelector('.app-note')?.textContent).toContain('対象の日を1つ以上');
  });

  it('倍率を空欄にしても 1 として集計する（フォールバック）', () => {
    const { container } = render(<ShoppingList plan={planWithIngredients()} />);
    const scaleInput = container.querySelector('.field-scale input') as HTMLInputElement;
    fireEvent.change(scaleInput, { target: { value: '' } });
    const items = [...container.querySelectorAll('.shopping-item')].map((el) => el.textContent);
    // effectiveScale=1 のまま 米1.5合。
    expect(items.some((t) => t?.includes('米') && t.includes('1.5合'))).toBe(true);
  });

  it('未日付の日はピッカーで位置の通し番号("N日目")を出す（保存 label ではなく献立と一致）', () => {
    const plan: Plan = {
      version: 3,
      targetTier: 'basic',
      days: [
        { id: 'd1', label: '1日目', date: '2026-07-01', entries: [] },
        { id: 'u1', label: '任意ラベル', entries: [] }, // 日付なし → 配列2番目=位置2
      ],
    };
    const { container } = render(<ShoppingList plan={plan} />);
    const picks = [...container.querySelectorAll('.day-pick')].map((el) => el.textContent ?? '');
    expect(picks[1]).toContain('2日目'); // 位置2 の通し番号（DayEditor/exporters と一致）
    expect(picks[1]).not.toContain('任意ラベル'); // 保存 label は出さない
  });
});
