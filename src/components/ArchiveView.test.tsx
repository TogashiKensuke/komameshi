// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ArchiveView } from './ArchiveView';
import { createEmptyPlan, createDay, MAX_DAYS } from '../core';
import type { Plan } from '../core';

afterEach(cleanup);

function planWithArchive(archiveCount: number, activeCount = 1): Plan {
  return {
    ...createEmptyPlan('basic'),
    days: Array.from({ length: activeCount }, (_, i) => createDay(`d${i}`, { label: `${i + 1}日目` })),
    archive: Array.from({ length: archiveCount }, (_, i) => createDay(`a${i}`, { label: `古い${i}` })),
  };
}

describe('ArchiveView（#13）', () => {
  it('空なら案内文を出す', () => {
    const { container } = render(<ArchiveView plan={createEmptyPlan('basic')} dispatch={vi.fn()} />);
    expect(container.querySelectorAll('.archive-item')).toHaveLength(0);
    expect(container.querySelector('.app-note')?.textContent).toContain('アーカイブした日はまだ');
  });

  it('新しい順で並べ、復元/完全削除を dispatch する', () => {
    const dispatch = vi.fn();
    const { container } = render(<ArchiveView plan={planWithArchive(2)} dispatch={dispatch} />);
    const items = container.querySelectorAll('.archive-item');
    expect(items).toHaveLength(2);
    // 末尾が新しい → 先頭表示は a1（新しい順）。
    expect(items[0].querySelector('.archive-day-label')?.textContent).toBe('古い1');

    fireEvent.click(items[0].querySelector('.btn-quiet')!);
    expect(dispatch).toHaveBeenCalledWith({ type: 'restoreDay', dayId: 'a1' });

    // 完全削除は confirm を通す（承諾した時だけ dispatch）。
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(items[0].querySelector('.btn-danger')!);
    expect(dispatch).toHaveBeenCalledWith({ type: 'deleteArchivedDay', dayId: 'a1' });
  });

  it('完全削除は confirm を拒否すると dispatch しない', () => {
    const dispatch = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<ArchiveView plan={planWithArchive(1)} dispatch={dispatch} />);
    fireEvent.click(container.querySelector('.archive-item .btn-danger')!);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('アクティブが上限のとき復元ボタンは無効', () => {
    const { container } = render(<ArchiveView plan={planWithArchive(1, MAX_DAYS)} dispatch={vi.fn()} />);
    const restore = container.querySelector<HTMLButtonElement>('.archive-item .btn-quiet');
    expect(restore?.disabled).toBe(true);
  });
});
