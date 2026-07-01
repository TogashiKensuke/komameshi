// エントリ/日の一意 id を採番する。純粋関数（core/plan.ts）に副作用を持ち込まないため UI 側に閉じる。
// crypto.randomUUID は secure context（HTTPS/localhost）限定なので、非対応環境
// （LAN IP の http 実機アクセス・古い Safari 等）では getRandomValues 由来の UUIDv4 にフォールバックする。
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return uuidV4FromRandomValues();
}

function uuidV4FromRandomValues(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const h = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
