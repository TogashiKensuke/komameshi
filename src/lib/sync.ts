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
// 保存を読み取れなかったサーバの献立の同期コード（#62）。上書きする前に確認を出すために覚えておく。
const UNREADABLE_SERVER_PLAN_KEY = 'komameshi:sync-unreadable-server-plan';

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
  clearServerPlanUnreadable();
}

// --- サーバの保存を読み取れなかったことの記録（#62） ---

/** 結果の表示と、アップロード前の確認で同じ文を使う。 */
export const SERVER_PLAN_UNREADABLE_MESSAGE = 'サーバーに保存はありますが、読み取れませんでした。';

/** サーバに保存はあるが、中身を読み取れない（未保存の 404 とは別）。message はそのまま画面に出せる。 */
export class UnreadableServerPlanError extends Error {
  constructor(advice = '') {
    super(`${SERVER_PLAN_UNREADABLE_MESSAGE}${advice}`);
  }
}

// 端末に書けなかったときだけ使う代わり（画面を開いている間は確認を出せる）。
let unreadableCodeInMemory: string | null = null;

function markServerPlanUnreadable(code: string): void {
  unreadableCodeInMemory = writeLocal(UNREADABLE_SERVER_PLAN_KEY, code) ? null : code;
}
function clearServerPlanUnreadable(): void {
  unreadableCodeInMemory = null;
  removeLocal(UNREADABLE_SERVER_PLAN_KEY);
}
/** このコードのサーバの保存を、最後に取得したとき読み取れなかったか。 */
export function isServerPlanUnreadable(code: string): boolean {
  return unreadableCodeInMemory === code || readLocal(UNREADABLE_SERVER_PLAN_KEY) === code;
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
  clearServerPlanUnreadable();
}

/**
 * サーバから取得（ダウンロード）。未保存(404)は null。
 * 壊れた plan と新しい版の plan は取り込まず UnreadableServerPlanError（未保存と混同すると、残っているデータの上書きを勧めてしまう・#62）。
 */
export async function pullEnvelope(code: string): Promise<SyncEnvelope | null> {
  if (!isValidSyncCode(code)) throw new Error('同期コードが不正です。');
  const res = await fetch(SYNC_ENDPOINT, { headers: { [SYNC_CODE_HEADER]: code } });
  if (res.status === 404) {
    clearServerPlanUnreadable();
    return null;
  }
  if (!res.ok) throw new Error(`同期の取得に失敗しました（${res.status}）。`);
  const data: unknown = await res.json();
  const envelope = (typeof data === 'object' && data !== null ? data : {}) as { plan?: unknown; updatedAt?: unknown };
  // localStorage 経路と同じ移行を通す（古い v1/v2 は v3 へ移行してから検証・採用する）。
  // archive は取り込み時にローカルを優先して捨てるので、検証前に外す（捨てる値の破損で pull を落とさない）。
  const plan = withoutArchive(migrateToV3(envelope.plan));
  const version =
    typeof plan === 'object' && plan !== null ? (plan as { version?: unknown }).version : undefined;
  // 現行より「新しい版」（未来のアプリで保存）は取り込めないので更新を促す。古い版は上で移行済み。
  if (typeof version === 'number' && version > PLAN_VERSION) {
    markServerPlanUnreadable(code);
    throw new UnreadableServerPlanError('新しいバージョンで保存されています。アプリを更新してください。');
  }
  if (!isValidPlan(plan) || typeof envelope.updatedAt !== 'number') {
    markServerPlanUnreadable(code);
    throw new UnreadableServerPlanError();
  }
  clearServerPlanUnreadable();
  return { plan, updatedAt: envelope.updatedAt };
}

/** サーバの保存データを削除（漏れたコードの後始末）。 */
export async function deletePlan(code: string): Promise<void> {
  if (!isValidSyncCode(code)) throw new Error('同期コードが不正です。');
  const res = await fetch(SYNC_ENDPOINT, { method: 'DELETE', headers: { [SYNC_CODE_HEADER]: code } });
  if (!res.ok && res.status !== 404) throw new Error(`削除に失敗しました（${res.status}）。`);
  clearServerPlanUnreadable();
}
