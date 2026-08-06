// 公開 env（PUBLIC_*）の読み取りと「設定済みか」の判定の正本。
//
// なぜ切り出したか: 第三者タグ（AdSense・GA4）はどれも「変動する値が env に入って初めて有効になる」
// 同じ機構で出し分けている。lib/ads と lib/analytics が同じ2行をそれぞれ持ち、docblock とテストまで
// 二重化していた（craftsman 指摘 2026-08-06）。**コメントで「同じ方式に揃える」と書くのではなく、
// 実装で揃える**。env の揺れ（未設定・前後空白）を吸収する場所はここ1箇所。

/**
 * `import.meta.env.PUBLIC_*` の生値を正規化する。未設定・空白のみは空文字へ畳む。
 * 読み取り自体は呼び出し側（`import.meta.env.X` の静的アクセスは Vite の置換対象なので動かせない）。
 */
export function normalizePublicEnv(raw: string | undefined): string {
  return (raw ?? '').trim();
}

/**
 * 値が設定済みか＝その機能を有効にするかの唯一の判定（純関数・テスト対象）。
 * 揺れの吸収は `normalizePublicEnv` の1箇所に閉じる（ここで再度 trim しない）。
 */
export function isConfigured(raw: string | undefined): boolean {
  return normalizePublicEnv(raw) !== '';
}
