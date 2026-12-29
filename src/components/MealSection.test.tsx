// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MealSection } from './MealSection';
import type { Entry } from '../core';

afterEach(cleanup);

const entries: Entry[] = [
  { id: 'e1', category: 'shushoku', sv: 2, dishName: 'ごはん', meal: 'breakfast' },
  { id: 'e2', category: 'fukusai', sv: 1, dishName: 'サラダ', meal: 'breakfast' },
];

// 削除と「元に戻す」は App.undo.test.tsx で画面ごと確かめる。
const noRemoval = { removedEntry: null, onBeforeRemoveEntry: vi.fn(), onUndoRemove: vi.fn() };

describe('MealSection', () => {
  it('SV小計を見出しに出す（主食2、副菜1）', () => {
    const { container } = render(
      <MealSection dayId="d1" meal="breakfast" entries={entries} dispatch={vi.fn()} {...noRemoval} />,
    );
    expect(container.querySelector('.meal-subtotal')?.textContent).toBe('主食2、副菜1');
  });

  it('＋追加はセクションの meal で addEntry を dispatch する（誤入力しない）', () => {
    const dispatch = vi.fn();
    const { container, getByText } = render(
      <MealSection dayId="d1" meal="dinner" entries={[]} dispatch={dispatch} {...noRemoval} />,
    );
    fireEvent.click(getByText('＋ 料理を追加'));
    fireEvent.change(container.querySelector('input[type="text"]') as HTMLInputElement, {
      target: { value: '焼き魚' },
    });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'addEntry', dayId: 'd1', meal: 'dinner', dishName: '焼き魚' }),
    );
  });

  it('「その他」は追加ボタンを出さない（追加は朝/昼/夜から）', () => {
    const { queryByText } = render(
      <MealSection dayId="d1" meal={undefined} entries={entries} dispatch={vi.fn()} {...noRemoval} />,
    );
    expect(queryByText('＋ 料理を追加')).toBeNull();
  });
});
