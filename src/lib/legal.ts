// 法的表記の文言（正本は docs/spec.md §10・§11）。フッター(Disclaimer)・初回バナー(DisclaimerNotice)・
// プライバシーポリシーで共用し、二重管理を避ける（#8）。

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
