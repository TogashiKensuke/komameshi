// **このファイルは import を持たない**（lib/og.ts 経由で scripts/generate-og.mjs が Node の型除去で直接読むため。
// Node は拡張子の無い相対 import を解決できないので、値の import を1つでも足すと `pnpm og` が壊れる）。
//
// サイト内ページ（内部ルート）の正本。ヘッダのナビ・記事末尾の関連記事・トップの読み物カード・
// フッターの法的リンクがすべてここを参照し、ルートやラベルのドリフトを防ぐ（外部リンク正本 links.ts /
// 文言正本 labels.ts と同じ「散らさない」方針）。href はビルド時に静的な内部リンクとして焼き込まれる（SSG）。
//
// 末尾スラッシュの方針: 読み物（/guide/ 等）は directory ビルドの実 URL に合わせて末尾スラッシュ付きで持つ。
// こうすると内部リンクが Netlify の /guide → /guide/ の 301（1ホップ）を踏まず 200 へ直行する（#18）。
// 例外は2つ — ホームは '/'、ツールは '/app'（netlify.toml が /app を 200 で rewrite し、PWA の start_url と
// 同一に保つため末尾スラッシュを付けない）。この不揃いは isNavActive が吸収する（正規化の詳細は同関数の doc）。
//
// path の比較は各所で手書きしない: ヘッダのアクティブ判定は isNavActive（配下も含む）、
// 「このページはどの記事か」の特定は isSamePath（配下を含まない）を使う。

/** ヘッダのナビ項目（全ページ共通）。ホーム・ツールもこれだけを持つ。 */
export interface NavItem {
  /** 内部ルート（＝HTML に焼き込む実リンク）。末尾スラッシュの規約と例外はファイル冒頭を参照。 */
  href: string;
  /** ヘッダのナビに出す短いラベル。 */
  nav: string;
}

/** 読み物ページ。ナビ項目に加えて、見出し（h1／SEOタイトル）と関連記事・カード用の1行説明を持つ。 */
export interface ReadingPage extends NavItem {
  /** 見出し（h1）兼 SEO タイトル。読み物ページはこの値を h1・タイトルの唯一の出所にする。 */
  title: string;
  /** 関連記事・記事一覧・トップの読み物カードに添える1行説明。 */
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
    // 検索語（#33・2026-11 の Search Console）: 「食事 バランス ガイド」「主食 主菜 副菜」で表示されている。
    // 区分名を題に入れて、何が分かるページかを検索結果で示す。
    title: '食事バランスガイドとは？主食・副菜・主菜の「つ（SV）」と1日の目安',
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
    // 「料理名＋何つ／SV」の検索に合わせ、早見表であることを先頭に出す（#33）。
    title: '料理別「つ（SV）」早見表：この料理は主食・副菜・主菜の何つ？',
    // 料理別ページ（#31）のパンくず・本文リンクで使う短い名前（題が長いので）。
    short: '料理別「つ（SV）」早見表',
    // 早見表は料理の表なので果物が無い（牛乳・乳製品は5品ある）。「5区分」とも「主食・副菜・主菜」とも
    // 名乗らず区分の列挙自体を避ける。過大にも過小にもならない書き方（devil 指摘 2026-08-03）。
    blurb: 'カレーライスも丼ものも。料理名から「つ（SV）」の内訳を引ける、農林水産省の早見表の100品。',
    published: '2026-08-03',
  } satisfies ReadingPage & { short: string },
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
  juice: {
    href: '/juice/',
    // 「飲み物」は区分名（CATEGORY_LABELS）と衝突しない語。ジュース・スムージーを1語で束ねる。
    nav: '飲み物',
    title: '野菜ジュース・果汁100%ジュースは「何つ」？',
    // スムージーは公式に規定が無いので、blurb で「数え方が決まっている」と読ませない書き方にする。
    blurb: '飲んだ量の半分で数える公式の規則と、規定が無いスムージーの扱い。',
    published: '2026-08-04',
  } satisfies ReadingPage,
  kitchen: {
    href: '/kitchen-tools/',
    nav: '道具',
    title: '作り置き副菜に便利な調理器具',
    blurb: '不足しがちな副菜を無理なく1つ増やすための、道具えらびのヒント。',
    published: '2026-07-03',
  } satisfies ReadingPage,
  // SV計算ページ（#29）。記事ではなく道具なので ReadingPage にしない（ArticleLayout・deploy.md の読み物列挙の
  // 対象外）。h1 と SEO タイトルは title を唯一の出所にする。ヘッダ（SITE_NAV）の固定5項目の1つ（#21・#28）。
  calculator: {
    href: '/calculator/',
    nav: 'SV計算',
    title: '食事バランスガイドのSV計算：料理を選ぶだけで1日の「つ」を合計',
  } satisfies NavItem & { title: string },
  // 印刷用1週間シート（#42）。性別・年齢・活動量から自分の目安が出るので、読み物の「自分の目安」の案内先でもある（#79）。
  weeklySheet: { href: '/weekly-sheet/', nav: '印刷用1週間シート' } satisfies NavItem,
  // 読み物の一覧（#21）。ヘッダを固定5項目にしたので、ヘッダに出ない読み物の入口になる。
  articles: { href: '/articles/', nav: '読み物一覧', title: '読み物一覧' } satisfies NavItem & {
    title: string;
  },
  app: { href: '/app', nav: 'ツール' } satisfies NavItem,
  // フッターの法的リンク（全ページに出るが、ヘッダの SITE_NAV には含めない）。末尾スラッシュ付き＝directory ビルドの実 URL。
  privacy: { href: '/privacy/', nav: 'プライバシーポリシー' } satisfies NavItem,
  // 運営者情報（#34）。記事の署名からリンクし、フッターにも出す（ヘッダには出さない）。
  about: { href: '/about/', nav: '運営者情報' } satisfies NavItem,
};

/**
 * 読み物ページ（ホーム・ツールを除く）。記事一覧（/articles/）・トップの読み物カード・deploy.md の公開前チェックが
 * 全件を使う。ヘッダ（SITE_NAV）と記事末尾の関連記事（relatedPages）は全件ではない（#21）。
 */
export const READING_PAGES: readonly ReadingPage[] = [
  PAGES.guide,
  PAGES.examples,
  PAGES.dishes,
  PAGES.sideDishes,
  PAGES.juice,
  PAGES.kitchen,
];

/**
 * ヘッダのサイトナビ（#21 で固定5項目にした）。記事を何本足してもここは増やさない:
 * 読み物が8項目まで増えて横スクロールでも収まらなくなり、ナビの都合で記事のラベルを削る事態が続いたため。
 * 載せるのは入口になる柱だけ（解説・料理から・SV計算・ツール）。ほかの読み物は記事一覧（/articles/）と
 * トップのカード・記事末尾の関連記事から辿る。
 */
export const SITE_NAV: readonly NavItem[] = [PAGES.home, PAGES.guide, PAGES.dishes, PAGES.calculator, PAGES.app];

/** PAGES のうち読み物（ReadingPage）のキー。PAGES から導くので、記事を足して RELATED を書き忘れると型エラーになる。 */
type ReadingKey = {
  [K in keyof typeof PAGES]: (typeof PAGES)[K] extends ReadingPage ? K : never;
}[keyof typeof PAGES];

/**
 * 記事末尾の「関連するページ」に並べる記事（#21）。全記事が全記事へリンクする完全グラフをやめ、内容のつながる記事だけを
 * 並べる（ピラー → 深掘りの向きを読者と検索エンジンに伝える）。どの記事も1本以上から参照されることは
 * nav.test.ts が確かめる（孤立した記事を作らない）。
 */
const RELATED: Record<ReadingKey, readonly ReadingKey[]> = {
  guide: ['examples', 'dishes'],
  examples: ['guide', 'dishes'],
  dishes: ['examples', 'sideDishes'],
  sideDishes: ['kitchen', 'juice'],
  juice: ['sideDishes', 'examples'],
  kitchen: ['sideDishes'],
};

/** その読み物の関連記事。読み物以外（トップ・計算ページ等）や未知の href は空。 */
export function relatedPages(href: string): readonly ReadingPage[] {
  const key = (Object.keys(RELATED) as ReadingKey[]).find((k) => PAGES[k].href === href);
  return key ? RELATED[key].map((k) => PAGES[k]) : [];
}

/**
 * ナビ項目が現在のパスに対して active か。ホームは完全一致、ツールと読み物は自身と配下（/app/... 等）を含む。
 * href・path とも末尾スラッシュを剥がして比較するので、/guide でも /guide/ でも（dev でも本番 directory
 * ビルドでも）同じ判定になる。ヘッダのアクティブ表示が使う（自ページの特定は isSamePath）。
 */
export function isNavActive(href: string, path: string): boolean {
  const base = trimTrailingSlash(href);
  const current = trimTrailingSlash(path);
  if (base === '/') return current === '/';
  return current === base || current.startsWith(`${base}/`);
}

/**
 * href と path が同じページか（配下は含まない）。末尾スラッシュの有無は問わない。
 * 料理別ページ（/dishes/<slug>/）を早見表（/dishes/）と同じ記事として扱わないために使う。
 */
export function isSamePath(href: string, path: string): boolean {
  return trimTrailingSlash(href) === trimTrailingSlash(path);
}

function trimTrailingSlash(route: string): string {
  return route.length > 1 && route.endsWith('/') ? route.slice(0, -1) : route;
}
