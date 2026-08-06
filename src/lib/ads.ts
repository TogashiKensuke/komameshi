// AdSense 広告配信の設定を一元管理する（#17）。方式の正本は docs/decisions/0003（CMP は Google 純正・
// ダッシュボード側。コードで自作同意管理は書かない）。読み物ページ中心に控えめ配置する。
//
// パブリッシャー ID は親ドメイン gatowostudio.com 共通の固定・公開値なので定数で直書きする（ikezu ADR-0001）。
// 変動しない値を env に隠すとセット漏れで静かに本番無広告になる（devil FUNDAMENTAL・殿判断 2026-07-03 で
// env→定数へ）。配信の on/off は「slot が発行済みか」の 1 軸で決める: 変動する slot だけを env に置き、未設定なら
// loader も広告枠も出ない（殿がダッシュボードで CMP を公開し slot を発行して env をセットするまで出さない）。
// 「CMP 公開を slot セットより先に」の順序は docs/deploy.md で担保する（コードでは強制できないため）。

import { isConfigured, normalizePublicEnv } from './env';

/** AdSense パブリッシャー ID（親ドメイン共通の固定・公開値）。 */
export const ADSENSE_CLIENT = 'ca-pub-3511287061760981';

/** 読み物本文用の広告ユニット slot（ダッシュボード発行の変動値）。前後空白は使用前に落とす。 */
export const ADSENSE_SLOT_ARTICLE = normalizePublicEnv(import.meta.env.PUBLIC_ADSENSE_SLOT_ARTICLE);

/** ツール画面(/app)用の広告ユニット slot（#15）。読み物とは別ユニットにする。前後空白は落とす。 */
export const ADSENSE_SLOT_APP = normalizePublicEnv(import.meta.env.PUBLIC_ADSENSE_SLOT_APP);

/** loader スクリプトの src。pub は固定なので定数として組み立てる。 */
export const ADSENSE_LOADER_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;

/**
 * slot が実値（前後空白を除いて非空）か＝広告を出すかの唯一の判定。
 * 判定の実体は lib/env の isConfigured（GA4 側と同じ機構。実装とテストを1本にしてある）。
 */
export const hasAdSlot = isConfigured;

/** 読み物で配信が有効か（loader を出すか / 広告枠を描くか）。記事 slot が発行済みのときだけ true。 */
export const adsEnabled = hasAdSlot(ADSENSE_SLOT_ARTICLE);

/** ツール画面(/app)で配信が有効か（#15）。/app 用 slot が発行済みのときだけ true。 */
export const adsEnabledApp = hasAdSlot(ADSENSE_SLOT_APP);

/** 広告枠に添える識別ラベル（誤クリック防止・規約対応。ADR-0003）。 */
export const AD_LABEL = '広告';
