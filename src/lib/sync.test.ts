// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearSyncCode,
  deletePlan,
  generateSyncCode,
  isServerPlanUnreadable,
  isValidSyncCode,
  normalizeSyncCode,
  pullEnvelope,
  pushPlan,
  SYNC_ENDPOINT,
  UnreadableServerPlanError,
} from './sync';
import type { Plan } from '../core';

const plan: Plan = {
  version: 3,
  targetTier: 'basic',
  days: [{ id: 'd1', label: '1日目', date: '2026-07-01', entries: [] }],
};
const CODE = 'ABCD234567'; // 10桁・許可文字のみ

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('generateSyncCode', () => {
  it('10桁・許可文字だけのコードを作る', () => {
    const code = generateSyncCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    expect(code).toHaveLength(10);
    expect(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]+$/.test(code)).toBe(true);
  });

  it('紛らわしい文字（0/O/1/I/L）を含まない', () => {
    const bytes = new Uint8Array(Array.from({ length: 10 }, (_, i) => i * 25));
    expect(/[01OIL]/.test(generateSyncCode(bytes))).toBe(false);
  });
});

describe('生成 ⊂ 検証（ドリフト検知）', () => {
  it('generateSyncCode の出力は必ず isValidSyncCode を通る', () => {
    for (let i = 0; i < 30; i++) {
      expect(isValidSyncCode(generateSyncCode())).toBe(true);
    }
  });
});

describe('normalizeSyncCode / isValidSyncCode', () => {
  it('大文字化・空白除去する', () => {
    expect(normalizeSyncCode(' ab cd234 5 ')).toBe('ABCD2345');
  });
  it('生成と一致（許可文字・10桁）だけ妥当', () => {
    expect(isValidSyncCode(CODE)).toBe(true);
    expect(isValidSyncCode('ABCD23456')).toBe(false); // 9桁
    expect(isValidSyncCode('ABCD2345670')).toBe(false); // 11桁
    expect(isValidSyncCode('ABCD23450O')).toBe(false); // 0/O を含む
    expect(isValidSyncCode('abcd234567')).toBe(false); // 小文字
  });
});

describe('pushPlan', () => {
  it('PUT でヘッダにコード・body に plan を送る', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    await pushPlan(CODE, plan);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(SYNC_ENDPOINT);
    expect(init.method).toBe('PUT');
    expect(init.headers['x-sync-code']).toBe(CODE);
    expect(init.body).toBe(JSON.stringify({ plan }));
  });

  it('push はアーカイブを送らない（端末ローカル専用・#13）', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    const withArchive: Plan = { ...plan, archive: [{ id: 'a', label: '先週', entries: [] }] };
    await pushPlan(CODE, withArchive);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.plan.archive).toBeUndefined(); // archive は同期 body に載せない
    expect(body.plan.days).toEqual(plan.days); // 本体（アクティブ日）は送る
  });

  it('不正コードは通信前に例外', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(pushPlan('bad', plan)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('非 ok は例外', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(pushPlan(CODE, plan)).rejects.toThrow();
  });
});

describe('pullEnvelope', () => {
  it('200 で妥当な envelope を返す', async () => {
    const envelope = { plan, updatedAt: 123 };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => envelope }),
    );
    expect(await pullEnvelope(CODE)).toEqual(envelope);
  });

  it('404 は null（未保存）', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    expect(await pullEnvelope(CODE)).toBeNull();
  });

  it('現行より新しい版は例外（未保存と混同しない）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ plan: { version: 999, targetTier: 'basic', days: [] }, updatedAt: 1 }),
      }),
    );
    await expect(pullEnvelope(CODE)).rejects.toThrow(/バージョン/);
  });

  it('古い v1 データは v3 へ移行して取り込む（localStorage 経路と対称・label を保つ）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          plan: { version: 1, targetTier: 'high', days: [{ id: 'a', label: '旅行前', entries: [] }] },
          updatedAt: 5,
        }),
      }),
    );
    const env = await pullEnvelope(CODE);
    expect(env?.plan.version).toBe(3);
    expect(env?.plan.days[0]).toEqual({ id: 'a', label: '旅行前', entries: [] }); // 日付なし・label 保持
  });

  it('recipeUrl 付きエントリを含む v3 plan をそのまま取り込む（#14 同期相乗り）', async () => {
    const remote = {
      version: 3,
      targetTier: 'basic',
      days: [
        {
          id: 'd1',
          label: '1日目',
          entries: [{ id: 'e1', category: 'shusai', sv: 2, dishName: '生姜焼き', recipeUrl: 'https://ex.com/r' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ plan: remote, updatedAt: 9 }) }),
    );
    const env = await pullEnvelope(CODE);
    expect(env?.plan.days[0].entries[0].recipeUrl).toBe('https://ex.com/r');
  });

  it('オフライン等の fetch 失敗は例外（catch で日本語表示に落ちる）', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(pullEnvelope(CODE)).rejects.toThrow();
  });
});

describe('読み取れないサーバーの保存（#62）', () => {
  const respondWith = (response: unknown) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  const body = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
  const failToRead = async () => {
    respondWith(body({ plan: { days: [] }, updatedAt: 1 }));
    await expect(pullEnvelope(CODE)).rejects.toThrow(UnreadableServerPlanError);
  };

  afterEach(() => clearSyncCode());

  it.each([
    ['オブジェクトでない', 'broken'],
    ['null', null],
    ['plan が無い', { updatedAt: 1 }],
    ['plan の形が違う', { plan: { days: [{ broken: true }] }, updatedAt: 1 }],
    ['保存時刻が無い', { plan }],
  ])('%s: 未保存(null)にせず例外にし、そのコードだけを覚える', async (_name, data) => {
    respondWith(body(data));
    await expect(pullEnvelope(CODE)).rejects.toThrow(UnreadableServerPlanError);
    expect(isServerPlanUnreadable(CODE)).toBe(true);
    expect(isServerPlanUnreadable('ZZZZ234567')).toBe(false);
  });

  it.each([
    ['アップロードできた後', { ok: true, status: 204 }, () => pushPlan(CODE, plan)],
    ['削除できた後', { ok: true, status: 204 }, () => deletePlan(CODE)],
    ['取得し直して読めた後', body({ plan, updatedAt: 1 }), () => pullEnvelope(CODE)],
    ['取得し直して未保存だった後', { ok: false, status: 404 }, () => pullEnvelope(CODE)],
    ['同期をやめた後', undefined, async () => clearSyncCode()],
  ])('%s: 記録を忘れる', async (_name, response, action) => {
    await failToRead();
    respondWith(response);
    await action();
    expect(isServerPlanUnreadable(CODE)).toBe(false);
  });

  it.each([
    ['アップロード', () => pushPlan(CODE, plan)],
    ['削除', () => deletePlan(CODE)],
    ['取得', () => pullEnvelope(CODE)],
  ])('%sに失敗したとき: 記録を残す', async (_name, action) => {
    await failToRead();
    respondWith({ ok: false, status: 500 });
    await expect(action()).rejects.toThrow();
    expect(isServerPlanUnreadable(CODE)).toBe(true);
  });

  it('画面を開き直しても覚えている', async () => {
    await failToRead();
    vi.resetModules();
    const reopened = await import('./sync');
    expect(reopened.isServerPlanUnreadable(CODE)).toBe(true);
  });

  it('別のタブが記録を消したら、このタブでも忘れる', async () => {
    await failToRead();
    localStorage.clear();
    expect(isServerPlanUnreadable(CODE)).toBe(false);
  });

  it('端末に書けない環境でも、画面を開いている間は覚えている', async () => {
    const setItem = vi.fn(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem, removeItem: () => {} });
    await failToRead();
    expect(setItem).toHaveBeenCalled();
    expect(isServerPlanUnreadable(CODE)).toBe(true);
  });
});
