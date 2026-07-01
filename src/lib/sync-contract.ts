// クライアント(src/lib/sync.ts)とサーバ(netlify/functions/sync.mts)で共有する同期の契約。
// ブラウザ/サーバ依存を持たず、双方から import して二重管理（regex/endpoint/上限/文字集合）を避ける。
// ここを変えると両者に効く（トラスト境界を越えても定義は1つ）。
export const SYNC_ENDPOINT = '/api/sync';

/** 同期コードはヘッダで渡す（URL パスに載せず、CDN/アクセスログ・ブラウザ履歴への漏洩を避ける）。 */
export const SYNC_CODE_HEADER = 'x-sync-code';

// コードの文字集合と長さ（生成 sync.ts と検証 SYNC_CODE_PATTERN の唯一の出所）。
// 紛らわしい 0/O/1/I/L を含まない31字。ここから検証正規表現を派生させ、生成と検証のドリフトを防ぐ。
export const SYNC_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const SYNC_CODE_LENGTH = 10;
// 文字集合は英数字のみなので正規表現エスケープ不要。
export const SYNC_CODE_PATTERN = new RegExp(`^[${SYNC_CODE_ALPHABET}]{${SYNC_CODE_LENGTH}}$`);

/** PUT 本文の上限（バイト）。plan は最大7日で数十KB想定。無防備な巨大書き込みで Netlify 枠を枯らさない上限。 */
export const MAX_SYNC_BODY_BYTES = 64 * 1024;

export function isValidSyncCode(code: string): boolean {
  return SYNC_CODE_PATTERN.test(code);
}
