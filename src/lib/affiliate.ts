// アフィリエイトリンクの規約・計測の正本（文言正本 legal.ts / 外部リンク正本 links.ts と同じ「散らさない」方針）。
//
// なぜ1箇所に集めるか: 開示表記・rel・計測はどれも**付け忘れた1本**が規約違反や計測欠損になる種類のもので、
// 各ページで手書きすると必ず漏れる。リンクは AffiliateLink.astro 経由でのみ張り、値はここだけが持つ。
//
// 【UTM は付けない】utm_* は**遷移先**の解析が読むパラメータで、遷移先（Amazon・ASP）は当方に数値を返さない。
// 「どのページのどの導線が**押されたか**」は下の GA4 イベントで自サイト側に記録する。**売上（成果）は
// 記録できない**ので、導線別に成果を見るには ASP 側のトラッキング ID を導線ごとに分ける必要がある
// （#16 でリンクを貼る前に命名規則を決める。docs/deploy.md 参照）。ASP 独自のトラッキングパラメータは
// リンク URL 自体に含めて渡す。

import { analyticsEnabled, pushGa4Event } from './analytics';

/** GA4 のイベント名。どの導線が押されたかを自サイト側で記録する唯一の経路。 */
export const AFFILIATE_CLICK_EVENT = 'affiliate_click';

/**
 * アフィリンクに必ず付ける rel。
 * - sponsored: 対価を伴うリンクであることの申告（Google の指定）
 * - nofollow : sponsored 非対応クローラ向けの保険
 * - noopener : target="_blank" と対で開く先からの window.opener 参照を断つ
 */
export const AFFILIATE_REL = 'sponsored nofollow noopener';

/**
 * ステマ規制（景表法）の PR 表記。**ページ冒頭の目立つ位置**に置くことが要件で、
 * 極小フォント・低コントラストでの掲示は不可（AffiliateNotice.astro が視認性を担保する）。
 * Amazon の規約指定主文は別枠（legal.ts の AMAZON_ASSOCIATE_NOTICE をリンク近傍に置く）。
 */
export const PR_NOTICE = '※本ページには広告（アフィリエイトリンク）が含まれます。';

/** GA4 に送るクリックイベントのパラメータ。 */
export interface AffiliateClickParams {
  /**
   * 案件の slug（`AffiliateProgram.slug`）。GA4 の集計主キー。
   * **表示名ではない**——表示名は編集で変わるので、集計キーに使うと系列が静かに割れる。
   * 広告主の識別は別フィールド（`AffiliateProgram.advertiser`）が持つ。
   */
  program: string;
  /** ASP（`AffiliateMerchant` = 'a8' | 'rentracks'）。 */
  merchant: string;
  /** 導線の置き場所（例 kitchen-tools:ziptop）。`affiliatePlacement` が組み立てる。 */
  placement: string;
}

/**
 * リンク要素の data 属性からイベントパラメータを組む（純関数・DOM 非依存）。
 * program が無いリンクは計測対象にしない（null を返す）＝ 属性の付け忘れを黙って「不明」で数えない。
 */
export function affiliateClickParams(
  data: Partial<Record<'program' | 'merchant' | 'placement', string>>,
): AffiliateClickParams | null {
  const program = data.program?.trim();
  if (!program) return null;
  return {
    program,
    merchant: data.merchant?.trim() || 'unknown',
    placement: data.placement?.trim() || 'unknown',
  };
}

// 計測用 data 属性の綴りは、書く側（AffiliateLink の <a>）と読む側（委譲リスナ）で必ず一致していなければ
// ならないが、片方だけ変えても型検査もビルドも通ってしまい**計測だけが静かに死ぬ**。綴りをここに1本化し、
// 両側がこの定数から導く（reviewer MAJOR 指摘 2026-08-03）。
const DATA_ATTR_PREFIX = 'data-affiliate-';
const DATA_ATTRS = {
  program: `${DATA_ATTR_PREFIX}program`,
  merchant: `${DATA_ATTR_PREFIX}merchant`,
  placement: `${DATA_ATTR_PREFIX}placement`,
} as const;

/**
 * GA4 の placement 次元を組み立てる唯一の入口。`<ページのslug>:<案件のslug>` の形に固定する。
 *
 * **ページ接頭辞は lib/nav の href から導く**（手書きしない）。ルートを変えたときに placement だけ
 * 古い名前で残る、という nav.ts が防ごうとしているドリフトをここでも起こさないため。
 * **案件側は表示名でなく slug を使う**。表示名を推敲で1文字直すと、GA4 上は別の枠として扱われて
 * 時系列が切れる（当初 side-dishes 側が日本語の表示名から組んでいた。craftsman・reviewer 指摘 2026-08-04）。
 */
export function affiliatePlacement(pageHref: string, programSlug: string): string {
  // 入れ子ルート（/blog/juice/ 等）はハイフンに畳む。畳まないと正当なルートでビルドが落ちる
  // （nav.test.ts のページ実在チェックは入れ子を許すので、許容範囲が食い違っていた。reviewer 指摘）。
  const page = pageHref.replace(/^\/+|\/+$/g, '').replace(/\//g, '-') || 'home';
  const placement = `${page}:${programSlug}`;
  if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(placement)) {
    throw new Error(
      `affiliatePlacement: 使えない文字が含まれています（${placement}）。` +
        'ページ href と案件 slug は小文字の英数字とハイフンだけにすること',
    );
  }
  return placement;
}

/**
 * ASP のレポートを導線別に割るためのトラッキング ID（#20 の続き・devil 指摘 2026-08-06）。
 *
 * **GA4 の placement と同じ意味を持たせる**（`side-dishes:kit-oisix` ⇔ `sideDishesKitOisix`）。
 * GA4 が持つのは「押された」まで、ASP が持つのは「売れた」だけで、両者を突き合わせないと
 * 「どの記事が稼いだか」が永久に分からない。**同じ粒度の鍵を両方に配る**のが要点。
 *
 * A8 の id1〜id5 は**半角英数字のみ・50byte まで**（記号不可）なので、`-` と `:` を畳んで
 * camelCase にする。区切りを落とすだけだと語境界が消えてレポートで読めなくなる。
 */
export function aspTrackingId(placement: string): string {
  const token = placement
    .split(/[:-]/)
    .filter(Boolean)
    .map((part, index) => (index === 0 ? part : part[0].toUpperCase() + part.slice(1)))
    .join('');
  // A8 の制約に合わない値は**ビルドで落とす**。黙って切り詰められると、成果が別の枠に混ざる。
  if (!/^[A-Za-z0-9]+$/.test(token)) {
    throw new Error(`aspTrackingId: 半角英数字以外が残っています（${placement} → ${token}）`);
  }
  if (token.length > 50) {
    throw new Error(`aspTrackingId: 50byte を超えます（${token.length}byte・${token}）`);
  }
  return token;
}

/**
 * 案件の href に ASP 側のトラッキング ID を付ける。
 *
 * **A8 のみ**。レントラックスは1か所ずつの掲載で、付けなくても成果の由来が分かるため付けない（#25）。
 * 媒体向けの仕様が公開されていないので、パラメータ名を推測で足さないこと（リンクを壊すか成果が消える）。
 * 決定の詳細と、掲載場所を増やす前の確認は docs/deploy.md「ASP トラッキング ID」節が正本。
 *
 * クエリは**文字列として足す**。URL/URLSearchParams を通すと a8mat の値に含まれる `+` が
 * 再エンコードの往復に晒されるため、既存の素材文字列には一切触れない。
 */
export function affiliateHref(href: string, merchant: string, placement: string): string {
  if (merchant !== 'a8') return href;
  return `${href}${href.includes('?') ? '&' : '?'}id1=${aspTrackingId(placement)}`;
}

/** 委譲リスナが対象リンクを見つけるセレクタ。program 属性の有無が計測対象の定義そのもの。 */
export const AFFILIATE_LINK_SELECTOR = `[${DATA_ATTRS.program}]`;

/** アフィリンクに付ける計測用 data 属性。AffiliateLink.astro が <a> へそのまま展開する。 */
export function affiliateLinkAttrs(link: AffiliateClickParams): Record<string, string> {
  return {
    [DATA_ATTRS.program]: link.program,
    [DATA_ATTRS.merchant]: link.merchant,
    [DATA_ATTRS.placement]: link.placement,
  };
}

/**
 * クリックイベントから計測パラメータを取り出す（対象外なら null）。委譲リスナの判定本体を
 * .astro の <script> から出して jsdom で固定できるようにしたもの。属性の読み出しは
 * dataset（camelCase）ではなく getAttribute を使い、綴りの出所を DATA_ATTRS 1つに保つ。
 */
export function affiliateClickFrom(event: Event): AffiliateClickParams | null {
  // 右クリックは遷移しない（コンテキストメニューを開いただけ／URL をコピーしただけ）ので数えない。
  // auxclick を張った目的はミドルクリック（別タブ）を拾うことで、逆向きの過大計上を持ち込まないため
  // primary(0) と middle(1) だけを採る（reviewer 指摘 2026-08-04）。
  // typeof で守るのは MouseEvent が Node 環境に無いため（現在は client 限定だが、
  // SSR や node のテストから呼ぶと ReferenceError になる。reviewer 指摘 2026-08-04）。
  if (typeof MouseEvent !== 'undefined' && event instanceof MouseEvent && event.button > 1) {
    return null;
  }
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const link = target.closest(AFFILIATE_LINK_SELECTOR);
  if (!link) return null;
  return affiliateClickParams({
    program: link.getAttribute(DATA_ATTRS.program) ?? undefined,
    merchant: link.getAttribute(DATA_ATTRS.merchant) ?? undefined,
    placement: link.getAttribute(DATA_ATTRS.placement) ?? undefined,
  });
}

/**
 * 委譲リスナを作る。**有効フラグを引数で受ける**のは、有効・無効の両分岐をテストで固定するため。
 *
 * `analyticsEnabled` はモジュール読み込み時に `import.meta.env` から確定する定数で、テストから
 * 差し替えられない。フラグを閉じ込めたままだと「無効なら積まない」というテストは環境の事実を
 * 述べるだけになり、判定を反転させても素通りしてしまう（reviewer 指摘 2026-08-03）。
 */
export function createAffiliateClickHandler(enabled: boolean): (event: Event) => void {
  return (event) => {
    // 計測が無効なあいだは何も積まない（GA4 導入前のクリックが dataLayer に溜まり、後から
    // gtag.js が載ったときにまとめて送られる経路を塞ぐ）。
    //
    // **これは同意管理ではない**。判定材料は測定 ID の有無だけで、押した事実が dataLayer に
    // 載ること自体は同意状態と無関係に起きる。同意の判定は Consent Mode と純正 CMP が持つ
    // （lib/analytics）。ここを同意ゲートとして読まないこと。
    if (!enabled) return;
    const params = affiliateClickFrom(event);
    if (params) trackAffiliateClick(params);
  };
}

/**
 * 本番で使う委譲リスナ。document に click と auxclick の両方で張る。
 * auxclick も要るのは、別タブで開くリンクではミドルクリックの比率が無視できず、click だけだと
 * 実測が系統的に過小になるため（reviewer 指摘 2026-08-03）。
 */
export const handleAffiliateClick = createAffiliateClickHandler(analyticsEnabled);

/**
 * クリックを GA4 へ送る。**有効判定はここではなく呼び出し側（handleAffiliateClick）が持つ**ので、
 * この関数を直接呼ぶのは計測が有効と分かっている文脈だけにすること。
 * 送る手段（dataLayer への積み方）は lib/analytics が持つ——本ファイルは「何を送るか」だけを決める。
 */
export function trackAffiliateClick(params: AffiliateClickParams): void {
  pushGa4Event(AFFILIATE_CLICK_EVENT, { ...params });
}
