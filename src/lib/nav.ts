// サイト内ページ（内部ルート）の正本。ヘッダのナビ・読み物どうしの相互リンク・トップの読み物カードが
// すべてここを参照し、ルートやラベルのドリフトを防ぐ（外部リンク正本 links.ts / 文言正本 labels.ts と同じ「散らさない」方針）。
// href はビルド時に静的な内部リンクとして焼き込まれる（SSG）。
//
// アクティブ判定 isNavActive は SSG で各 HTML に焼き込まれる（ルート同士は互いに素な前提。
// directory ビルドの末尾スラッシュ /guide/ と dev の /guide の両方を吸収する）。BaseLayout・
// ArticleLayout は判定をこの関数へ一任し、各所で path 比較を手書きしない。

/** ヘッダのナビ項目（全ページ共通）。ホーム・ツールもこれだけを持つ。 */
export interface NavItem {
  /** 内部ルート（末尾スラッシュなしで統一。active 判定は isNavActive が両表記を吸収する）。 */
  href: string;
  /** ヘッダのナビに出す短いラベル。 */
  nav: string;
}

/** 読み物ページ。ナビ項目に加えて、見出し（h1／SEOタイトル）と相互リンク・カード用の1行説明を持つ。 */
export interface ReadingPage extends NavItem {
  /** 見出し（h1）兼 SEO タイトル。読み物ページはこの値を h1・タイトルの唯一の出所にする。 */
  title: string;
  /** 相互リンク・トップの読み物カードに添える1行説明。 */
  blurb: string;
}

// 各ページ定義。読み物ページ側では PAGES.<key>.title を h1・タイトルに渡す（ページ内で文言を二重持ちしない）。
export const PAGES = {
  home: { href: '/', nav: 'ホーム' } satisfies NavItem,
  guide: {
    href: '/guide',
    nav: '解説',
    title: '食事バランスガイドとは',
    blurb: '5区分と「つ（SV）」の数え方、目標SVの目安をやさしく解説します。',
  } satisfies ReadingPage,
  examples: {
    href: '/examples',
    nav: '料理例',
    title: '料理例：この料理で「何つ」？',
    blurb: '5区分ごとに「1つ＝この料理」の目安を一覧にまとめました。',
  } satisfies ReadingPage,
  kitchen: {
    href: '/kitchen-tools',
    nav: '道具',
    title: '作り置き副菜に便利な調理器具',
    blurb: '不足しがちな副菜を無理なく1つ増やすための、道具えらびのヒント。',
  } satisfies ReadingPage,
  app: { href: '/app', nav: 'ツール' } satisfies NavItem,
};

/** ヘッダのサイトナビ（左＝読み物、右端＝ツール、の並び）。全ページのヘッダで共有する。 */
export const SITE_NAV: readonly NavItem[] = [
  PAGES.home,
  PAGES.guide,
  PAGES.examples,
  PAGES.kitchen,
  PAGES.app,
];

/** 読み物ページ（ホーム・ツールを除く）。相互リンク・トップの読み物カードで回す。 */
export const READING_PAGES: readonly ReadingPage[] = [PAGES.guide, PAGES.examples, PAGES.kitchen];

/**
 * ナビ項目が現在のパスに対して active か。ホームは完全一致、ツールと読み物は自身と配下（/app/... 等）を含む。
 * directory ビルドの末尾スラッシュ（/guide/）にも一致する（`path.startsWith(href + '/')` が吸収）。
 * ヘッダのアクティブ表示と、ArticleLayout の「自ページを相互リンクから除外」の両方がこれを使う。
 */
export function isNavActive(href: string, path: string): boolean {
  if (href === '/') return path === '/';
  return path === href || path.startsWith(`${href}/`);
}
