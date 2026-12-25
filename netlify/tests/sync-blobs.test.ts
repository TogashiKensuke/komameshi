import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../functions/sync.mts';

// 保存先（Netlify Blobs）の状態が、GET の応答にどう出るか。検証分岐は sync.test.ts（Blobs をモック）が受け持ち、
// こちらは本物の @netlify/blobs を通して、その先の通信だけを差し替える。
//
// 毎日の監視（.github/workflows/monitor.yml の sync-read）は 404 と 200 を正常とみなす。故障が 404 や 200 に
// 化けると監視が気づけないので、例外のまま外へ出ることを縛る（捕まえられない例外は Netlify が 5xx で返す）。
// 5xx・429・接続失敗は @netlify/blobs が5秒おきに5回やり直してから例外になる
// （NODE_ENV=test では @netlify/blobs 自身が待ち時間を1ミリ秒にする）。

const fetchMock = vi.fn<typeof fetch>();

function readPlan(): Promise<Response> {
  const req = new Request('https://example.com/api/sync', { headers: { 'x-sync-code': 'ABCD234567' } });
  return handler(req, {} as never);
}

beforeEach(() => {
  const context = { siteID: 'site', token: 'token', edgeURL: 'https://blobs.example.com' };
  vi.stubEnv('NETLIFY_BLOBS_CONTEXT', Buffer.from(JSON.stringify(context)).toString('base64'));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('sync function と保存先の状態', () => {
  it('未保存なら 404、保存済みなら 200', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
    expect((await readPlan()).status).toBe(404);
    fetchMock.mockImplementation(async () => Response.json({ plan: { days: [] }, updatedAt: 1 }));
    expect((await readPlan()).status).toBe(200);
  });

  it.each([401, 403, 429, 500, 503])('保存先が %i を返したら例外になる', async (status) => {
    fetchMock.mockImplementation(async () => new Response(null, { status }));
    await expect(readPlan()).rejects.toThrow('Netlify Blobs');
  });

  it('保存先につながらなければ例外になる', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(readPlan()).rejects.toThrow('fetch failed');
  });

  it('保存先の設定が無ければ例外になる', async () => {
    vi.stubEnv('NETLIFY_BLOBS_CONTEXT', '');
    await expect(readPlan()).rejects.toThrow('has not been configured');
  });
});
