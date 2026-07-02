// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { IngredientListEditor } from './IngredientListEditor';
import type { Ingredient } from '../core';

afterEach(cleanup);

function openAndFill(container: HTMLElement) {
  fireEvent.click(container.querySelector('.ingredient-toggle') as HTMLElement);
  fireEvent.change(container.querySelector('.ingredient-name') as HTMLInputElement, { target: { value: '豚肉' } });
  fireEvent.change(container.querySelector('.ingredient-amount') as HTMLInputElement, { target: { value: '200' } });
  fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, { target: { value: 'g' } });
}

describe('IngredientListEditor（制御コンポーネント）', () => {
  it('入力欄の Enter で onAdd を呼ぶ（追加ボタンを押さなくても）', () => {
    const onAdd = vi.fn();
    const { container } = render(<IngredientListEditor ingredients={[]} onAdd={onAdd} onRemove={vi.fn()} />);
    openAndFill(container);
    fireEvent.keyDown(container.querySelector('.ingredient-name') as HTMLElement, { key: 'Enter' });
    expect(onAdd).toHaveBeenCalledWith({ name: '豚肉', amount: 200, unit: 'g' });
  });

  it('IME 変換確定の Enter（keyCode 229）では onAdd を呼ばない（日本語の誤追加防止）', () => {
    const onAdd = vi.fn();
    const { container } = render(<IngredientListEditor ingredients={[]} onAdd={onAdd} onRemove={vi.fn()} />);
    openAndFill(container);
    fireEvent.keyDown(container.querySelector('.ingredient-name') as HTMLElement, {
      key: 'Enter',
      keyCode: 229,
    });
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('× で onRemove(index) を呼ぶ', () => {
    const onRemove = vi.fn();
    const ingredients: Ingredient[] = [
      { name: '米', amount: 1, unit: '合' },
      { name: '卵', amount: 2, unit: '個' },
    ];
    const { container } = render(
      <IngredientListEditor ingredients={ingredients} onAdd={vi.fn()} onRemove={onRemove} />,
    );
    fireEvent.click(container.querySelectorAll('.ingredient-item .btn-x')[1] as HTMLElement);
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('食材名が空なら追加しない', () => {
    const onAdd = vi.fn();
    const { container } = render(<IngredientListEditor ingredients={[]} onAdd={onAdd} onRemove={vi.fn()} />);
    fireEvent.click(container.querySelector('.ingredient-toggle') as HTMLElement);
    fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, { target: { value: 'g' } });
    fireEvent.click(container.querySelector('.ingredient-add-btn') as HTMLElement);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
