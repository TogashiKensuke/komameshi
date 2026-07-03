// 構造化データ（JSON-LD）と SEO 用の共有値の正本。読み物ページの Article スキーマの骨組みを1本化し、
// guide/kitchen で逐語重複させない（DRY）。運営者 entity はプラポリ（privacy.astro「本サイトは gatowostudio が運営します」）と揃える。

/** 運営者（publisher / author）。Article の author/publisher に使う。プラポリの運営者記載と一致させる。 */
const PUBLISHER = {
  '@type': 'Organization',
  name: 'gatowostudio',
  url: 'https://gatowostudio.com',
} as const;

/**
 * 読み物の公開・更新日（YYYY-MM-DD）。現状は全記事一括で扱う（記事ごとに分けたくなったら引数化する）。
 * ここを唯一の出所にして、各ページの Article JSON-LD がバラバラの日付を持たないようにする。
 */
export const CONTENT_UPDATED = '2026-07-03';

/**
 * 読み物記事の Article JSON-LD を組む。headline/description に加え author・publisher・日付を必ず持たせる
 * （これらが無い Article はリッチリザルトを生まず装飾に留まるため。devil STRUCTURAL 指摘 2026-07-03）。
 */
export function articleJsonLd(
  headline: string,
  description: string,
  datePublished: string = CONTENT_UPDATED,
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
