import { PAGES } from './nav';
import { PUBLISHER_NAME, SITE_NAME } from './site';

// 構造化データ（JSON-LD）と SEO 用の共有値の正本。読み物ページの Article スキーマの骨組みを1本化し、
// guide/kitchen で逐語重複させない（DRY）。運営者 entity はプラポリ（privacy.astro「本サイトは gatowostudio が運営します」）と揃える。

/** 運営者（publisher / author）。Article の author/publisher に使う。プラポリの運営者記載と一致させる。 */
const PUBLISHER = {
  '@type': 'Organization',
  name: PUBLISHER_NAME,
  url: 'https://gatowostudio.com',
} as const;

/**
 * 読み物の**更新日**（YYYY-MM-DD）。全記事共通で、本文に手を入れたら上げる。
 *
 * **公開日はここに置かない**。以前は datePublished の既定値も兼ねていたため、更新日を上げるたびに
 * 引数を渡していない既存記事の公開日まで前へずれていた（reviewer 指摘 2026-08-03）。公開日は
 * ページ単位で lib/nav の ReadingPage.published が持ち、articleJsonLd は必ず受け取る。
 */
export const CONTENT_UPDATED = '2026-11-12';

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
    // 更新日が公開日より前にならないようにする（CONTENT_UPDATED より後に公開したページ＝料理別ページ等）。
    dateModified: datePublished > CONTENT_UPDATED ? datePublished : CONTENT_UPDATED,
  };
}

/** パンくずの1段。href はサイト内ルート（nav.ts の PAGES.*.href）。 */
export interface BreadcrumbStep {
  name: string;
  href: string;
}

/**
 * BreadcrumbList（#40）。検索結果の URL 表示がパンくずになる。site は Astro.site（astro.config の site）を渡す
 * （このモジュールにドメインを書くと astro.config と二重持ちになるため）。
 */
export function breadcrumbJsonLd(steps: BreadcrumbStep[], site: URL): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: step.name,
      item: new URL(step.href, site).href,
    })),
  };
}

/** ホーム › そのページ、の2段のパンくず。記事（ArticleLayout）と計算ページが使う。 */
export function pageBreadcrumbJsonLd(page: BreadcrumbStep, site: URL): object {
  return breadcrumbJsonLd([{ name: PAGES.home.nav, href: PAGES.home.href }, page], site);
}

/**
 * WebSite（#40）。トップにだけ置く。Google が検索結果に出す「サイト名」の手がかりになる。
 * SearchAction（サイト内検索ボックス）は付けない: サイト内検索が無く、Google も 2024 年に表示をやめている。
 */
export function websiteJsonLd(site: URL): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: new URL('/', site).href,
    inLanguage: 'ja',
    publisher: PUBLISHER,
  };
}

/**
 * 複数の JSON-LD を1つの <script> にまとめる（@graph）。BaseLayout は jsonLd を1つしか受け取らないので、
 * 記事の Article とレイアウトが足すパンくずを束ねるときに使う。各ノードの @context は外側の1つに寄せる。
 */
export function jsonLdGraph(...nodes: object[]): object {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes.map((node) => {
      const { '@context': _context, ...rest } = node as Record<string, unknown>;
      return rest;
    }),
  };
}
