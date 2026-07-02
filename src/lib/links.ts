// 外部・内部リンクの正本。複数箇所からの参照で URL 綴りやアンカー id がドリフトしないよう集約する
// （文言正本 labels.ts / 法務正本 legal.ts と同じ「散らさない」方針）。

/** 農林水産省「食事バランスガイド」公式ページ。区分・SV・料理例の出典（事実は利用可）。 */
export const MAFF_BALANCE_GUIDE_URL = 'https://www.maff.go.jp/j/balance_guide/';

/** 読み物トップ「食事バランスガイドとは」節の id。/app の解説リンクの着地先と共有する。 */
export const GUIDE_ANCHOR_ID = 'food-balance-guide';
