// 乾物の重量変化率と、「副菜1つ（約70g）にするのに要る乾燥の量」の計算（#80）。
// 増え方は乾物ごとに約6〜12倍と差が大きいので、1つの倍率でまとめて案内しない。

/** 重量変化率の出典の資料名・URL・確認日。PDF は改訂で URL が変わるので、掲載ページを指す。 */
export const DRIED_FOOD_SOURCE = {
  name: '文部科学省「日本食品標準成分表（八訂）増補2023年」電子書籍（第2章を除く）の表12（重量変化率）',
  url: 'https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html',
  checkedAt: '2026-12-28',
} as const;

export interface DriedFood {
  name: string;
  /** 重量変化率の行の調理法。同じ食品でも調理法で値が変わるので、量と必ず一緒に見せる。 */
  method: string;
  /** 成分表の食品番号。 */
  foodNumber: string;
  /** 重量変化率（調理前を100としたときの調理後の重さ・%）。 */
  weightChangePercent: number;
}

/**
 * 読み物で量を案内する乾物。切り干し大根の「油いため」（06335）は350%、
 * あらげきくらげの「ゆで」（08005）は490%で、下の行とは別の値なので取り違えないこと。
 */
export const DRIED_FOODS: readonly DriedFood[] = [
  { name: '切り干し大根', method: 'ゆで', foodNumber: '06334', weightChangePercent: 560 },
  { name: '素干しのわかめ', method: '水戻し', foodNumber: '09041', weightChangePercent: 590 },
  { name: 'カットわかめ', method: '熱湯でさっと加熱', foodNumber: '09058', weightChangePercent: 1173 },
  { name: 'きくらげ', method: 'ゆで', foodNumber: '08007', weightChangePercent: 1000 },
];

/** 副菜1つ分の主材料の重さ（g）。農林水産省の「主材料の重量約70g」に合わせる。 */
export const FUKUSAI_SERVING_GRAMS = 70;

/** 調理後に副菜1つ分になる、乾燥状態の重さ（g）。目安として示すので整数に丸める。 */
export function driedGramsForServing(food: DriedFood): number {
  return Math.round((FUKUSAI_SERVING_GRAMS * 100) / food.weightChangePercent);
}
