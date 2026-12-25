// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import App from './App';
import { addOneDish } from './App.test-support';
import { createDay, PLAN_VERSION } from '../core';

describe('App（同期の通信中と、読めないサーバーデータ・#62）', () => {
  const CODE = 'ABCD234567';
  const BACKUP_KEY = 'komameshi:plan-backup';
  const UNREADABLE_MESSAGE = 'サーバーに保存はありますが、読み取れませんでした。';
  const remotePlan = {
    version: PLAN_VERSION,
    targetTier: 'basic' as const,
    days: [
      {
        ...createDay('r1', { label: '1日目' }),
        entries: [{ id: 'x', category: 'shusai' as const, sv: 1, dishName: 'サーバの料理' }],
      },
    ],
  };
  const found = { ok: true, status: 200, json: async () => ({ plan: remotePlan, updatedAt: 1 }) };
  const unreadable = { ok: true, status: 200, json: async () => ({ plan: { days: [{ broken: true }] }, updatedAt: 1 }) };
  const newer = {
    ok: true,
    status: 200,
    json: async () => ({ plan: { ...remotePlan, version: PLAN_VERSION + 1 }, updatedAt: 1 }),
  };
  const missing = { ok: false, status: 404 };
  const stored = { ok: true, status: 204 };

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** 応答のタイミングをテストから決められる fetch に差し替えて、アプリを開く。 */
  function openApp({ code }: { code: string | null }) {
    if (code) localStorage.setItem('komameshi:sync-code', code);
    let resolveFetch!: (response: unknown) => void;
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => new Promise((resolve) => (resolveFetch = resolve)));
    vi.stubGlobal('fetch', fetchMock);
    const confirmMock = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container, getByText } = render(<App />);
    const press = (label: string) => fireEvent.click(getByText(label, { selector: 'button' }));
    const isDisabled = (label: string) => (getByText(label, { selector: 'button' }) as HTMLButtonElement).disabled;
    const status = () => container.querySelector('.sync-status')?.textContent;
    const respond = (response: unknown) => resolveFetch(response);
    /** 通信を終わらせ、結果の文が出るまで待つ。 */
    const finish = async (response: unknown) => {
      respond(response);
      await waitFor(() => expect(status()).toBeTruthy());
    };
    return { container, fetchMock, confirmMock, press, isDisabled, status, respond, finish };
  }

  /** 同期タブを開いて取り込みを始める。コードを持つ端末は「ダウンロード」、持たない端末は「このコードを使う」。 */
  function startPull(app: ReturnType<typeof openApp>, code: string | null) {
    app.press('同期');
    if (code) {
      app.press('ダウンロード（取り込む）');
      return;
    }
    fireEvent.change(app.container.querySelector('.sync-existing input')!, { target: { value: CODE } });
    app.press('このコードを使う');
  }

  const pullButtons: [string, string | null][] = [
    ['ダウンロード', CODE],
    ['このコードを使う', null],
  ];

  it.each(pullButtons)('%s: 通信中に足した料理も退避に残り、「元に戻す」で戻る', async (_name, code) => {
    const app = openApp({ code });
    addOneDish(app.container, '前からの料理');
    startPull(app, code);
    app.press('献立');
    addOneDish(app.container, '通信中の料理');
    app.respond(found);
    await waitFor(() => expect(app.container.textContent).toContain('サーバの料理'));

    app.press('同期');
    app.press('取り込みを元に戻す');
    app.press('献立');
    expect(app.container.textContent).toContain('前からの料理');
    expect(app.container.textContent).toContain('通信中の料理');
  });

  it.each(pullButtons)('%s: 押したときは空でも、通信中に料理を足していれば上書きの確認を出す', async (_name, code) => {
    const app = openApp({ code });
    app.confirmMock.mockReturnValue(false);
    startPull(app, code);
    app.press('献立');
    addOneDish(app.container, '通信中の料理');
    app.respond(found);
    await waitFor(() => expect(app.confirmMock).toHaveBeenCalledOnce());
    expect(app.container.textContent).toContain('通信中の料理');
  });

  it('通信中は、別のタブから戻った後も「取り込みを元に戻す」を押せない', async () => {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(remotePlan));
    const app = openApp({ code: CODE });
    app.press('同期');
    expect(app.isDisabled('取り込みを元に戻す')).toBe(false);
    app.press('アップロード（保存）');
    expect(app.isDisabled('取り込みを元に戻す')).toBe(true);
    app.press('献立');
    app.press('同期');
    expect(app.isDisabled('取り込みを元に戻す')).toBe(true);
    await app.finish(stored);
    expect(app.isDisabled('取り込みを元に戻す')).toBe(false);
  });

  it('別のタブにいる間に終わった通信の結果は、同期タブに戻ったときに読め、次に開いたときは消えている', async () => {
    const app = openApp({ code: CODE });
    startPull(app, CODE);
    app.press('献立');
    await app.finish(unreadable);
    app.press('カレンダー');
    app.press('同期');
    expect(app.status()).toContain(UNREADABLE_MESSAGE);
    app.press('献立');
    app.press('同期');
    expect(app.status()).toBeUndefined();
  });

  it.each(pullButtons)('%s: サーバーのデータを読めなければ、そう伝え、アップロードを勧めない', async (_name, code) => {
    const app = openApp({ code });
    addOneDish(app.container, 'ごはん');
    startPull(app, code);
    await app.finish(unreadable);
    expect(app.status()).toContain(UNREADABLE_MESSAGE);
    expect(app.status()).not.toContain('まだ保存がありません');
    expect(app.status()).not.toContain('アップロード');
    app.press('献立');
    expect(app.container.textContent).toContain('ごはん');
  });

  it('サーバーのデータを読めなかった後のアップロードは、タブを移っても、承諾するまで送らない', async () => {
    const app = openApp({ code: CODE });
    startPull(app, CODE);
    await app.finish(unreadable);
    app.press('献立');
    app.press('同期');
    app.fetchMock.mockClear();
    app.confirmMock.mockReturnValue(false);
    app.press('アップロード（保存）');
    expect(app.confirmMock.mock.calls).toEqual([
      [`${UNREADABLE_MESSAGE}サーバの内容を、いま画面にある献立で上書きします。サーバの前の内容は元に戻せません。よろしいですか？`],
    ]);
    expect(app.fetchMock).not.toHaveBeenCalled();

    app.confirmMock.mockReturnValue(true);
    app.press('アップロード（保存）');
    expect(app.fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    await app.finish(stored);

    // 上書きが済めばサーバーのデータは読めるので、次からは確認しない。
    app.confirmMock.mockClear();
    app.press('アップロード（保存）');
    expect(app.confirmMock).not.toHaveBeenCalled();
  });

  it.each([
    ['ダウンロード', CODE, 'まだ保存がありません。'],
    ['このコードを使う', null, 'このコードにはまだ保存がありません。アップロードで保存できます。'],
  ])('%s: 未保存(404)なら今までどおり伝え、アップロードに確認を出さない', async (_name, code, message) => {
    const app = openApp({ code });
    startPull(app, code);
    await app.finish(missing);
    expect(app.status()).toBe(message);
    app.press('アップロード（保存）');
    expect(app.confirmMock).not.toHaveBeenCalled();
    expect(app.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('新しい版で保存されたデータも読めないものとして伝え、アップロードの前に確認する', async () => {
    const app = openApp({ code: CODE });
    startPull(app, CODE);
    await app.finish(newer);
    expect(app.status()).toBe(`${UNREADABLE_MESSAGE}新しいバージョンで保存されています。アプリを更新してください。`);
    app.fetchMock.mockClear();
    app.confirmMock.mockReturnValue(false);
    app.press('アップロード（保存）');
    expect(app.confirmMock).toHaveBeenCalledOnce();
    expect(app.fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['アップロード（保存）', CODE],
    ['同期を始める（コードを発行）', null],
  ])('%s: 通信中に足した料理は送られていないと伝え、足していなければ何も添えない', async (label, code) => {
    const NOTE = '通信中の変更は含まれていません。';
    const app = openApp({ code });
    app.press('同期');
    app.press(label);
    app.press('献立');
    addOneDish(app.container, '通信中の料理');
    await app.finish(stored);
    expect(app.status()).toContain(NOTE);

    app.press('同期');
    app.press('アップロード（保存）');
    app.respond(stored);
    await waitFor(() => expect(app.status()).toBe('この端末の内容を保存しました（アップロード）。'));
  });

  it('コードを端末に保存できないまま取得にも失敗したら、コードを控えるよう添える', async () => {
    const app = openApp({ code: null });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    startPull(app, null);
    await app.finish(unreadable);
    expect(app.status()).toContain(UNREADABLE_MESSAGE);
    expect(app.status()).toContain('必ずお控えください');
  });

  it('端末に読めなかった控えもあるときは、控えの確認だけを1回出す', async () => {
    localStorage.setItem('komameshi:plan-unreadable', '{"broken');
    const app = openApp({ code: CODE });
    startPull(app, CODE);
    await app.finish(unreadable);
    app.confirmMock.mockReturnValue(false);
    app.press('アップロード（保存）');
    expect(app.confirmMock).toHaveBeenCalledOnce();
    expect(app.confirmMock.mock.calls[0][0]).toContain('読み込めなかった保存データの控えが残っています');
  });
});
