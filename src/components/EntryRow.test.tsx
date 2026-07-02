// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { EntryRow } from './EntryRow';
import type { Entry } from '../core';

afterEach(cleanup);

function entry(recipeUrl?: string): Entry {
  return { id: 'e1', category: 'shusai', sv: 2, dishName: '生姜焼き', recipeUrl };
}

describe('EntryRow レシピURL（#14）', () => {
  it('URL 入力で updateEntry(recipeUrl) を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={dispatch} />);
    const input = container.querySelector<HTMLInputElement>('.entry-recipe-input')!;
    fireEvent.change(input, { target: { value: 'https://ex.com/r' } });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'updateEntry',
      dayId: 'd1',
      entryId: 'e1',
      patch: { recipeUrl: 'https://ex.com/r' },
    });
  });

  it('http/https の recipeUrl はリンク表示、危険/不正なURLはリンクにしない', () => {
    const { container: ok } = render(<EntryRow dayId="d1" entry={entry('https://ex.com/r')} dispatch={vi.fn()} />);
    const link = ok.querySelector<HTMLAnchorElement>('.entry-recipe-link');
    expect(link?.getAttribute('href')).toBe('https://ex.com/r');
    expect(link?.getAttribute('rel')).toContain('noopener');

    const { container: bad } = render(<EntryRow dayId="d1" entry={entry('javascript:alert(1)')} dispatch={vi.fn()} />);
    expect(bad.querySelector('.entry-recipe-link')).toBeNull();
  });
});
