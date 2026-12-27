// アフィリエイト案件（提携済みのリンク素材）の正本。読み物ページはここだけを参照する
// （外部リンク正本 links.ts / 内部ルート正本 nav.ts と同じ「散らさない」方針）。
// リンクの仕組み（rel・計測・placement の組み立て）は affiliate.ts、描画は AffiliateLink.astro。
//
// 【URL の扱い】ASP の素材をそのまま持つ。トラッキングパラメータを触らないこと（成果が計上されなくなる）。
// **レントラックスの素材は http:// で配布されるので https:// へ書き換えている**（殿判断 2026-08-04）。
// 当サイトは HTTPS なので http のままだと混在コンテンツになる。HTTPS 対応は疎通確認済み。
// レントラックスの案件を2か所目のページや別のサイトに載せる前に、docs/deploy.md「ASP トラッキング ID」節の
// 確認をすること（ID を付けていないため、そのまま増やすと成果の由来が分からなくなる）。
//
// 【計測ピクセルは載せない】ASP 素材に同梱される 1×1 の表示回数カウンタは採用しない。
// 理由と差し戻す条件は docs/decisions/0006-no-impression-pixel.md が正本（殿判断 2026-08-04）。
//
// 【slug は不変】GA4 の集計キーと placement は slug から組む。**一度公開したら変えないこと**。
// 変えると解析上は別案件になり、過去データと接続できない（表示名 name は編集で変えてよい）。
// 当初は日本語の表示名を集計キーにしていたが、推敲で1文字直すと系列が静かに割れるうえ、
// 「KISEKI:」のようにコロンを含む名前が placement の区切りと衝突していた（craftsman 指摘 2026-08-04）。

// 【申請したが載っていない案件】**ここに書かないと同じ調査と申請を繰り返す**。掲載中の案件だけを見ても
// 「なぜ無いのか」は分からず、とくに下の nosh のように候補として明らかに筋がよいものは何度でも再検討される。
// 状況が変わったら日付ごと更新すること（否決は永久ではない）。
// - **nosh**（レントラックス）… 提携見送り（広告主判断・2026-08-07 時点）。冷凍宅配食で /side-dishes の
//   「宅配・キットを使うなら」節にはまる候補だが、掲載できない。
// - **コープデリ お試しキャンペーン**（A8・21-0830・3,123円）… 審査落ち（2026-08-07 時点）。同じ広告主の
//   レントラックス「資料請求」（880円）を継続掲載中（下の coop-takuhai）。再申請が通れば単価の高い A8 へ寄せる。

/** ASP。GA4 の merchant 次元になる。 */
export type AffiliateMerchant = 'a8' | 'rentracks';

export interface AffiliateProgram {
  /**
   * **不変の機械ID**（ascii の小文字・数字・ハイフンのみ）。GA4 の program 次元と placement に使う。
   * 公開後は変えない。表示名を変えたいときは name を直す。
   */
  slug: string;
  /** 表示名（サービス名）。編集で変えてよい。 */
  name: string;
  /** 表示名に添える1行説明。**事実だけを短く**（未検証の性能主張を書かない）。 */
  gloss: string;
  /**
   * 広告主。同一広告主を複数 ASP で同時に掲載しないための識別子（単価の高い側に寄せる）。
   * 例: コープデリはレントラックス（資料請求 880円）と A8（お試し 3,123円）の両方に案件がある。
   */
  advertiser: string;
  merchant: AffiliateMerchant;
  /** 遷移先（ASP のトラッキング URL。完成形をそのまま持つ）。 */
  href: string;
  /** 対象エリアが限られるか。true の案件は描画側が機械的に注記を添える。 */
  areaLimited?: boolean;
  /**
   * この案件が**向かない条件**。1件につき必ず1つ書く。
   * リンクのある選択肢にだけ欠点が書かれていない状態を作らないための必須項目
   * （devil 指摘 2026-08-04。実際に比較文がそうなっていた）。書けないなら掲載しない。
   */
  notFor: string;
}

/**
 * 食材宅配・献立キット・冷凍惣菜。読み物 /side-dishes の「宅配・キットを使うなら」節に置く。
 * 並び順が本文の掲載順になる。**手間の小さい順ではなく、読者の状況で選べる順**に並べる。
 */
export const MEAL_DELIVERY_PROGRAMS: readonly AffiliateProgram[] = [
  {
    slug: 'kit-oisix',
    name: 'Kit Oisix',
    gloss: '主菜と副菜の2品が作れる献立キット',
    advertiser: 'oisix',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+EYTC0Q+3RK+2TX71U',
    notFor: '献立を自分で考えたい人、費用を抑えたい人。材料と分量が決まっているぶん冷蔵庫の余りものを使う自由度は下がり、1食あたりの単価も自炊より上がります',
  },
  {
    slug: 'chef-tsukurioki',
    name: 'シェフの無添つくりおき',
    gloss: '調理済みの惣菜が届く',
    advertiser: 'chef-tsukurioki',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+EKIXI2+57YO+5YJRM',
    notFor: '作ること自体を続けたい人。調理を代行するサービスなので、自炊の習慣づくりには向きません',
  },
  {
    slug: 'wanmairu',
    name: 'わんまいる 健幸ディナー',
    gloss: '冷凍のおかずセット',
    advertiser: 'wanmairu',
    merchant: 'rentracks',
    href: 'https://www.rentracks.jp/adx/r.html?idx=0.31310.385247.9579.13608&dna=157832',
    notFor: '冷凍庫に余裕がない人。まとめて届くので保管場所が要ります',
  },
  {
    // 生協・コープ系がエリア限定なので、対象外の読者を取りこぼさない受け皿として置く。
    slug: 'yoshikei',
    name: 'ヨシケイ',
    gloss: '栄養士が組んだ献立のミールキット。全国対応',
    advertiser: 'yoshikei',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+E1H256+1QM6+HZAGY',
    notFor: '費用を抑えたい人。自分で買って作るより1食あたりの単価は上がります。配達の方式や不在時の扱いは地域で異なるので、公式でご確認ください',
  },
  {
    // レントラックスの「資料請求」成果地点（880円）。A8 の「コープデリ お試しキャンペーン」（21-0830・
    // 3,123円）にも申請したが**審査に落ちた**（2026-08-07）ため、当面この枠はレントラックスのまま。
    // 再申請が通れば advertiser が同じなので下の一意テストが落ちる。そのとき単価の高い側へ寄せること。
    slug: 'coop-takuhai',
    name: '生協の宅配',
    gloss: 'まず資料請求から',
    advertiser: 'coopdeli',
    merchant: 'rentracks',
    href: 'https://www.rentracks.jp/adx/r.html?idx=0.31310.385247.2564.3892&dna=59381',
    areaLimited: true,
    notFor: 'すぐ届けてほしい人。資料請求から加入までに時間がかかり、週1回のまとめ配達が基本です',
  },
];

/**
 * 調理器具。読み物 /kitchen-tools の「提携中の製品」節に置く。
 * 当初は道具カードと結合するための Record だったが、リンクをカードから節へ集約した時点で
 * 結合先が消えたため配列に戻した（craftsman 指摘 2026-08-04）。解析 ID は slug が持つ。
 */
export const KITCHEN_TOOL_PROGRAMS: readonly AffiliateProgram[] = [
  {
    slug: 'ziptop',
    name: 'ZIPTOP',
    gloss: '自立するシリコン保存容器',
    advertiser: 'ziptop',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+EMWNX6+4SVM+BX3J6',
    notFor: '同じ形で積み重ねたい人。やわらかい素材なので、硬い箱型の容器のようにきれいには重なりません',
  },
  {
    slug: 'kiseki',
    name: 'KISEKI:',
    gloss: '三徳包丁',
    advertiser: 'kiseki',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+E7FE6Y+5KSC+5YRHE',
    notFor: '費用を抑えたい人。三徳包丁としては高価格帯で、この記事の「無理に高価なものを揃える必要はない」という立場からは必須の買い物ではありません',
  },
  {
    slug: 'greenpan',
    name: 'グリーンパン',
    gloss: 'セラミックコートのフライパン',
    advertiser: 'greenpan',
    merchant: 'a8',
    href: 'https://px.a8.net/svt/ejp?a8mat=4B9XTE+EEKLGA+4SVM+5ZU2A',
    notFor: 'コーティングを長く保ちたい人。セラミックも表面加工なので、空焚きや金属ヘラで劣化します',
  },
  {
    // 【材質の訂正 2026-08-04】当初「鋳物ホーロー鍋」と書いていたが**誤り**（reviewer 指摘）。
    // 本体は三重県四日市の萬古焼（陶器）で、蓋が鋳物。無水調理は蓋と本体の隙間を精密に詰めて実現している。
    // 対価を受け取るリンクの直近での材質の誤記は優良誤認・ASP 規約の両面でリスクなので、
    // 出典を確認せずに製品カテゴリを書かないこと。
    slug: 'best-pot',
    name: 'best pot',
    gloss: '萬古焼の土鍋（蓋は鋳物）。蓄熱と無水調理向き',
    advertiser: 'best-pot',
    merchant: 'rentracks',
    href: 'https://www.rentracks.jp/adx/r.html?idx=0.31310.385247.4455.6608&dna=89715',
    notFor: '軽さを優先したい人。陶器と鋳物蓋の組み合わせで重く、価格も土鍋としては高い部類です',
  },
];

/**
 * ASP の正式名称。**プライバシーポリシーの開示に使う**ので、事業者を特定できる表記にする。
 * ここを増やしたら privacy.astro にも出る（開示漏れは affiliate-programs.test.ts が落とす）。
 */
export const MERCHANT_LABELS: Record<AffiliateMerchant, string> = {
  a8: 'A8.net（株式会社ファンコミュニケーションズ）',
  rentracks: 'レントラックス（株式会社レントラックス）',
};

/**
 * 掲載グループの一覧。**新しいグループを足したら必ずここに登録する**。
 * ALL_PROGRAMS を手で連結していたときは、登録し忘れたグループが https 検査も notFor 必須も
 * advertiser 一意も全てすり抜け、しかも USED_MERCHANTS に出ないので**プラポリに未開示のまま公開される**
 * 経路があった（reviewer が変異注入で実証・devil も同じ穴を指摘。2026-08-04）。
 * 登録漏れ自体は affiliate-programs.test.ts が module の export を走査して落とす。
 */
export const PROGRAM_GROUPS = {
  mealDelivery: MEAL_DELIVERY_PROGRAMS,
  kitchenTools: KITCHEN_TOOL_PROGRAMS,
} as const satisfies Record<string, readonly AffiliateProgram[]>;

/** 全案件（テストと監査用。重複・プロトコル・広告主の検査に使う）。 */
export const ALL_PROGRAMS: readonly AffiliateProgram[] = Object.values(PROGRAM_GROUPS).flat();

/**
 * 実際にリンクを置いている ASP。プライバシーポリシーの第三者開示はここから描く
 * （手で列挙すると、ASP を足したときに開示だけ古いまま残る。実際に「唯一開示している
 * プログラムが、唯一存在しないプログラム」という状態になっていた。devil 指摘 2026-08-04）。
 */
export const USED_MERCHANTS: readonly AffiliateMerchant[] = [
  ...new Set(ALL_PROGRAMS.map((entry) => entry.merchant)),
].sort();
