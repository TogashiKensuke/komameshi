// サイトそのものの識別（名前・ホスト）の正本。タイトル・構造化データ・共有画像の出所表示が共有する。
// astro.config.mjs の site（canonical・sitemap の基準）とは同じ値を持つ。ドメインを変えるときは両方を直す。

/** サイト名。<title> の接尾辞・og:site_name・WebSite の name・共有画像のロゴ文字。 */
export const SITE_NAME = 'komameshi';

/** 運営者名。記事の署名・構造化データの author/publisher・運営者情報ページ・プラポリの運営者記載と揃える。 */
export const PUBLISHER_NAME = 'gatowostudio';

/** 配信ホスト（共有画像の下端に入れる「どこで作った画像か」の表示）。 */
export const SITE_HOST = 'komameshi.gatowostudio.com';
