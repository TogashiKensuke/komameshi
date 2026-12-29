// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { SyncView } from './SyncView';
import type { Plan } from '../core';

const localPlan: Plan = {
  version: 3,
  targetTier: 'basic',
  days: [{ id: 'd1', label: '1日目', date: '2026-07-01', entries: [] }],
};
const remotePlan: Plan = {
  version: 3,
  targetTier: 'high',
  days: [{ id: 'r1', label: '1日目', date: '2026-07-09', entries: [] }],
};
// 実データ入り（confirm が発火する条件）。
const planWithContent: Plan = {
  version: 3,
  targetTier: 'basic',
  days: [{ id: 'd1', label: '1日目', date: '2026-07-01', entries: [{ id: 'e1', category: 'shushoku', sv: 1, dishName: 'ごはん' }] }],
};
const CODE = 'ABCD234567';

function envelopeFetch() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ plan: remotePlan, updatedAt: 1 }),
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function typeExistingCode(container: HTMLElement, value: string) {
  fireEvent.change(container.querySelector('.sync-existing input') as HTMLInputElement, {
    target: { value },
  });
}

describe('SyncView', () => {
  it('既存コードを入力して取り込むと replacePlan を dispatch する', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ plan: remotePlan, updatedAt: 123 }),
      }),
    );
    const dispatch = vi.fn();
    const { container, getByText } = render(<SyncView plan={localPlan} dispatch={dispatch} canSave onBusyChange={vi.fn()} />);
    typeExistingCode(container, CODE);
    fireEvent.click(getByText('このコードを使う'));
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({ type: 'replacePlan', plan: remotePlan }),
    );
  });

  it('不正なコードはエラーを出し、通信しない', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const dispatch = vi.fn();
    const { container, getByText } = render(<SyncView plan={localPlan} dispatch={dispatch} canSave onBusyChange={vi.fn()} />);
    typeExistingCode(container, 'ab');
    fireEvent.click(getByText('このコードを使う'));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector('.sync-status.is-error')).not.toBeNull();
  });

  it('通信失敗（オフライン等）は日本語のエラーを出す', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const dispatch = vi.fn();
    const { container, getByText } = render(<SyncView plan={localPlan} dispatch={dispatch} canSave onBusyChange={vi.fn()} />);
    typeExistingCode(container, CODE);
    fireEvent.click(getByText('このコードを使う'));
    await waitFor(() => {
      const err = container.querySelector('.sync-status.is-error');
      expect(err?.textContent).toContain('通信に失敗しました');
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('実データがあるとき取り込み確認をキャンセルすると置き換えない', async () => {
    vi.stubGlobal('confirm', () => false);
    vi.stubGlobal('fetch', envelopeFetch());
    const dispatch = vi.fn();
    const { container, getByText } = render(<SyncView plan={planWithContent} dispatch={dispatch} canSave onBusyChange={vi.fn()} />);
    typeExistingCode(container, CODE);
    fireEvent.click(getByText('このコードを使う'));
    await waitFor(() =>
      expect(container.querySelector('.sync-status')?.textContent).toContain('キャンセル'),
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('ダウンロード承認で置き換え、「元に戻す」で戻せる', async () => {
    localStorage.setItem('komameshi:sync-code', CODE);
    vi.stubGlobal('confirm', () => true);
    vi.stubGlobal('fetch', envelopeFetch());
    const dispatch = vi.fn();
    const { getByText } = render(<SyncView plan={planWithContent} dispatch={dispatch} canSave onBusyChange={vi.fn()} />);
    fireEvent.click(getByText('ダウンロード（取り込む）'));
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({ type: 'replacePlan', plan: remotePlan }),
    );
    const undoBtn = await waitFor(() => getByText('取り込みを元に戻す'));
    dispatch.mockClear();
    fireEvent.click(undoBtn);
    expect(dispatch).toHaveBeenCalledWith({ type: 'replacePlan', plan: planWithContent });
  });

  it('「サーバのデータを削除」で DELETE を投げる', async () => {
    localStorage.setItem('komameshi:sync-code', CODE);
    vi.stubGlobal('confirm', () => true);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    const { getByText } = render(<SyncView plan={planWithContent} dispatch={vi.fn()} canSave onBusyChange={vi.fn()} />);
    fireEvent.click(getByText('サーバのデータを削除'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('端末に保存できない間は「このコードを使う」を押せない（#56）', () => {
    const { getByText } = render(<SyncView plan={localPlan} dispatch={vi.fn()} canSave={false} onBusyChange={vi.fn()} />);
    expect((getByText('このコードを使う') as HTMLButtonElement).disabled).toBe(true);
  });

  it('端末に保存できない間のアップロードは、承諾があるまでサーバを上書きしない（#56）', async () => {
    localStorage.setItem('komameshi:sync-code', CODE);
    const fetchMock = envelopeFetch();
    const confirmMock = vi.fn().mockReturnValue(false);
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', confirmMock);
    const { getByText } = render(<SyncView plan={localPlan} dispatch={vi.fn()} canSave={false} onBusyChange={vi.fn()} />);
    fireEvent.click(getByText('アップロード（保存）'));
    expect(confirmMock).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();

    confirmMock.mockReturnValue(true);
    fireEvent.click(getByText('アップロード（保存）'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[0][1].body).toContain('"d1"');
  });

  it('控えが無いふだんのアップロードは、画面の献立が空でも確認を挟まない（#60）', async () => {
    localStorage.setItem('komameshi:sync-code', CODE);
    const fetchMock = envelopeFetch();
    const confirmMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', confirmMock);
    const { getByText } = render(<SyncView plan={localPlan} dispatch={vi.fn()} canSave onBusyChange={vi.fn()} />);
    fireEvent.click(getByText('アップロード（保存）'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(confirmMock).not.toHaveBeenCalled();
  });

  // 印の付いたボタンは薄くしない（app.css）。通信と関係なく押せないボタンには付けず、薄いままにする（#87）。
  it.each([
    { canSave: true, unmarked: [] },
    { canSave: false, unmarked: ['ダウンロード（取り込む）', '取り込みを元に戻す'] },
  ])('通信中のボタンに処理中の印を付ける（canSave: $canSave）', ({ canSave, unmarked }) => {
    localStorage.setItem('komameshi:sync-code', CODE);
    localStorage.setItem('komameshi:plan-backup', JSON.stringify(localPlan));
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));
    vi.stubGlobal('confirm', () => true);
    const { container, getByText } = render(
      <SyncView plan={localPlan} dispatch={vi.fn()} canSave={canSave} onBusyChange={vi.fn()} />,
    );
    expect(container.querySelector("[data-busy='true']")).toBeNull();

    fireEvent.click(getByText('アップロード（保存）'));
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('.sync-actions button')];
    expect(buttons).toHaveLength(5);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    expect(
      buttons.filter((button) => button.dataset.busy !== 'true').map((button) => button.textContent),
    ).toEqual(unmarked);
  });
});
