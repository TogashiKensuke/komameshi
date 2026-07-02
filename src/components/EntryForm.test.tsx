// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { EntryForm } from './EntryForm';

afterEach(cleanup);

describe('EntryForm', () => {
  it('料理名が空なら追加しない', () => {
    const onAdd = vi.fn();
    const { container } = render(<EntryForm onAdd={onAdd} />);
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('送信時に SV を 0.5 刻みへ正規化し、所属セクションの meal を付けて渡す', () => {
    const onAdd = vi.fn();
    // meal はセクション（所属）から prop で受ける。
    const { container } = render(<EntryForm meal="dinner" onAdd={onAdd} />);
    // 料理名入力は list 属性のため role=combobox。type で確実に引く。
    fireEvent.change(container.querySelector('input[type="number"]') as HTMLInputElement, {
      target: { value: '1.3' },
    });
    fireEvent.change(container.querySelector('.field-dish input') as HTMLInputElement, {
      target: { value: 'ごはん' },
    });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(onAdd).toHaveBeenCalledWith({
      category: 'shushoku',
      sv: 1.5,
      dishName: 'ごはん',
      meal: 'dinner',
      recipeUrl: undefined,
    });
  });

  it('レシピURL を追加時に入力でき、trim して draft に含める（空なら undefined）', () => {
    const onAdd = vi.fn();
    const { container } = render(<EntryForm meal="lunch" onAdd={onAdd} />);
    fireEvent.change(container.querySelector('.field-dish input') as HTMLInputElement, {
      target: { value: 'カレー' },
    });
    fireEvent.change(container.querySelector('.field-recipe input') as HTMLInputElement, {
      target: { value: '  https://ex.com/r  ' },
    });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ dishName: 'カレー', recipeUrl: 'https://ex.com/r' }),
    );
  });

  it('食材を追加時に入れられ、draft の ingredients に含める', () => {
    const onAdd = vi.fn();
    const { container } = render(<EntryForm meal="dinner" onAdd={onAdd} />);
    fireEvent.change(container.querySelector('.field-dish input') as HTMLInputElement, {
      target: { value: '生姜焼き' },
    });
    // 食材パネルを開いて1件追加してから料理を登録する。
    fireEvent.click(container.querySelector('.ingredient-toggle') as HTMLElement);
    fireEvent.change(container.querySelector('.ingredient-name') as HTMLInputElement, {
      target: { value: '豚肉' },
    });
    fireEvent.change(container.querySelector('.ingredient-amount') as HTMLInputElement, {
      target: { value: '200' },
    });
    fireEvent.change(container.querySelector('.ingredient-unit') as HTMLInputElement, {
      target: { value: 'g' },
    });
    fireEvent.click(container.querySelector('.ingredient-add-btn') as HTMLElement);
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        dishName: '生姜焼き',
        ingredients: [{ name: '豚肉', amount: 200, unit: 'g' }],
      }),
    );
  });

  it('料理を登録すると食材パネルが畳んだ状態に戻る（保留入力を次の料理へ持ち越さない）', () => {
    const { container } = render(<EntryForm meal="dinner" onAdd={vi.fn()} />);
    fireEvent.click(container.querySelector('.ingredient-toggle') as HTMLElement); // パネルを開く
    expect(container.querySelector('.ingredient-toggle')).toBeNull(); // 開いている間はトグルが消える
    fireEvent.change(container.querySelector('.field-dish input') as HTMLInputElement, {
      target: { value: 'ごはん' },
    });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(container.querySelector('.ingredient-toggle')).not.toBeNull(); // remount で畳んだ状態へ復帰
  });
});
