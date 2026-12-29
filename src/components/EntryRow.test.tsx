// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { EntryRow } from './EntryRow';
import type { Entry } from '../core';

afterEach(cleanup);

function entry(recipeUrl?: string): Entry {
  return { id: 'e1', category: 'shusai', sv: 2, dishName: '生姜焼き', recipeUrl };
}

// 既定は折りたたみなので、編集フォームを触るテストはまず要約をクリックして開く。
function expand(container: HTMLElement) {
  fireEvent.click(container.querySelector('.entry-summary')!);
}

describe('EntryRow 折りたたみ/編集', () => {
  it('既定は折りたたみ（区分チップ＋料理名＋SV）で編集フォームは出さない。クリックで開く', () => {
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={vi.fn()} onBeforeRemove={vi.fn()} />);
    expect(container.querySelector('.entry-summary')).not.toBeNull();
    expect(container.querySelector('.cat-chip')?.textContent).toContain('主菜'); // shusai
    expect(container.querySelector('.entry-summary-dish')?.textContent).toBe('生姜焼き');
    expect(container.querySelector('.entry-cat')).toBeNull(); // 編集フォームの区分select は未表示
    expand(container);
    expect(container.querySelector('.entry-cat')).not.toBeNull(); // 開くと編集フォームが出る
  });

  it('「閉じる」で再び折りたたみに戻る（トグル往復）', () => {
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={vi.fn()} onBeforeRemove={vi.fn()} />);
    expand(container);
    expect(container.querySelector('.entry-cat')).not.toBeNull();
    const close = [...container.querySelectorAll('button')].find((b) => b.textContent === '閉じる')!;
    fireEvent.click(close);
    expect(container.querySelector('.entry-cat')).toBeNull(); // 折りたたみに戻る
    expect(container.querySelector('.entry-summary')).not.toBeNull();
  });

  it('削除は編集を開いた中だけにあり removeEntry を dispatch する（折りたたみ行には出さない）', () => {
    const dispatch = vi.fn();
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={dispatch} onBeforeRemove={vi.fn()} />);
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === '削除')).toBe(false);
    expand(container);
    const del = [...container.querySelectorAll('button')].find((b) => b.textContent === '削除')!;
    fireEvent.click(del);
    expect(dispatch).toHaveBeenCalledWith({ type: 'removeEntry', dayId: 'd1', entryId: 'e1' });
  });
});

describe('EntryRow レシピURL（#14）', () => {
  it('URL 入力で updateEntry(recipeUrl) を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={dispatch} onBeforeRemove={vi.fn()} />);
    expand(container);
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
    const { container: ok } = render(<EntryRow dayId="d1" entry={entry('https://ex.com/r')} dispatch={vi.fn()} onBeforeRemove={vi.fn()} />);
    expand(ok);
    const link = ok.querySelector<HTMLAnchorElement>('.entry-recipe-link');
    expect(link?.getAttribute('href')).toBe('https://ex.com/r');
    expect(link?.getAttribute('rel')).toContain('noopener');

    const { container: bad } = render(<EntryRow dayId="d1" entry={entry('javascript:alert(1)')} dispatch={vi.fn()} onBeforeRemove={vi.fn()} />);
    expand(bad);
    expect(bad.querySelector('.entry-recipe-link')).toBeNull();
  });
});

describe('EntryRow 食事の付け替え', () => {
  it('食事を選び直すと meal を更新し、「その他」は未指定に戻す', () => {
    const dispatch = vi.fn();
    const { container } = render(<EntryRow dayId="d1" entry={entry()} dispatch={dispatch} onBeforeRemove={vi.fn()} />);
    expand(container);
    const select = container.querySelector('select[aria-label="食事"]')!;
    fireEvent.change(select, { target: { value: 'dinner' } });
    expect(dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'updateEntry', entryId: 'e1', patch: { meal: 'dinner' } }),
    );
    fireEvent.change(select, { target: { value: '' } });
    expect(dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'updateEntry', patch: { meal: undefined } }),
    );
  });
});
