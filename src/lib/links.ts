// 外部リンクの正本。複数箇所からの参照で URL の綴りがドリフトしないよう集約する
// （文言正本 labels.ts / 法務正本 legal.ts / 内部ルート正本 nav.ts と同じ「散らさない」方針）。
// 内部ルート（/guide 等）は nav.ts の PAGES を参照する（ここには置かない）。

/** 農林水産省「食事バランスガイド」公式ページ。区分・SV・料理例の出典（事実は利用可）。 */
export const MAFF_BALANCE_GUIDE_URL = 'https://www.maff.go.jp/j/balance_guide/';
