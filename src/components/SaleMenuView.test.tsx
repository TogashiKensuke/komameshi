// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { createDay, createEntry, MAX_ARCHIVE, PLAN_VERSION } from '../core';
import type { Day, Plan } from '../core';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function recorded(id: string, date?: string): Day {
  const entry = createEntry(`${id}-e`, { category: 'shusai', sv: 1, dishName: '自分の納豆' });
  return { ...createDay(id, { label: id, date }), entries: [entry] };
}

const savedPlan = (): Plan => JSON.parse(localStorage.getItem('komameshi:plan')!);
const importButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'この献立を取り込む' });

const startInput = () => screen.getByLabelText<HTMLInputElement>('はじめる日');
const openTab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

function openWith(days: Day[] = [], archive: Day[] = []) {
  if (days.length + archive.length > 0) {
    localStorage.setItem(
      'komameshi:plan',
      JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days, archive }),
    );
  }
  render(<App />);
  openTab('特売から献立');
}

describe('特売から献立（#41）', () => {
  it('食材を選ぶと7日分が出て、取り込むと献立と買い物リストに入る', () => {
    const confirm = vi.spyOn(window, 'confirm');
    openWith();
    expect(screen.queryByRole('button', { name: 'この献立を取り込む' })).toBeNull();

    fireEvent.click(screen.getByLabelText('キャベツ'));
    expect(screen.getAllByRole('article')).toHaveLength(7);
    expect(screen.getByText(/量は目安です/)).toBeTruthy();
    fireEvent.click(importButton());

    expect(confirm).not.toHaveBeenCalled(); // 記録が無ければ確認は要らない
    expect(savedPlan().days).toHaveLength(7);
    expect(importButton().disabled).toBe(true); // 二度押しで重複させない
    openTab('買い物リスト');
    expect(screen.getByText('キャベツ')).toBeTruthy();
  });

  it('ほかのタブを見て戻っても、選択・はじめる日・取り込み済みの状態が残る', () => {
    openWith();
    fireEvent.click(screen.getByLabelText('キャベツ'));
    const start = startInput().value;
    fireEvent.click(importButton());
    openTab('献立');
    openTab('特売から献立');

    expect(screen.getByLabelText<HTMLInputElement>('キャベツ').checked).toBe(true);
    expect(startInput().value).toBe(start);
    expect(importButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('卵')); // 条件を変えれば取り込み直せる
    expect(importButton().disabled).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('記録があるときは確認し、断れば何も変えない', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    openWith([recorded('mine', '2026-07-01')]);
    fireEvent.click(screen.getByLabelText('キャベツ'));
    const before = savedPlan();
    fireEvent.click(importButton());

    const message = confirm.mock.calls[0][0];
    expect(message).toContain('7/1（水）');
    expect(message).toContain('別端末と同期されません');
    expect(message).toContain('日付が重なる日');
    expect(savedPlan()).toEqual(before);
    expect(screen.getByRole('status').textContent).toContain('取りやめました');
  });

  it('同意すると、記録済みの日はアーカイブに残る', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    openWith([recorded('mine', '2026-07-01')]);
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());

    expect(savedPlan().days).toHaveLength(7);
    expect(savedPlan().archive?.map((d) => d.id)).toEqual(['mine']);
  });

  it('アーカイブの古い記録が消えるときは取り込めない', () => {
    openWith([recorded('mine')], Array.from({ length: MAX_ARCHIVE }, (_, i) => recorded(`old${i}`)));
    fireEvent.click(screen.getByLabelText('キャベツ'));
    expect(importButton().disabled).toBe(true);
    expect(screen.getByText(/古い記録が消えてしまう/)).toBeTruthy();
  });

  it('断ったあとに別のタブへ移ると、取りやめの案内は消える', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    openWith([recorded('mine', '2026-07-01')]);
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());
    openTab('献立');
    openTab('特売から献立');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('取り込んだ初日をアーカイブすると、取り込み済みの扱いを解く', () => {
    openWith();
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());
    openTab('献立');
    // タブにも同じ名前のボタンがあるので、日カードの中から選ぶ。
    fireEvent.click(within(document.querySelector<HTMLElement>('.day-header')!).getByRole('button', { name: 'アーカイブ' }));
    openTab('特売から献立');
    expect(screen.queryByRole('status')).toBeNull();
    expect(importButton().disabled).toBe(false);
  });

  it('開いたまま翌週になったら、はじめる日を先週のままにしない', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 23));
    openWith();
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());
    expect(startInput().value).toBe('2026-12-23');

    vi.setSystemTime(new Date(2026, 11, 30));
    fireEvent(document, new Event('visibilitychange'));
    fireEvent.click(screen.getByLabelText('卵'));
    expect(startInput().value).toBe('2026-12-30');
  });

  it('過去の日付から取り込んでも、直後は取り込み済みのまま保ち、翌週は自動の日付に戻す', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 23));
    openWith();
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.change(startInput(), { target: { value: '2026-12-21' } });
    fireEvent.click(importButton());
    expect(startInput().value).toBe('2026-12-21');
    expect(importButton().disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('取り込みました');

    vi.setSystemTime(new Date(2026, 11, 30));
    fireEvent(document, new Event('visibilitychange')); // 開いたままの画面に戻ってきた
    expect(startInput().value).toBe('2026-12-30');
  });

  it('取りやめの案内は、食材を選び直して元に戻しても再び出さない', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    openWith([recorded('mine', '2026-07-01')]);
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());
    fireEvent.click(screen.getByLabelText('卵'));
    fireEvent.click(screen.getByLabelText('卵'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('取り込むとアーカイブが上限に届くときは、戻す前に1件削除が要ると伝える', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    openWith([recorded('mine')], Array.from({ length: MAX_ARCHIVE - 1 }, (_, i) => recorded(`old${i}`)));
    fireEvent.click(screen.getByLabelText('キャベツ'));
    fireEvent.click(importButton());
    expect(confirm.mock.calls[0][0]).toContain('1件削除');
  });
});
