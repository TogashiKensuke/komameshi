// 構造化データ（JSON-LD）と SEO 用の共有値の正本。読み物ページの Article スキーマの骨組みを1本化し、
// guide/kitchen で逐語重複させない（DRY）。運営者 entity はプラポリ（privacy.astro「本サイトは gatowostudio が運営します」）と揃える。

/** 運営者（publisher / author）。Article の author/publisher に使う。プラポリの運営者記載と一致させる。 */
const PUBLISHER = {
  '@type': 'Organization',
  name: 'gatowostudio',
  url: 'https://gatowostudio.com',
} as const;

/**
 * 読み物の**更新日**（YYYY-MM-DD）。全記事共通で、本文に手を入れたら上げる。
 *
 * **公開日はここに置かない**。以前は datePublished の既定値も兼ねていたため、更新日を上げるたびに
 * 引数を渡していない既存記事の公開日まで前へずれていた（reviewer 指摘 2026-08-03）。公開日は
 * ページ単位で lib/nav の ReadingPage.published が持ち、articleJsonLd は必ず受け取る。
 */
export const CONTENT_UPDATED = '2026-08-04';

/**
 * 読み物記事の Article JSON-LD を組む。headline/description に加え author・publisher・日付を必ず持たせる
 * （これらが無い Article はリッチリザルトを生まず装飾に留まるため。devil STRUCTURAL 指摘 2026-07-03）。
 * datePublished は**必須**。既定値を持たせると、更新日を上げたときに黙って公開日がずれる。
 */
export function articleJsonLd(
  headline: string,
  description: string,
  datePublished: string,
): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description,
    inLanguage: 'ja',
    author: PUBLISHER,
    publisher: PUBLISHER,
    datePublished,
    dateModified: CONTENT_UPDATED,
  };
}
