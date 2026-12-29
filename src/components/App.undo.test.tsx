// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import App from './App';
import { addOneDish } from './App.test-support';
import { createDay, PLAN_VERSION } from '../core';
import type { Entry, Plan } from '../core';

const PLAN_KEY = 'komameshi:plan';

const pork: Entry = {
  id: 'pork',
  meal: 'dinner',
  category: 'shusai',
  sv: 3,
  dishName: '生姜焼き',
  recipeUrl: 'https://ex.com/r',
  ingredients: [{ name: '豚肉', amount: 200, unit: 'g' }],
};
const rice: Entry = { id: 'rice', meal: 'dinner', category: 'shushoku', sv: 1.5, dishName: 'ごはん' };
const salad: Entry = { id: 'salad', meal: 'dinner', category: 'fukusai', sv: 1, dishName: 'サラダ' };
const apple: Entry = { id: 'apple', category: 'fruit', sv: 1, dishName: 'りんご' }; // 食事なし（その他）

/** 1日目は空、2日目に料理がある献立。 */
const planWith = (...entries: Entry[]): Plan => ({
  version: PLAN_VERSION,
  targetTier: 'basic',
  days: [
    createDay('d1', { label: '1日目', date: '2026-07-01' }),
    { ...createDay('d2', { label: '2日目', date: '2026-07-02' }), entries },
  ],
});

const savedPlan = (): Plan => JSON.parse(localStorage.getItem(PLAN_KEY)!);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp(plan: Plan) {
  localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
  const app = render(<App />);
  const section = (heading: string) => {
    const day2 = app.container.querySelectorAll<HTMLElement>('.day')[1];
    return [...day2.querySelectorAll<HTMLElement>('.meal-section')].find(
      (el) => el.querySelector('.meal-heading')?.textContent === heading,
    );
  };
  const remove = (dishName: string) => {
    fireEvent.click(app.getByLabelText(new RegExp(`^${dishName}（.*を編集$`)));
    fireEvent.click(app.getByLabelText(`${dishName} を削除`));
  };
  const press = (label: string) => fireEvent.click(app.getByText(label, { selector: 'button' }));
  const undo = () => press('元に戻す');
  return { ...app, section, remove, press, undo };
}

describe('App（料理の削除を元に戻す・#86）', () => {
  it('消した直後に知らせと「元に戻す」が出て、食材とレシピ URL ごと元の日・食事・位置に戻り、保存される', () => {
    const plan = planWith(rice, pork, salad);
    const app = openApp(plan);
    app.remove('生姜焼き');
    expect(savedPlan().days[1].entries).toEqual([rice, salad]);
    const status = within(app.section('夕食')!).getByRole('status');
    expect(status.textContent).toBe('生姜焼きを削除しました');

    app.undo();
    expect(savedPlan().days).toEqual(plan.days);
    expect(app.section('夕食')!.textContent).toContain('生姜焼き');
    expect(app.queryByText('元に戻す')).toBeNull();
    expect(status.textContent).toBe('');

    // 読み込み直しても、消えも二重にもならない。
    app.unmount();
    render(<App />);
    expect(savedPlan().days).toEqual(plan.days);
  });

  it('知らせを出したまま別の料理を足しても、足した料理は残り、消した料理だけが元の位置に戻る', () => {
    const app = openApp(planWith(rice, pork));
    app.remove('ごはん');
    addOneDish(app.section('夕食')!, '冷奴');
    app.undo();
    expect(savedPlan().days[1].entries.map((e) => e.dishName)).toEqual(['ごはん', '生姜焼き', '冷奴']);
  });

  it('続けて消した料理は、食事ごとに最後に消したものから1品ずつ、全部戻せる', () => {
    const bread: Entry = { ...rice, id: 'bread', meal: 'breakfast', dishName: 'パン' };
    const plan = planWith(bread, rice, pork, salad);
    const app = openApp(plan);
    app.remove('ごはん');
    app.remove('サラダ');
    app.remove('パン');
    const undoIn = (heading: string) => fireEvent.click(within(app.section(heading)!).getByText('元に戻す'));
    const dinner = () => savedPlan().days[1].entries.filter((e) => e.meal === 'dinner');
    undoIn('夕食');
    expect(dinner()).toEqual([pork, salad]);
    undoIn('夕食');
    expect(dinner()).toEqual([rice, pork, salad]);
    undoIn('朝食');
    expect(savedPlan().days[1].entries).toHaveLength(4);
    expect(app.queryByText('元に戻す')).toBeNull();
  });

  it('消した後のフォーカスは次の料理へ、次が無ければ「料理を追加」へ、戻した後は戻した料理へ移る', () => {
    const app = openApp(planWith(rice, pork));
    app.remove('ごはん');
    expect(document.activeElement?.getAttribute('aria-label')).toContain('生姜焼き');
    app.undo();
    expect(document.activeElement?.getAttribute('aria-label')).toContain('ごはん');
    app.remove('生姜焼き');
    expect(document.activeElement).toBe(within(app.section('夕食')!).getByText('＋ 料理を追加'));
  });

  it('「その他」の最後の1品を消しても欄が残り、フォーカスは「元に戻す」へ移って、戻せる', () => {
    const app = openApp(planWith(apple));
    app.remove('りんご');
    expect(document.activeElement).toBe(within(app.section('その他')!).getByText('元に戻す'));
    app.undo();
    expect(savedPlan().days[1].entries).toEqual([apple]);
    expect(document.activeElement?.getAttribute('aria-label')).toContain('りんご');
  });

  it('別の画面へ移って戻ると「元に戻す」は消え、献立は消した後のまま変わらない', () => {
    const app = openApp(planWith(rice, pork));
    app.remove('生姜焼き');
    expect(app.queryByText('元に戻す')).not.toBeNull();
    app.press('買い物リスト');
    app.press('献立');
    expect(app.section('夕食')!.textContent).toContain('ごはん');
    expect(app.queryByText('元に戻す')).toBeNull();
    expect(savedPlan().days[1].entries).toEqual([rice]);
  });

  describe('同期の通信中に消したとき', () => {
    /** 取り込みを始めて献立へ戻り、生姜焼きを消してから、サーバの献立（server）を届ける。 */
    async function removeWhilePulling(server: Plan) {
      localStorage.setItem('komameshi:sync-code', 'ABCD234567');
      let respond!: (response: unknown) => void;
      vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => (respond = resolve))));
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const app = openApp(planWith(rice, pork));
      app.press('同期');
      app.press('ダウンロード（取り込む）');
      app.press('献立');
      app.remove('生姜焼き');
      respond({ ok: true, status: 200, json: async () => ({ plan: server, updatedAt: 1 }) });
      await waitFor(() => expect(savedPlan().targetTier).toBe('high'));
      return app;
    }

    it('消した料理が取り込みで先に戻ったら、「元に戻す」を引っ込めて二重にしない', async () => {
      const app = await removeWhilePulling({ ...planWith(rice, pork), targetTier: 'high' });
      expect(app.queryByText('元に戻す')).toBeNull();
      expect(savedPlan().days[1].entries).toEqual([rice, pork]);
    });

    it('取り込みで戻った料理を別の食事へ移して消し直したら、最後に消した内容だけを戻せる', async () => {
      const app = await removeWhilePulling({ ...planWith(rice, pork), targetTier: 'high' });
      fireEvent.click(app.getByLabelText(/^生姜焼き（.*を編集$/));
      fireEvent.change(app.getByLabelText('食事'), { target: { value: 'breakfast' } });
      app.remove('生姜焼き');
      expect(app.getAllByText('元に戻す')).toHaveLength(1);
      app.undo();
      expect(savedPlan().days[1].entries).toEqual([rice, { ...pork, meal: 'breakfast' }]);
    });

    it('取り込んだ献立にその料理が無ければ、「元に戻す」で1件だけ戻る', async () => {
      const app = await removeWhilePulling({ ...planWith(rice), targetTier: 'high' });
      app.undo();
      expect(savedPlan().days[1].entries).toEqual([rice, pork]);
    });
  });
});
