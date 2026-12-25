import { afterEach, describe, expect, it, vi } from 'vitest';

// @netlify/blobs をモックしてハンドラの検証分岐（400/404/413/405/DELETE）を単体で回す。
// 実 Blobs 往復はヘッドレス不可（`netlify dev`/#7 で検証）だが、セキュリティ境界のロジックはここで固定する。
// 保存先が故障したときの応答は sync-blobs.test.ts（本物の @netlify/blobs を通す）。
const { store } = vi.hoisted(() => ({
  store: { get: vi.fn(), setJSON: vi.fn(), delete: vi.fn() },
}));
vi.mock('@netlify/blobs', () => ({ getStore: () => store }));

import handler from '../functions/sync.mts';

const CODE = 'ABCD234567';
// context は本ハンドラでは未使用（コードはヘッダから読む）。
const ctx = {} as never;

function req(method: string, opts: { code?: string; body?: string } = {}): Request {
  const headers = new Headers();
  if (opts.code !== undefined) headers.set('x-sync-code', opts.code);
  return new Request('https://example.com/api/sync', { method, headers, body: opts.body });
}

afterEach(() => vi.clearAllMocks());

describe('sync function', () => {
  it('コードなし・不正コードは 400 で、保存先に触れない', async () => {
    expect((await handler(req('GET'), ctx)).status).toBe(400);
    expect((await handler(req('GET', { code: 'bad' }), ctx)).status).toBe(400);
    expect(store.get).not.toHaveBeenCalled();
  });

  it('GET 未保存は 404', async () => {
    store.get.mockResolvedValue(null);
    expect((await handler(req('GET', { code: CODE }), ctx)).status).toBe(404);
  });

  it('GET 保存ありは 200 + json', async () => {
    store.get.mockResolvedValue({ plan: { version: 1, targetTier: 'basic', days: [] }, updatedAt: 1 });
    const res = await handler(req('GET', { code: CODE }), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ updatedAt: 1 });
  });

  it('PUT 正常は 204 + setJSON（サーバ時刻で保存）', async () => {
    const res = await handler(
      req('PUT', { code: CODE, body: JSON.stringify({ plan: { days: [] } }) }),
      ctx,
    );
    expect(res.status).toBe(204);
    expect(store.setJSON).toHaveBeenCalledTimes(1);
    const [, saved] = store.setJSON.mock.calls[0];
    expect(typeof saved.updatedAt).toBe('number');
  });

  it('PUT 不正 JSON は 400', async () => {
    expect((await handler(req('PUT', { code: CODE, body: 'not json' }), ctx)).status).toBe(400);
    expect(store.setJSON).not.toHaveBeenCalled();
  });

  it('PUT plan 欠落は 400', async () => {
    expect(
      (await handler(req('PUT', { code: CODE, body: JSON.stringify({ x: 1 }) }), ctx)).status,
    ).toBe(400);
  });

  it('PUT 本文が上限超過は 413', async () => {
    const pad = 'a'.repeat(64 * 1024 + 1);
    const res = await handler(
      req('PUT', { code: CODE, body: JSON.stringify({ plan: { days: [] }, pad }) }),
      ctx,
    );
    expect(res.status).toBe(413);
    expect(store.setJSON).not.toHaveBeenCalled();
  });

  it('DELETE は 204 + delete(code)', async () => {
    const res = await handler(req('DELETE', { code: CODE }), ctx);
    expect(res.status).toBe(204);
    expect(store.delete).toHaveBeenCalledWith(CODE);
  });

  it('その他メソッドは 405', async () => {
    expect((await handler(req('PATCH', { code: CODE }), ctx)).status).toBe(405);
  });
});
