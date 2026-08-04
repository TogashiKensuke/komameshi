// 法的表記の文言（正本は docs/spec.md §10・§11）。フッター(Disclaimer)・初回バナー(DisclaimerNotice)・
// プライバシーポリシーで共用し、二重管理を避ける（#8）。
//
// 【表示文言をどのファイルに置くかの規則】（craftsman 指摘 2026-08-03。増やすときはこれに従う）
// 法令・規約で掲示が決まっている文字列は3つに分かれている。境界は「**何がその文言を要求しているか**」:
// - legal.ts（ここ）… サイト全体に及ぶ表示義務。ディスクレーマ（spec §11）と、
//                     特定の提携先の規約が指定する主文（Amazon の指定文言など）
// - affiliate.ts   … アフィリエイト**という行為**に伴う表示。ステマ規制の PR 表記（PR_NOTICE）
// - ads.ts         … 広告**枠**に伴う表示。枠の識別ラベル（AD_LABEL）
// 迷ったら「提携先が変わったら文言も変わるか？」で判断する。変わるなら legal.ts、
// 変わらない（どのASPでも同じ）なら affiliate.ts。楽天など別 ASP の指定主文は legal.ts に足す。

/** ディスクレーマの必須4項目（spec §11）。フッターと初回バナーで同じ文言を使う。 */
export const DISCLAIMER_ITEMS: readonly string[] = [
  '本ツールは、健康な方の健康づくりの参考にする「非公式ツール」です（政府公認・公式のものではありません）。',
  '医師・管理栄養士から食事指導を受けている方は、その指導を優先してください。',
  'SV（つ）やエネルギーは目安です。特定の効果・効能を保証するものではありません。',
  '妊娠・授乳中の方や成長期のお子さまは、適量が異なります。',
];

// Amazonアソシエイト表記（spec §10）。現時点はアフィリンク未掲載なので「参加者」の事実表明に留める。
// リンクを実掲載する P5 では、規約の指定文言「Amazonのアソシエイトとして、komameshi は適格販売により
// 収入を得ています。」を**リンク近傍**に主文として置く（フッター先出しだけでは不足・ステマ規制対応も #1/P5）。
export const AMAZON_ASSOCIATE_NOTICE =
  'komameshi は Amazonアソシエイト・プログラムの参加者です（対象ページで商品を紹介し、適格販売により収入を得ることがあります）。';

/** 初回バナーの dismiss を記録する localStorage キー。 */
export const NOTICE_STORAGE_KEY = 'komameshi:notice-dismissed';

/** 初回バナーを出すか（純関数・テスト可能）。一度閉じたら再表示しない。 */
export function shouldShowNotice(stored: string | null): boolean {
  return stored !== '1';
}
