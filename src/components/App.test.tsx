// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import App from './App';
import { createDay, PLAN_VERSION } from '../core';
import { resetSavedData } from '../lib/recovery';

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

describe('App（読めなかった保存データ・#56）', () => {
  const PLAN_KEY = 'komameshi:plan';
  const COPY_KEY = 'komameshi:plan-unreadable';
  const BROKEN = '{"version":3,"days":[{"id":"d1","entr';
  const NEWER = JSON.stringify({ version: PLAN_VERSION + 1, targetTier: 'basic', days: [], extra: '新形式' });
  const COPY_MESSAGE = '前に保存した献立を読み込めませんでした。元のデータはこの端末に残してあります。';

  const notice = (c: HTMLElement) => c.querySelector('.unreadable-notice');
  const button = (c: HTMLElement, label: string) =>
    [...c.querySelectorAll<HTMLButtonElement>('.unreadable-notice button')].find((b) => b.textContent === label);
  const planInStorage = () => JSON.parse(localStorage.getItem(PLAN_KEY)!);

  /** 控えの書き込みだけを失敗させる（元データが大きく、2つ分の空きが無い状態に相当）。 */
  function breakCopying() {
    const original = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === COPY_KEY) throw new DOMException('quota', 'QuotaExceededError');
      original.call(this, key, value);
    });
  }

  /** ダウンロードされた Blob とファイル名を集める（jsdom は createObjectURL を持たない）。 */
  function captureDownloads() {
    const files: { name: string; blob: Blob }[] = [];
    let latest: Blob;
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL(blob: Blob) {
          latest = blob;
          return 'blob:test';
        }
        static revokeObjectURL() {}
      },
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      files.push({ name: this.download, blob: latest });
    });
    return files;
  }

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['壊れたデータ', BROKEN],
    ['新しい形式のデータ', NEWER],
  ])('%s: 開いた後も、入力した後も、元の文字列が端末に残っている', (_name, raw) => {
    localStorage.setItem(PLAN_KEY, raw);
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    expect(Object.values({ ...localStorage })).toContain(raw);
  });

  it.each([
    ['壊れたデータ', BROKEN],
    ['新しい形式のデータ', NEWER],
  ])('%s: 知らせを出し、控えをそのままファイルに保存できる', async (_name, raw) => {
    localStorage.setItem(PLAN_KEY, raw);
    const files = captureDownloads();
    const { container } = render(<App />);
    expect(notice(container)?.textContent).toContain(COPY_MESSAGE);

    fireEvent.click(button(container, 'ファイルに保存')!);
    expect(files).toHaveLength(1);
    expect(files[0].name).toMatch(/\.json$/);
    expect(await files[0].blob.text()).toBe(raw);
    expect(localStorage.getItem(COPY_KEY)).toBe(raw); // 保存しただけでは控えは消えない
  });

  it('控えを残せたら新しい献立の保存は続け、開き直しても控えと知らせは残る', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    const first = render(<App />);
    addOneDish(first.container, 'ごはん');
    first.unmount();

    const { container } = render(<App />);
    expect(container.textContent).toContain('ごはん');
    expect(localStorage.getItem(COPY_KEY)).toBe(BROKEN);
    expect(notice(container)?.textContent).toContain(COPY_MESSAGE);
  });

  it('「控えを消す」は確認のうえで控えだけを消し、断れば何もしない', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(button(container, '控えを消す')!);
    expect(localStorage.getItem(COPY_KEY)).toBe(BROKEN);

    confirm.mockReturnValue(true);
    fireEvent.click(button(container, '控えを消す')!);
    expect(localStorage.getItem(COPY_KEY)).toBeNull();
    expect(notice(container)).toBeNull();
    expect(JSON.stringify(planInStorage())).toContain('ごはん');
  });

  it('控えを残せなければ元のデータを上書きせず、「残してあります」とは言わない', async () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    breakCopying();
    const files = captureDownloads();
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');

    expect(localStorage.getItem(PLAN_KEY)).toBe(BROKEN);
    expect(notice(container)?.getAttribute('role')).toBe('alert');
    expect(notice(container)?.textContent).not.toContain(COPY_MESSAGE);
    expect(notice(container)?.textContent).toContain('閉じると失われます');
    expect(container.textContent).not.toContain('入力はこの端末のこのブラウザに保存されます');
    fireEvent.click(button(container, 'ファイルに保存')!);
    expect(await files[0].blob.text()).toBe(BROKEN);
  });

  it('控えを残せないとき、利用者が元のデータを消せば、入力済みの献立から保存が始まる', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    breakCopying();
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(button(container, 'このデータを消して保存を始める')!);
    expect(localStorage.getItem(PLAN_KEY)).toBe(BROKEN);

    confirm.mockReturnValue(true);
    fireEvent.click(button(container, 'このデータを消して保存を始める')!);
    expect(notice(container)).toBeNull();
    expect(JSON.stringify(planInStorage())).toContain('ごはん');
  });

  it('控えがある状態で別の読めないデータが出たら両方残し、先の控えを消すと次が控えになる', () => {
    localStorage.setItem(COPY_KEY, BROKEN);
    localStorage.setItem(PLAN_KEY, NEWER);
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    expect(localStorage.getItem(COPY_KEY)).toBe(BROKEN);
    expect(localStorage.getItem(PLAN_KEY)).toBe(NEWER);
    expect(container.querySelectorAll('.unreadable-notice')).toHaveLength(2);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(button(container, '控えを消す')!);
    expect(localStorage.getItem(COPY_KEY)).toBe(NEWER);
    expect(JSON.stringify(planInStorage())).toContain('ごはん');
    expect(container.querySelectorAll('.unreadable-notice')).toHaveLength(1);
  });

  it('例外を出さずに書けていないだけの環境でも、元のデータを上書きしない', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key !== COPY_KEY) original.call(this, key, value);
    });
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    expect(localStorage.getItem(PLAN_KEY)).toBe(BROKEN);
  });

  it('控えがあるまま、2つ目のデータだけを消して保存を始められる', () => {
    localStorage.setItem(COPY_KEY, BROKEN);
    localStorage.setItem(PLAN_KEY, NEWER);
    const { container } = render(<App />);
    addOneDish(container, 'ごはん');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(button(container, 'このデータを消して保存を始める')!);
    expect(localStorage.getItem(COPY_KEY)).toBe(BROKEN);
    expect(JSON.stringify(planInStorage())).toContain('ごはん');
  });

  it('新しい献立を書けなければ元のデータを消さず、保存できなかったと伝える', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    breakStorage();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = render(<App />);
    fireEvent.click(button(container, 'このデータを消して保存を始める')!);
    expect(localStorage.getItem(PLAN_KEY)).toBe(BROKEN);
    expect(notice(container)).not.toBeNull();
    expect(container.querySelector('.save-error')).not.toBeNull();
  });

  it('別のタブが先に片付けていたら、画面に出ていない別のデータを消さない', () => {
    localStorage.setItem(COPY_KEY, BROKEN);
    localStorage.setItem(PLAN_KEY, NEWER);
    const { container } = render(<App />);
    // 別のタブで「控えを消す」が押され、2つ目が控えに移って新しい献立が保存された状態。
    localStorage.setItem(COPY_KEY, NEWER);
    localStorage.setItem(PLAN_KEY, '{"saved":"by another tab"}');
    // 1回目=消す確認は承諾、2回目=再読み込みの提案は断る。
    vi.spyOn(window, 'confirm').mockImplementation((message) => !message!.includes('別のタブ'));
    fireEvent.click(button(container, '控えを消す')!);
    fireEvent.click(button(container, 'このデータを消して保存を始める')!);
    expect(localStorage.getItem(COPY_KEY)).toBe(NEWER);
    expect(localStorage.getItem(PLAN_KEY)).toBe('{"saved":"by another tab"}');
  });

  it('控えを消すだけの操作で、別のタブが保存した新しい献立を上書きしない', () => {
    localStorage.setItem(COPY_KEY, BROKEN);
    const { container } = render(<App />);
    const newer = JSON.stringify({ version: PLAN_VERSION, targetTier: 'high', days: [createDay('t1', { label: '1日目' })] });
    localStorage.setItem(PLAN_KEY, newer);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(button(container, '控えを消す')!);
    expect(localStorage.getItem(COPY_KEY)).toBeNull();
    expect(localStorage.getItem(PLAN_KEY)).toBe(newer);
  });

  it('控えが容量を塞いで保存に失敗していたら、控えを消した時点で保存し直す', () => {
    localStorage.setItem(COPY_KEY, BROKEN);
    const { container } = render(<App />);
    const setItem = breakStorage();
    addOneDish(container, 'ごはん');
    expect(container.querySelector('.save-error')).not.toBeNull();

    setItem.mockRestore();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(button(container, '控えを消す')!);
    expect(container.querySelector('.save-error')).toBeNull();
    expect(JSON.stringify(planInStorage())).toContain('ごはん');
  });

  it('保存を止めている間は、同期の「元に戻す」で退避データを失わせない', () => {
    localStorage.setItem(PLAN_KEY, BROKEN);
    localStorage.setItem('komameshi:sync-code', 'ABCD234567');
    const backup = JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days: [createDay('b1', { label: '1日目' })] });
    localStorage.setItem('komameshi:plan-backup', backup);
    breakCopying();
    const { container, getByText } = render(<App />);
    fireEvent.click(getByText('同期', { selector: 'button' }));
    fireEvent.click(getByText('取り込みを元に戻す'));
    expect((getByText('ダウンロード（取り込む）') as HTMLButtonElement).disabled).toBe(true);
    expect(localStorage.getItem('komameshi:plan-backup')).toBe(backup);
    expect(container.textContent).toContain('この端末に保存できない間は');
  });

  describe('同期の「アップロード」の確認（#60）', () => {
    const COPY_CONFIRM =
      'この端末には、読み込めなかった保存データの控えが残っています。サーバの内容を、いま画面にある献立で上書きします。サーバの前の内容は元に戻せません。よろしいですか？';
    const SAVE_STOPPED_CONFIRM =
      'この端末の保存データを読み込めていません。サーバの内容を、いま画面にある献立で上書きします。サーバの前の内容は元に戻せません。よろしいですか？';

    /** 同期タブを開き、通信と確認ダイアログを差し替える。accept は確認への答え。 */
    function openSync({ accept }: { accept: boolean }) {
      localStorage.setItem('komameshi:sync-code', 'ABCD234567');
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ updatedAt: 1 }) });
      vi.stubGlobal('fetch', fetchMock);
      const confirmMock = vi.spyOn(window, 'confirm').mockReturnValue(accept);
      const { container, getByText } = render(<App />);
      fireEvent.click(getByText('同期', { selector: 'button' }));
      const upload = () => fireEvent.click(getByText('アップロード（保存）'));
      return { container, upload, fetchMock, confirmMock };
    }

    it('控えを残せた直後は確認を出し、承諾するまでサーバに送らない', async () => {
      localStorage.setItem(PLAN_KEY, BROKEN);
      const { upload, fetchMock, confirmMock } = openSync({ accept: false });
      upload();
      expect(confirmMock.mock.calls).toEqual([[COPY_CONFIRM]]);
      expect(fetchMock).not.toHaveBeenCalled();

      confirmMock.mockReturnValue(true);
      upload();
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    });

    it('以前の控えが残っていれば、画面に献立が入っていても確認を出す', () => {
      localStorage.setItem(COPY_KEY, BROKEN);
      const entry = { id: 'e1', category: 'shushoku' as const, sv: 1, dishName: 'ごはん' };
      const day = { ...createDay('d1', { label: '1日目' }), entries: [entry] };
      localStorage.setItem(PLAN_KEY, JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days: [day] }));
      const { upload, fetchMock, confirmMock } = openSync({ accept: false });
      upload();
      expect(confirmMock.mock.calls).toEqual([[COPY_CONFIRM]]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('控えを消した後は確認を出さない', async () => {
      localStorage.setItem(PLAN_KEY, BROKEN);
      const { container, upload, fetchMock, confirmMock } = openSync({ accept: true });
      fireEvent.click(button(container, '控えを消す')!);
      confirmMock.mockClear();
      upload();
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it('別のタブで控えが消えた後は確認を出さない', async () => {
      localStorage.setItem(PLAN_KEY, BROKEN);
      const { upload, fetchMock, confirmMock } = openSync({ accept: false });
      localStorage.removeItem(COPY_KEY);
      upload();
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it('別のタブで控えができた後は確認を出す', () => {
      const { upload, fetchMock, confirmMock } = openSync({ accept: false });
      localStorage.setItem(COPY_KEY, BROKEN);
      upload();
      expect(confirmMock.mock.calls).toEqual([[COPY_CONFIRM]]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('控えがあり、2つ目の読めないデータで保存も止めているときは、保存停止中の確認だけを1回出す', async () => {
      localStorage.setItem(COPY_KEY, BROKEN);
      localStorage.setItem(PLAN_KEY, NEWER);
      const { upload, fetchMock, confirmMock } = openSync({ accept: true });
      upload();
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      expect(confirmMock.mock.calls).toEqual([[SAVE_STOPPED_CONFIRM]]);
    });
  });

  it('「保存データを消して開き直す」をしても、控えは残る', () => {
    vi.useFakeTimers(); // 再読込は次のタスクなので、進めなければ走らない
    localStorage.setItem(COPY_KEY, BROKEN);
    localStorage.setItem(PLAN_KEY, NEWER);
    captureDownloads();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    resetSavedData();
    expect(localStorage.getItem(PLAN_KEY)).toBeNull();
    expect(localStorage.getItem(COPY_KEY)).toBe(BROKEN);
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('保存データが無い初めての利用者には何も出さず、控えも作らない', () => {
    const { container } = render(<App />);
    expect(notice(container)).toBeNull();
    expect(localStorage.getItem(COPY_KEY)).toBeNull();
  });
});
