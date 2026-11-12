// 外部リンクの正本。複数箇所からの参照で URL の綴りがドリフトしないよう集約する
// （文言正本 labels.ts / 法務正本 legal.ts / 内部ルート正本 nav.ts と同じ「散らさない」方針）。
// 内部ルート（/guide 等）は nav.ts の PAGES を参照する（ここには置かない）。

/** 農林水産省「食事バランスガイド」公式ページ。区分・SV・料理例の出典（事実は利用可）。 */
export const MAFF_BALANCE_GUIDE_URL = 'https://www.maff.go.jp/j/balance_guide/';

/**
 * 農林水産省「食事バランスガイド つ（SV）早見表」(PDF)。data/dishes.json の 100 品の出典。
 * 逆引きページは数値を載せる以上、出典を本文からも辿れるようにする（spec §11 の出典明示）。
 */
export const MAFF_SV_TABLE_URL = 'https://www.maff.go.jp/j/balance_guide/pdf/sv_table.pdf';

/** 農林水産省「『食事バランスガイド』の適量と料理区分」。1つ（SV）の定義（重量基準）の出典。 */
export const MAFF_SV_CRITERIA_URL =
  'https://www.maff.go.jp/j/syokuiku/kenzensyokuseikatsu/about_b_guide.html';

/**
 * 農林水産省「SV計算の難しいもの」。野菜ジュース・果汁100%ジュースの換算規則（飲んだ重量の半分量）と、
 * 「ジュースは補助的なものとして考える」という但し書きの出典。読み物 /juice の根拠そのもの。
 * 2026-08-04 に内容を確認（スムージーについては規定が**無い**ことも、このページで確認している）。
 */
export const MAFF_SV_DIFFICULT_URL = 'https://www.maff.go.jp/j/syokuiku/zissen_navi/use/sv.html';

/**
 * 農林水産省「リンクについて・著作権」。同省サイトの利用条件（公共データ利用規約 PDL1.0 準拠）の出典で、
 * 早見表100品を同梱してよい根拠そのもの（ADR-0005 で 2026-08-03 に内容を確認）。
 */
export const MAFF_TERMS_URL = 'https://www.maff.go.jp/j/use/link.html';

/** 運営者（gatowostudio）の問い合わせ窓口。プラポリと運営者情報ページが共有する（殿指定 2026-07-02・#12）。 */
export const OPERATOR_CONTACT_URL = 'https://gatowostudio.com/contact';
