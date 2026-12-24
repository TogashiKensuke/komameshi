// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ArchiveView } from './ArchiveView';
import { createEmptyPlan, createDay, MAX_DAYS } from '../core';
import { downloadCsv, downloadJson } from '../lib/download';
import type { Plan } from '../core';

// 書き出しは「消える前の唯一の控え」なので、押した結果どの関数へ何を渡すかまで固定する。
vi.mock('../lib/download', () => ({ downloadCsv: vi.fn(), downloadJson: vi.fn() }));
vi.mock('../lib/clock', () => ({ todayIso: () => '2026-07-19' }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks(); // restoreAllMocks は vi.mock 内の vi.fn() の履歴を消さないので、両方要る
  vi.restoreAllMocks();
});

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

  it('書き出し（CSV）を出し、中身があれば押せる（消える前の控え手段）', () => {
    const { container } = render(<ArchiveView plan={planWithArchive(1)} dispatch={vi.fn()} />);
    const exportBtn = container.querySelector<HTMLButtonElement>('.export-actions .btn-quiet');
    expect(container.querySelector('.export-title')?.textContent).toContain('アーカイブを書き出し');
    // 退避した日に料理が無ければ書き出す中身も無いので押せない。
    expect(exportBtn?.disabled).toBe(true);
  });

  it('料理のあるアーカイブは CSV / JSON の2形式で書き出せる', () => {
    const plan = planWithArchive(0);
    plan.archive = [
      {
        ...createDay('a0', { label: '先週', date: '2026-06-30' }),
        entries: [{ id: 'x', category: 'shushoku' as const, sv: 1, dishName: 'ごはん' }],
      },
    ];
    const { container } = render(<ArchiveView plan={plan} dispatch={vi.fn()} />);
    const [csv, json] = container.querySelectorAll<HTMLButtonElement>('.export-actions .btn-quiet');
    expect(csv.disabled).toBe(false);
    expect(json.disabled).toBe(false);

    fireEvent.click(csv);
    expect(downloadCsv).toHaveBeenCalledWith(
      'komameshi-archive-2026-07-19.csv', // 控えは複数回取るのでファイル名に日付を入れる
      expect.arrayContaining([expect.arrayContaining(['2026-06-30', 'その他', '主食', 'ごはん', '1', ''])]),
    );

    fireEvent.click(json);
    const [filename, snapshot] = vi.mocked(downloadJson).mock.calls[0];
    expect(filename).toBe('komameshi-archive-2026-07-19.json');
    // JSON は plan 形式（＝将来そのまま取り込める形）で、アクティブは含まない。
    expect(snapshot).toMatchObject({ days: [], archive: [{ id: 'a0' }] });
  });

  it('アクティブが上限のとき復元ボタンは無効', () => {
    const { container } = render(<ArchiveView plan={planWithArchive(1, MAX_DAYS)} dispatch={vi.fn()} />);
    const restore = container.querySelector<HTMLButtonElement>('.archive-item .btn-quiet');
    expect(restore?.disabled).toBe(true);
  });
});
