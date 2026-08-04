// サイト内ページ（内部ルート）の正本。ヘッダのナビ・読み物どうしの相互リンク・トップの読み物カード・
// フッターの法的リンクがすべてここを参照し、ルートやラベルのドリフトを防ぐ（外部リンク正本 links.ts /
// 文言正本 labels.ts と同じ「散らさない」方針）。href はビルド時に静的な内部リンクとして焼き込まれる（SSG）。
//
// 末尾スラッシュの方針: 読み物（/guide/ 等）は directory ビルドの実 URL に合わせて末尾スラッシュ付きで持つ。
// こうすると内部リンクが Netlify の /guide → /guide/ の 301（1ホップ）を踏まず 200 へ直行する（#18）。
// 例外は2つ — ホームは '/'、ツールは '/app'（netlify.toml が /app を 200 で rewrite し、PWA の start_url と
// 同一に保つため末尾スラッシュを付けない）。この不揃いは isNavActive が吸収する（正規化の詳細は同関数の doc）。
//
// BaseLayout・ArticleLayout はアクティブ/自己除外の判定を isNavActive へ一任し、各所で path 比較を手書きしない。

/** ヘッダのナビ項目（全ページ共通）。ホーム・ツールもこれだけを持つ。 */
export interface NavItem {
  /** 内部ルート（＝HTML に焼き込む実リンク）。末尾スラッシュの規約と例外はファイル冒頭を参照。 */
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
  /**
   * 公開日（ISO YYYY-MM-DD）。Article JSON-LD の datePublished になる。**ページごとに持つ**のが要点で、
   * 以前は lib/seo の CONTENT_UPDATED（全記事共通の更新日）を既定値にしていたため、更新日を上げるたびに
   * 既存記事の公開日まで前へずれていた（reviewer 指摘 2026-08-03。実際に guide/kitchen-tools が
   * 2026-07-03 公開なのに 2026-08-03 と申告していた）。更新日は CONTENT_UPDATED、公開日はここ、と分ける。
   */
  published: string;
}

// 各ページ定義。読み物ページ側では PAGES.<key>.title を h1・タイトルに渡す（ページ内で文言を二重持ちしない）。
export const PAGES = {
  home: { href: '/', nav: 'ホーム' } satisfies NavItem,
  guide: {
    href: '/guide/',
    nav: '解説',
    title: '食事バランスガイドとは',
    blurb: '5区分と「つ（SV）」の数え方、目標SVの目安をやさしく解説します。',
    published: '2026-07-03',
  } satisfies ReadingPage,
  examples: {
    href: '/examples/',
    // dishes（料理から引く）と対で「区分から引く」ことを示す。両ページの守備範囲の違いは
    // 各ページ本文の出典注記を参照（拡大図＝5区分すべて / 早見表＝料理100品）。
    nav: '区分から',
    title: '料理例：この料理で「何つ」？',
    blurb: '5区分ごとに「1つ＝この料理」の目安を一覧にまとめました。牛乳・乳製品や果物もこちら。',
    published: '2026-07-03',
  } satisfies ReadingPage,
  dishes: {
    href: '/dishes/',
    // ナビ名は「区分から（examples）／料理から（dishes）」の対で引き方の違いを示す。
    // 「逆引き」は開発側の語で検索者の語彙に無い（devil 指摘 2026-08-03）。
    nav: '料理から',
    title: 'この料理は何つ？ 料理別「つ（SV）」早見表',
    // 早見表は料理の表なので果物が無い（牛乳・乳製品は5品ある）。「5区分」とも「主食・副菜・主菜」とも
    // 名乗らず区分の列挙自体を避ける。過大にも過小にもならない書き方（devil 指摘 2026-08-03）。
    blurb: 'カレーライスも丼ものも。料理名から「つ（SV）」の内訳を引ける、公式早見表の100品。',
    published: '2026-08-03',
  } satisfies ReadingPage,
  sideDishes: {
    href: '/side-dishes/',
    // 「区分から/料理から」が数える側、こちらは**足りないときに動く側**。道具（kitchen）はその手段を
    // 支える物なので、ナビでも side-dishes → kitchen の順に置いて手段→道具の流れにする。
    // ラベルに区分名（'副菜'）を使わないこと: CATEGORY_LABELS.fukusai と同一文字列になり、隣が
    // 「区分から」なので**区分の一覧ページに見える**（しかも本ページ自身が本文に副菜チップを描画する）。
    // 動作を示す語にして、参照系（区分から／料理から）と実践系（あと1品／道具）の対比を読ませる
    // （craftsman・devil 指摘 2026-08-04）。
    nav: 'あと1品',
    title: '副菜が足りない日に、あと1つ増やす方法',
    // 「いちばん足りない区分」とは書かない。早見表からは導けず、公的統計の裏も取っていないのに、
    // アフィリの受け皿になるページだけが優良性を断定する形になっていた（devil 指摘 2026-08-04）。
    blurb: '副菜を「あと1つ」足すための具体策を、手間のかからない順に7つ。',
    published: '2026-08-04',
  } satisfies ReadingPage,
  kitchen: {
    href: '/kitchen-tools/',
    nav: '道具',
    title: '作り置き副菜に便利な調理器具',
    blurb: '不足しがちな副菜を無理なく1つ増やすための、道具えらびのヒント。',
    published: '2026-07-03',
  } satisfies ReadingPage,
  app: { href: '/app', nav: 'ツール' } satisfies NavItem,
  // フッターの法的リンク（全ページに出るが、ヘッダの SITE_NAV には含めない）。末尾スラッシュ付き＝directory ビルドの実 URL。
  privacy: { href: '/privacy/', nav: 'プライバシーポリシー' } satisfies NavItem,
};

/** ヘッダのサイトナビ（左＝読み物、右端＝ツール、の並び）。全ページのヘッダで共有する。 */
export const SITE_NAV: readonly NavItem[] = [
  PAGES.home,
  PAGES.guide,
  PAGES.examples,
  PAGES.dishes,
  PAGES.sideDishes,
  PAGES.kitchen,
  PAGES.app,
];

/** 読み物ページ（ホーム・ツールを除く）。相互リンク・トップの読み物カードで回す。 */
export const READING_PAGES: readonly ReadingPage[] = [
  PAGES.guide,
  PAGES.examples,
  PAGES.dishes,
  PAGES.sideDishes,
  PAGES.kitchen,
];

/**
 * ナビ項目が現在のパスに対して active か。ホームは完全一致、ツールと読み物は自身と配下（/app/... 等）を含む。
 * href・path とも末尾スラッシュを剥がして比較するので、/guide でも /guide/ でも（dev でも本番 directory
 * ビルドでも）同じ判定になる。ヘッダのアクティブ表示と、ArticleLayout の「自ページを相互リンクから除外」が使う。
 */
export function isNavActive(href: string, path: string): boolean {
  const trimTrailingSlash = (route: string) =>
    route.length > 1 && route.endsWith('/') ? route.slice(0, -1) : route;
  const base = trimTrailingSlash(href);
  const current = trimTrailingSlash(path);
  if (base === '/') return current === '/';
  return current === base || current.startsWith(`${base}/`);
}
