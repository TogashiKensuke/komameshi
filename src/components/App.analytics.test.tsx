// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { addOneDish, captureDownloads } from './App.test-support';
import { createDay, createEntry, PLAN_VERSION } from '../core';
import type { Day } from '../core';

// ツールの操作が GA4 へ何回・何を積むか（#70）。dataLayer の中身を見る（gtag.js は読み込まないので外へは出ない）。
const analytics = vi.hoisted(() => ({ enabled: true }));
vi.mock('../lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/analytics')>();
  return Object.defineProperty({ ...actual }, 'analyticsEnabled', { get: () => analytics.enabled });
});

const CODE = 'ABCD234567';
const DATE = '2026-07-19';

let files: ReturnType<typeof captureDownloads>;

beforeEach(() => {
  analytics.enabled = true;
  delete window.dataLayer;
  localStorage.clear();
  files = captureDownloads();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** dataLayer に積まれたもの全部。余計な値が混ざれば比較で落ちるよう、丸ごと取り出す。 */
const sent = () => (window.dataLayer ?? []).map((args) => Array.from(args as ArrayLike<unknown>));
const event = (name: string) => ['event', name, {}];

/** 名前の合うボタンのうち最初のものを押す（画面切替のタブは、本文の同名ボタンより前にある）。 */
const press = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);

function recorded(id: string, date?: string): Day {
  const entry = createEntry(`${id}-e`, { category: 'shusai', sv: 1, dishName: '自分の納豆' });
  return { ...createDay(id, { label: id, date }), entries: [entry] };
}

function openApp({ days = [], archive = [] }: { days?: Day[]; archive?: Day[] } = {}) {
  if (days.length + archive.length > 0) {
    localStorage.setItem(
      'komameshi:plan',
      JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days, archive }),
    );
  }
  return render(<App />).container;
}

function importSaleMenu() {
  press('特売から献立');
  fireEvent.click(screen.getByLabelText('キャベツ'));
  press('この献立を取り込む');
}

/** 4つのイベントを送る操作を、ひととおり行う。 */
function performEveryCountedAction() {
  const container = openApp();
  press('サンプルの1日を見てみる');
  addOneDish(container, 'ひみつの料理');
  press('CSV');
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  importSaleMenu();
  return container;
}

describe('App（操作の計測・#70）', () => {
  it('フォームから料理を足すと、1品ごとに entry_add を1回送る（料理名は載せない）', () => {
    const container = openApp();
    addOneDish(container, 'ひみつの料理');
    expect(sent()).toEqual([event('entry_add')]);
  });

  it('料理名が空で追加されなければ送らない', () => {
    addOneDish(openApp(), ' ');
    expect(sent()).toEqual([]);
  });

  it('一品提案から足すと entry_add を1回送る', () => {
    const container = openApp({ days: [recorded('d1', DATE)] });
    fireEvent.click(container.querySelector('.suggest-option')!);
    expect(sent()).toEqual([event('entry_add')]);
  });

  it('特売の献立を取り込むと sale_import だけを1回送る', () => {
    openApp();
    importSaleMenu();
    expect(sent()).toEqual([event('sale_import')]);
  });

  it('特売の取り込みを確認で取りやめたら送らない', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    openApp({ days: [recorded('d1', DATE)] });
    importSaleMenu();
    expect(confirm).toHaveBeenCalledOnce();
    expect(sent()).toEqual([]);
  });

  it('サンプルを開くと sample_open を1回送り、サンプル内で足しても entry_add は送らない', () => {
    const container = openApp();
    press('サンプルの1日を見てみる');
    const before = container.querySelectorAll('.sample-entries li').length;
    fireEvent.click(container.querySelector('.sample-day .suggest-option')!);
    expect(container.querySelectorAll('.sample-entries li')).toHaveLength(before + 1);
    expect(sent()).toEqual([event('sample_open')]);
  });

  it.each(['CSV', 'カレンダー（.ics）'])('献立を %s で書き出すと plan_export を1回送る', (format) => {
    openApp({ days: [recorded('d1', DATE)] });
    press(format);
    expect(files).toHaveLength(1);
    expect(sent()).toEqual([event('plan_export')]);
  });

  it.each([
    ['買い物リスト', 'CSV'],
    ['アーカイブ', 'CSV（表で見る）'],
  ])('%s の書き出しでは送らない', (tab, format) => {
    const withFood = recorded('d1', DATE);
    withFood.entries[0].ingredients = [{ name: '納豆', amount: 1, unit: 'パック' }];
    openApp({ days: [withFood], archive: [recorded('a1', '2026-07-01')] });
    press(tab);
    press(format);
    expect(files).toHaveLength(1);
    expect(sent()).toEqual([]);
  });

  it('保存データを読み込んで開いただけでは送らない', () => {
    const container = openApp({ days: [recorded('d1', DATE)] });
    expect(container.textContent).toContain('自分の納豆');
    expect(sent()).toEqual([]);
  });

  it('同期の取り込みと「元に戻す」では送らない', async () => {
    localStorage.setItem('komameshi:sync-code', CODE);
    const remote = { version: PLAN_VERSION, targetTier: 'basic', days: [recorded('r1', DATE)] };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ plan: remote, updatedAt: 1 }) })),
    );
    openApp();
    press('同期');
    press('ダウンロード（取り込む）');
    await waitFor(() => expect(localStorage.getItem('komameshi:plan')).toContain('自分の納豆'));
    press('取り込みを元に戻す');
    await waitFor(() => expect(localStorage.getItem('komameshi:plan')).not.toContain('自分の納豆'));
    expect(sent()).toEqual([]);
  });

  it('カレンダーのコピーとアーカイブの復元では送らない', () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 19), toFake: ['Date'] });
    try {
      const container = openApp({
        days: [createDay('d1', { label: '1日目', date: DATE })],
        archive: [recorded('a1', '2026-07-18')],
      });
      press('カレンダー');
      fireEvent.click(container.querySelector('.calendar-cell.has-record')!);
      press('この日の献立をコピー');
      expect(container.querySelector('.action-notice')?.textContent).toContain('コピーしました');
      press('アーカイブ');
      press('復元');
      expect(container.textContent).toContain('アーカイブした日はまだありません');
      expect(sent()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('計測が無効なら、同じ操作をしても何も積まず、ツールは動く', () => {
    analytics.enabled = false;
    performEveryCountedAction();
    expect(window.dataLayer).toBeUndefined();
    const saved = JSON.parse(localStorage.getItem('komameshi:plan')!);
    expect(saved.days).toHaveLength(7);
    expect(saved.archive[0].entries[0].dishName).toBe('ひみつの料理');
    expect(files).toHaveLength(1);
  });

  it('上と同じ操作は、計測が有効なら4つのイベントを1回ずつ送る', () => {
    performEveryCountedAction();
    expect(sent()).toEqual(['sample_open', 'entry_add', 'plan_export', 'sale_import'].map(event));
  });
});
