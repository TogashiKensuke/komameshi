// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { IngredientEditor } from './IngredientEditor';
import type { Entry } from '../core';

afterEach(cleanup);

const entry: Entry = { id: 'e1', category: 'shusai', sv: 3, dishName: '生姜焼き', ingredients: [] };

/** 折りたたみを開いてフォームを出す。 */
function openForm(container: HTMLElement) {
  fireEvent.click(container.querySelector('.ingredient-toggle') as HTMLElement);
}

describe('IngredientEditor', () => {
  it('折りたたみを開いて食材を追加できる', () => {
    const dispatch = vi.fn();
    const { container } = render(<IngredientEditor dayId="d1" entry={entry} dispatch={dispatch} />);
    openForm(container);
    fireEvent.change(container.querySelector('.ingredient-name') as HTMLInputElement, { target: { value: '豚肉' } });
    fireEvent.change(container.querySelector('.ingredient-amount') as HTMLInputElement, { target: { value: '200' } });
    fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, { target: { value: 'g' } });
    fireEvent.submit(container.querySelector('.ingredient-form') as HTMLFormElement);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'addIngredient',
      dayId: 'd1',
      entryId: 'e1',
      name: '豚肉',
      amount: 200,
      unit: 'g',
    });
  });

  it('正規化で 0 になる極小量は追加しない（0.0004→0）', () => {
    const dispatch = vi.fn();
    const { container } = render(<IngredientEditor dayId="d1" entry={entry} dispatch={dispatch} />);
    openForm(container);
    fireEvent.change(container.querySelector('.ingredient-name') as HTMLInputElement, { target: { value: '塩' } });
    fireEvent.change(container.querySelector('.ingredient-amount') as HTMLInputElement, { target: { value: '0.0004' } });
    fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, { target: { value: 'g' } });
    fireEvent.submit(container.querySelector('.ingredient-form') as HTMLFormElement);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('食材名が空なら追加しない', () => {
    const dispatch = vi.fn();
    const { container } = render(<IngredientEditor dayId="d1" entry={entry} dispatch={dispatch} />);
    openForm(container);
    fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, { target: { value: 'g' } });
    fireEvent.submit(container.querySelector('.ingredient-form') as HTMLFormElement);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
