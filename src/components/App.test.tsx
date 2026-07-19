// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import App from './App';
import { createDay, PLAN_VERSION } from '../core';

// 保存失敗の通知は「入力が黙って失われる」唯一の防波堤なので、結線をここで固定する
//（savePlan 単体の戻り値は persistence.test.ts 側。ここは App が受けて出す/消す挙動）。
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

beforeEach(() => localStorage.clear());

/** 献立を1品入れて「失うものがある」状態にする（最初の食事セクションで追加フォームを開いて送信）。 */
function addOneDish(container: HTMLElement, dishName: string) {
  fireEvent.click(container.querySelector('.meal-add')!); // フォームは「＋ 料理を追加」で開く
  const form = container.querySelector('form')!;
  fireEvent.change(form.querySelector('.field-dish input')!, { target: { value: dishName } });
  fireEvent.submit(form);
}

/** localStorage の書き込みを失敗させる（容量超過・プライベートモード相当）。 */
function breakStorage() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('quota', 'QuotaExceededError');
  });
}

describe('App（起動時の初期日）', () => {
  it('初期日に今日の日付が入る（最初からカレンダーに載る）', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 19));
    const { container } = render(<App />);
    expect(container.querySelector<HTMLInputElement>('.day-date-input')?.value).toBe('2026-07-19');
    vi.useRealTimers();
  });
});

describe('App（保存失敗の通知）', () => {
  it('保存できていれば警告を出さない', () => {
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    expect(container.querySelector('.save-error')).toBeNull();
  });

  it('入力がある状態で保存に失敗したら警告を出す', () => {
    const { container } = render(<App />);
    breakStorage();
    addOneDish(container, 'ごはん');
    const alert = container.querySelector('.save-error');
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute('role')).toBe('alert'); // 読み上げにも乗せる
    expect(alert?.textContent).toContain('閉じると失われます');
  });

  it('入力が無ければ警告を出さない（初回訪問者にいきなりアラートを浴びせない）', () => {
    breakStorage();
    const { container } = render(<App />);
    // 保存自体は初期 plan の時点で失敗しているが、失うものが無いので黙っている。
    expect(container.querySelector('.save-error')).toBeNull();
  });

  it('アクティブが空でもアーカイブに記録があれば警告する（履歴しか無い人にこそ届かせる）', () => {
    // 最後の1日をアーカイブすると空の日が補充されるので、この状態は正常に起きる。
    const plan = {
      version: PLAN_VERSION,
      targetTier: 'basic' as const,
      days: [createDay('d1', { label: '2日目' })],
      archive: [
        {
          ...createDay('a1', { label: '1日目', date: '2026-07-01' }),
          entries: [{ id: 'x', category: 'shushoku' as const, sv: 1, dishName: 'ごはん' }],
        },
      ],
    };
    localStorage.setItem('komameshi:plan', JSON.stringify(plan));
    breakStorage();
    const { container } = render(<App />);
    // 描画直後の保存で失敗が確定する（アクティブは空だが archive に失うものがある）。
    expect(container.querySelector('.save-error')).not.toBeNull();
  });

  it('保存できるようになったら警告は消える', () => {
    const { container } = render(<App />);
    const setItem = breakStorage();
    addOneDish(container, 'ごはん');
    expect(container.querySelector('.save-error')).not.toBeNull();

    setItem.mockRestore();
    addOneDish(container, '味噌汁'); // 次の変更で保存が通る
    expect(container.querySelector('.save-error')).toBeNull();
  });
});
