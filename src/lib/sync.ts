import { PLAN_VERSION } from '../core';
import type { Plan } from '../core';
import { isValidPlan, migrateToV3 } from './persistence';
import { readLocal, removeLocal, writeLocal } from './storage';
import {
  isValidSyncCode,
  SYNC_CODE_ALPHABET,
  SYNC_CODE_HEADER,
  SYNC_CODE_LENGTH,
  SYNC_ENDPOINT,
} from './sync-contract';

// 「同期コード」方式（#6 P4 / spec §7）。ランダムなコードをキーにサーバへ plan を保存し、別端末で取得する。
// コードは合言葉＝ベアラートークン相当（PII は取らない・紛失時の復旧なし）。競合解決は last-write-wins。
// これは端末単位の「全置換」であり、日ごとの部分マージはしない（別端末で別々に編集すると片方が消える）。
// 実往復（Netlify Functions/Blobs）はデプロイ後 or `netlify dev` で疎通する。
export { SYNC_ENDPOINT, isValidSyncCode } from './sync-contract';

const CODE_KEY = 'komameshi:sync-code';

export interface SyncEnvelope {
  plan: Plan;
  /** 保存時刻（epoch ms）。サーバが PUT 時に付与する（クライアント時計に依存しない）。表示・LWW 判断に使う。 */
  updatedAt: number;
}

// plan から archive を外す（同期は archive を扱わない＝ローカル専用のため、push/pull 両方で除外する）。
function withoutArchive(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const { archive: _archive, ...rest } = value as Record<string, unknown>;
  return rest;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/** 同期コードを作る。文字集合・長さは sync-contract が唯一の出所（検証 SYNC_CODE_PATTERN と同一由来）。
 *  既定は crypto の乱数（呼び出し側はバイト数を意識しない）。テストは bytes を注入する。 */
export function generateSyncCode(bytes: Uint8Array = randomBytes(SYNC_CODE_LENGTH)): string {
  let code = '';
  for (let i = 0; i < SYNC_CODE_LENGTH; i++) {
    code += SYNC_CODE_ALPHABET[bytes[i] % SYNC_CODE_ALPHABET.length];
  }
  return code;
}

/** 入力コードを大文字化・空白除去して正規化する。 */
export function normalizeSyncCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

// --- ローカルに保持する同期コード（localStorage） ---
export function getSyncCode(): string | null {
  return readLocal(CODE_KEY);
}
/**
 * 同期コードを端末に保持する。保存できたら true。
 * 成否を返すのは、コードが失われるとサーバ上のデータへ到達する手段が永久に無くなるため
 * （コード一覧も再発行もない設計）。false のときは呼び出し側が「控えてください」と伝えること。
 */
export function setSyncCode(code: string): boolean {
  return writeLocal(CODE_KEY, code);
}
export function clearSyncCode(): void {
  removeLocal(CODE_KEY);
}

// --- サーバ通信（Netlify Function。コードはヘッダ、body は plan） ---

/**
 * この端末の plan をサーバへ保存（アップロード）。保存時刻はサーバが付ける。
 * アーカイブ（#13）は端末ローカル専用なので送らない（同期 body から除外＝64KB上限を圧迫しない・
 * 他端末の LWW 取り込みで履歴を消さない）。
 */
export async function pushPlan(code: string, plan: Plan): Promise<void> {
  if (!isValidSyncCode(code)) throw new Error('同期コードが不正です。');
  const res = await fetch(SYNC_ENDPOINT, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', [SYNC_CODE_HEADER]: code },
    body: JSON.stringify({ plan: withoutArchive(plan) }),
  });
  if (!res.ok) throw new Error(`同期の保存に失敗しました（${res.status}）。`);
}

/** サーバから取得（ダウンロード）。未保存は null。版違いは例外（更新を促す）。壊れた plan は取り込まない（null）。 */
export async function pullEnvelope(code: string): Promise<SyncEnvelope | null> {
  if (!isValidSyncCode(code)) throw new Error('同期コードが不正です。');
  const res = await fetch(SYNC_ENDPOINT, { headers: { [SYNC_CODE_HEADER]: code } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`同期の取得に失敗しました（${res.status}）。`);
  const data: unknown = await res.json();
  if (typeof data !== 'object' || data === null) return null;
  const envelope = data as { plan?: unknown; updatedAt?: unknown };
  // localStorage 経路と同じ移行を通す（古い v1/v2 は v3 へ移行してから検証・採用する）。
  // archive は取り込み時にローカルを優先して捨てるので、検証前に外す（捨てる値の破損で pull を落とさない）。
  const plan = withoutArchive(migrateToV3(envelope.plan));
  const version =
    typeof plan === 'object' && plan !== null ? (plan as { version?: unknown }).version : undefined;
  // 現行より「新しい版」（未来のアプリで保存）は取り込めないので更新を促す。古い版は上で移行済み。
  if (typeof version === 'number' && version > PLAN_VERSION) {
    throw new Error('このコードのデータは新しいバージョンで保存されています。アプリを更新してください。');
  }
  if (!isValidPlan(plan) || typeof envelope.updatedAt !== 'number') return null;
  return { plan, updatedAt: envelope.updatedAt };
}

/** サーバの保存データを削除（漏れたコードの後始末）。 */
export async function deletePlan(code: string): Promise<void> {
  if (!isValidSyncCode(code)) throw new Error('同期コードが不正です。');
  const res = await fetch(SYNC_ENDPOINT, { method: 'DELETE', headers: { [SYNC_CODE_HEADER]: code } });
  if (!res.ok && res.status !== 404) throw new Error(`削除に失敗しました（${res.status}）。`);
}
