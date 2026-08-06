// GA4（アクセス解析）との接点の正本（#20）。測定 ID の保持・同意の既定値・loader・イベント送信。
//
// **なぜ lib/affiliate から分けたか**: 測定 ID はサイト全体の解析設定で、アフィリンク専用ではない
// （ページビューも同じ ID で測る）。loader を出す BaseLayout が lib/affiliate に依存するのは筋が悪い。
// lib/affiliate は「どの導線が押されたか」を組み立てる側で、送る手段は本ファイルが持つ。
//
// 決定と理由の正本は docs/decisions/0003（追記節）、手順の正本は docs/deploy.md「計測 GA4」。
// **ここに理由を再掲しないこと**（ArticleLayout.astro が明文で禁じている失敗形。規約が変わるたび
// 再掲だけが古いまま残る）。
import { isConfigured, normalizePublicEnv } from './env';
import { jsonForScript } from './html';

/** GA4 測定 ID（ダッシュボード発行の変動値）。未設定なら loader もイベントも出さない。 */
export const GA4_MEASUREMENT_ID = normalizePublicEnv(import.meta.env.PUBLIC_GA4_MEASUREMENT_ID);

/** 計測が有効か。loader を出すか／クリックを dataLayer へ積むかの共通判定。 */
export const analyticsEnabled = isConfigured(GA4_MEASUREMENT_ID);

/** GA4 の測定 ID の形（`G-` + 英数字）。純関数にして形の規則をテストで固定する。 */
export function isValidMeasurementId(id: string): boolean {
  return /^G-[A-Za-z0-9]+$/.test(id);
}

/**
 * 設定済みなのに形が違うならビルドを落とす。放置すると loader は 404、`/privacy` には
 * 「解析を使っています」が出て、check-dist も通る——という「静かな虚偽開示」になる。
 */
function assertMeasurementIdShape(id: string): void {
  if (isConfigured(id) && !isValidMeasurementId(id)) {
    throw new Error(
      `PUBLIC_GA4_MEASUREMENT_ID の形式が不正です（${id}）。GA4 の測定 ID は G- で始まります`,
    );
  }
}

assertMeasurementIdShape(GA4_MEASUREMENT_ID);

/** gtag.js loader の src。ID は URL に載るので encode する（打ち間違いでクエリ構造を壊さない）。 */
export function ga4LoaderSrc(id: string): string {
  return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
}

/**
 * Consent Mode の default を denied にする地域。内訳は下のコメント参照。
 * **なぜ全世界 denied にしないか / なぜ自前で持つかは docs/decisions/0003 の追記節が正本。**
 * 変えるときは必ずそちらを読むこと（法的な線引きそのもの）。
 */
export const CONSENT_DENIED_REGIONS: readonly string[] = [
  // EU27
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
  'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // EEA（EU 以外）
  'IS', 'LI', 'NO',
  // 英国・スイス
  'GB', 'CH',
];

/**
 * 上の配列の人間向け表記。**必ず対で直すこと**——/privacy の開示文がこれを描く。
 * 地域だけ手書きに戻ると、ASP 列挙を USED_MERCHANTS から描いている同ページの規約と割れる。
 */
export const CONSENT_DENIED_REGIONS_LABEL = '欧州経済領域（EEA）・英国・スイス';

/** CMP の更新を待つミリ秒（Consent Mode の `wait_for_update`）。 */
export const CONSENT_WAIT_FOR_UPDATE_MS = 500;

/**
 * gtag.js を動かす前に流す初期化スニペットを組み立てる（**同意の既定値 → 設定**の順）。
 *
 * 文字列を組む純関数にしてあるのは、`.astro` の `<script>` が raw text 扱いで波括弧の
 * エスケープ規則が JSX と混ざって壊れやすいため。ここで組めばテストで固定できる。
 *
 * **順序が仕様**: consent の default は gtag.js が動き出す前に dataLayer へ積まれていなければ
 * ならない。呼び出し側はこれを同期 `<script>` で loader より前に置くこと
 * （BaseLayout の配線は analytics.test.ts が、配信物は scripts/check-dist.mjs が固定する）。
 *
 * 扱うのは `analytics_storage` だけで、広告の signal には触れない（理由は ADR-0003 追記節）。
 */
export function ga4BootstrapScript(
  measurementId: string,
  deniedRegions: readonly string[] = CONSENT_DENIED_REGIONS,
  waitForUpdateMs: number = CONSENT_WAIT_FOR_UPDATE_MS,
): string {
  const denied = {
    analytics_storage: 'denied',
    region: [...deniedRegions],
    wait_for_update: waitForUpdateMs,
  };
  const granted = { analytics_storage: 'granted' };
  return [
    'window.dataLayer = window.dataLayer || [];',
    'function gtag(){window.dataLayer.push(arguments);}',
    `gtag('consent','default',${jsonForScript(denied)});`,
    `gtag('consent','default',${jsonForScript(granted)});`,
    "gtag('js', new Date());",
    `gtag('config',${jsonForScript(measurementId)});`,
  ].join('\n');
}

/** BaseLayout がそのまま使う適用済みの値（lib/ads の ADSENSE_LOADER_SRC と同じ形）。 */
export const GA4_LOADER_SRC = ga4LoaderSrc(GA4_MEASUREMENT_ID);
export const GA4_BOOTSTRAP_SCRIPT = ga4BootstrapScript(GA4_MEASUREMENT_ID);

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/**
 * GA4 へイベントを1件送る。**有効判定はここではなく呼び出し側が持つ**ので、
 * 呼ぶのは計測が有効と分かっている文脈だけにすること。
 *
 * 上の `ga4BootstrapScript` が用意するのと同じ `window.dataLayer` に積む。gtag は各要素を
 * `arguments` オブジェクトとして読むため、配列リテラルではなく arguments をそのまま渡す。
 */
export function pushGa4Event(name: string, params: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  const queue = (window.dataLayer = window.dataLayer ?? []);
  function gtag(..._args: unknown[]): void {
    queue.push(arguments);
  }
  gtag('event', name, params);
}
