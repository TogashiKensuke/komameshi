// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DishSuggestions } from './DishSuggestions';
import type { Day } from '../core';
import { PAGES } from '../lib/nav';

afterEach(cleanup);

function day(entries: Day['entries']): Day {
  return { id: 'd', label: '1日目', entries };
}

// 基本形で副菜だけ 3 つ（不足・あと2つ）、他は適量。
const SHORT_OF_FUKUSAI = day([
  { id: '1', category: 'shushoku', sv: 6, dishName: 'ごはん' },
  { id: '2', category: 'fukusai', sv: 3, dishName: 'サラダ' },
  { id: '3', category: 'shusai', sv: 4, dishName: '焼き魚' },
  { id: '4', category: 'milk', sv: 2, dishName: '牛乳' },
  { id: '5', category: 'fruit', sv: 2, dishName: 'みかん' },
]);

describe('DishSuggestions（あと一品の提案 #30）', () => {
  it('料理の無い日は何も出さない（全区分の候補が並ぶだけになるため）', () => {
    const { container } = render(<DishSuggestions day={day([])} tier="basic" onAdd={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('不足が無ければ何も出さない', () => {
    const balanced = day([
      ...SHORT_OF_FUKUSAI.entries,
      { id: '6', category: 'fukusai', sv: 2, dishName: '煮物' },
    ]);
    const { container } = render(<DishSuggestions day={balanced} tier="basic" onAdd={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('不足の区分だけに候補を出し、押すとその料理を渡す', () => {
    const onAdd = vi.fn();
    const { container } = render(<DishSuggestions day={SHORT_OF_FUKUSAI} tier="basic" onAdd={onAdd} />);
    const labels = [...container.querySelectorAll('.suggest-label')].map((el) => el.textContent);
    expect(labels).toEqual(['副菜あと2つ']);
    fireEvent.click(screen.getByRole('button', { name: /野菜の煮物/ }));
    expect(onAdd).toHaveBeenCalledWith({ category: 'fukusai', sv: 2, dishName: '野菜の煮物' });
  });

  it('副菜の不足には副菜を増やす記事へのリンクを添える', () => {
    render(<DishSuggestions day={SHORT_OF_FUKUSAI} tier="basic" onAdd={() => {}} />);
    const link = screen.getByRole('link', { name: /ヒント/ });
    expect(link.getAttribute('href')).toBe(PAGES.sideDishes.href);
  });

  it('不足の区分が多くても、不足の大きい2区分だけを出す（記録の途中で候補が並びすぎないように）', () => {
    // ごはんだけ記録した日: 副菜5・主菜3・牛乳2・果物2 が不足 → 副菜と主菜
    const { container } = render(
      <DishSuggestions
        day={day([{ id: '1', category: 'shushoku', sv: 6, dishName: 'ごはん' }])}
        tier="basic"
        onAdd={() => {}}
      />,
    );
    const labels = [...container.querySelectorAll('.suggest-label')].map((el) => el.textContent);
    expect(labels).toEqual(['副菜あと5つ', '主菜あと3つ']);
  });
});
