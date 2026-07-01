import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';
import {
  isValidSyncCode,
  MAX_SYNC_BODY_BYTES,
  SYNC_CODE_HEADER,
} from '../../src/lib/sync-contract';

// 同期コードをキーに plan(envelope) を保存/取得/削除する（#6 P4 / spec §7）。
// - コードはヘッダ(x-sync-code)で受ける（URL に載せず漏洩経路を減らす）。契約は src/lib/sync-contract.ts で共有。
// - last-write-wins: PUT は上書き。updatedAt はサーバ時刻で付与（クライアント時計に依存しない）。
// - 無防備な巨大書き込み対策に本文上限。⚠ 公開前提条件(#7): Netlify アカウント分離（枠超過の巻き添え停止対策）。
// - コードはベアラートークン相当（PII 保存なし）。実往復の検証は `netlify dev` / #7 デプロイ後。
export default async (req: Request, context: Context): Promise<Response> => {
  const code = req.headers.get(SYNC_CODE_HEADER) ?? '';
  if (!isValidSyncCode(code)) {
    return new Response('invalid code', { status: 400 });
  }

  const store = getStore('komameshi-sync');

  if (req.method === 'GET') {
    const data = await store.get(code, { type: 'json' });
    if (data == null) return new Response('null', { status: 404 });
    return Response.json(data);
  }

  if (req.method === 'PUT') {
    const raw = await req.text();
    // バイト長で上限判定（日本語は UTF-8 で1文字最大3バイト。文字数比較だと上限が最大3倍緩む）。
    if (new TextEncoder().encode(raw).length > MAX_SYNC_BODY_BYTES) {
      return new Response('payload too large', { status: 413 });
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response('invalid json', { status: 400 });
    }
    // 最小の shape 検証（plan が object・days が配列）。plan 本体はサイズ上限内で verbatim 保存し、
    // 詳細な正当性は取得側でクライアントが isValidPlan 検証する。
    const plan = (body as { plan?: { days?: unknown } })?.plan;
    if (typeof plan !== 'object' || plan === null || !Array.isArray(plan.days)) {
      return new Response('invalid envelope', { status: 400 });
    }
    // エンベロープ層は既知フィールドだけ再構成し、updatedAt はサーバ時刻（クライアント時計非依存）。
    await store.setJSON(code, { plan, updatedAt: Date.now() });
    return new Response(null, { status: 204 });
  }

  if (req.method === 'DELETE') {
    await store.delete(code);
    return new Response(null, { status: 204 });
  }

  return new Response('method not allowed', { status: 405 });
};

export const config: Config = { path: '/api/sync' };
