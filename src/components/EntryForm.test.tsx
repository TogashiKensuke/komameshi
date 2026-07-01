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
    fireEvent.change(container.querySelector('input[type="text"]') as HTMLInputElement, {
      target: { value: 'ごはん' },
    });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(onAdd).toHaveBeenCalledWith({
      category: 'shushoku',
      sv: 1.5,
      dishName: 'ごはん',
      meal: 'dinner',
    });
  });
});
