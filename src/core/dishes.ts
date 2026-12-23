import dishesJson from '../data/dishes.json';
import { CATEGORIES } from './types';
import type { Category, Dish, DishGenre } from './types';

/**
 * 料理別 SV 早見表（100品）。
 *
 * 【出典】農林水産省「食事バランスガイド つ（SV）早見表」
 * https://www.maff.go.jp/j/balance_guide/pdf/sv_table.pdf （原典表記「出典：フードガイド検討会報告書」）
 * 再利用の法的整理は docs/decisions/0005-official-sv-table-reuse.md（数値は事実／出典明記／意匠は不転載）。
 *
 * 【由来】2026-08-03 に上記 PDF から `scripts/extract-dishes.mjs` で機械抽出した（手入力ではない）。
 * PDF のテキストストリームを展開し ToUnicode CMap で復号 → 「連番・料理名・4区分の整数・kcal」の並びで
 * 厳密パースする。再生成は `pnpm dishes:extract <PDFパス>`（PDF 自体はリポジトリに置かない）。
 * - `genre` は**原典の節見出し（和　食／洋　食／中　華）から機械的に**割り当てたもので、実装者の主観分類ではない。
 *   「白がゆ」が中華なのは原典の節がそうである（中華粥）ため。
 * - kcal 列は原典にあるが**同梱しない**（「栄養素計算をしない」がこのツールの差別化。殿判断 2026-08-03）。
 *   必要になったら上記スクリプトで入れ直せる（扉は溶接していない）。
 * - 抽出時の検証（スクリプト側）: 連番 1〜100 の欠落なし／全行が4区分＋kcal を持つ／SV と kcal が妥当範囲。
 *   ただし**範囲チェックが検出できるのは 3 桁の kcal 列が SV 側へ混入した場合だけ**で、SV 4 列どうしの
 *   入れ替わりは全て 0〜5 の整数なので素通りする。**列順を実際に担保しているのは dishes.test.ts の
 *   意味的ピン留め**（ラーメン＝主食のみ／肉じゃが＝副菜3・主菜1／グラタン＝牛乳2 は入れ替わると明らかに
 *   不自然）で、あれは本文同期だけが目的ではない。消してはならない（devil 指摘 2026-08-03）。
 * - 既知の原典どおりの特異点: ラーメンとチャーシューメンは SV が違うのに kcal が同値（原典のまま）。
 *
 * 【data/examples.json と統合しない理由】出典・向き・契約が違うため（殿判断 2026-08-03）:
 * - examples.json … 公式の拡大図。ツールの入力補完 `examplesFor(category, sv)` の契約を持つ。牛乳・果物も扱う
 * - dishes.json  … 早見表。料理名 → 区分の内訳。複合料理を表せるのはこちらだけ。果物は無い（料理の表のため）
 * 同じ料理を違う値で持つ箇所が2件ある（スパゲッティ／ハンバーグ。早見表は付け合わせを副菜として分ける）。
 * 出典が違う以上どちらも正しいので寄せず、読み物側で食い違いを明示する。
 */
export const DISHES = dishesJson as Dish[];

/** 区分をまたぐ「複合料理」と見なす区分数の下限。カレーライス・丼もの・麺類がここに入る。 */
const COMPOSITE_MIN_CATEGORIES = 2;

/** その料理のその区分の SV（持たない区分は 0）。「0 の区分はキーを持たない」データ規約をこの1箇所で吸収する。 */
export function dishSv(dish: Pick<Dish, 'sv'>, category: Category): number {
  return dish.sv[category] ?? 0;
}

/** その料理がその区分の SV を持つか。 */
function hasCategory(dish: Pick<Dish, 'sv'>, category: Category): boolean {
  return dishSv(dish, category) > 0;
}

/**
 * その料理が SV を持つ区分を、CATEGORIES の正準順で返す（表示順をこの1箇所に固定する）。
 * 主な消費者: svByCategory・isCompositeDish（下）／core/dish-pages／core/calculator／core/weekly-menu。
 * 表示テキストは lib/labels の dishSvText が sv を直接読む。
 */
export function dishCategories(dish: Pick<Dish, 'sv'>): Category[] {
  return CATEGORIES.filter((category) => hasCategory(dish, category));
}

/**
 * 料理を「区分と SV」の組に分ける（CATEGORIES の順）。Entry は1区分しか持てないので、
 * 複数の区分を持つ料理を Entry にするとき（calculator / weekly-menu）はここで分ける。
 */
export function svByCategory(dish: Pick<Dish, 'sv'>): { category: Category; sv: number }[] {
  return dishCategories(dish).map((category) => ({ category, sv: dishSv(dish, category) }));
}

/**
 * 早見表が扱う区分。果物は「料理の表」である早見表に1行も無いので、集計の対象にできない
 * （dishes.test.ts が「果物は全件で不在」を仕様として固定している）。実行時に落とすのではなく
 * **型で締める**（AffiliateLink が不正な href をビルドで落とすのと同じ方針。devil 指摘 2026-08-04）。
 */
export type DishCategory = Exclude<Category, 'fruit'>;

/**
 * `base` 区分を持つ料理が、平均していくつ `alongside` 区分の SV を持つか。
 * 省略時は同一区分＝「その区分の料理は1行あたり何つ稼げるか」。
 *
 * 読み物 pages/side-dishes.astro が「主菜と副菜では1品で稼げる量が違う」ことを示す主根拠。
 * 目標SV（data/targets.json）で割ると「目標に何品要るか」が出るので、記事の「あと1つ」という
 * 単位に直結する。**具体値はここに書かない**（記事もテストもこの関数から引くので、doc に写すと
 * データが動いたとき doc だけ黙って嘘になる）。値のピンは dishes.test.ts。
 *
 * **件数の共起率（「主菜58品のうち副菜も入るのは22品」）を主根拠に使ってはならない**。あれは分母が
 * 「農水省が例示のために選んだ表の行数」で、単品行（ご飯・小、おにぎり、冷奴…）を大量に含む。
 * 実際 副菜49品のうち主菜も入るのは同じ22品、主菜だけの料理24品／副菜だけの料理26品と、
 * 逆向きの集計が同じ強度で逆の結論を出してしまう（devil 指摘 2026-08-04・データで検算済み）。
 *
 * ただしこの指標が**行の切り方に原理的に免疫なわけではない**（当初そう書いていたが誤り。
 * devil 指摘 2026-08-04）。分母は共起率と同一で、共起率は分子を二値化した特殊ケースにすぎない。
 * 実測では、副菜の1品あたり平均は全件1.37／単品のみ1.19／複合のみ1.57 と**3割前後動く**。
 * 言えるのは **「主菜 vs 副菜の向きは、単品のみ／複合のみに切り直しても逆転しないことを検算済み」**
 * であって、値そのものにも他の区分の組み合わせにも同じ保証は無い（不変性は dishes.test.ts で固定）。
 * 実際 主食と副菜は必要品数の範囲がどのスライスでも重なり、順位を断定できない——記事が
 * 「主食と副菜のどちらがより不足するか」を書いていないのはこのため。
 * 別の区分でこれを使うときは、その組み合わせについて改めてスライス不変性を確かめること。
 * とくに牛乳・乳製品は早見表に5行しかなく、1行増減で平均が2割動く。
 *
 * `dishes` を差し替えられるのは、スライス（単品のみ／複合のみ）や合成データで**算術そのもの**を
 * 検証するため（core/balance の dayBalance が targets を差し替えられるのと同じ形）。
 */
export function averageSv(
  base: DishCategory,
  alongside: DishCategory = base,
  dishes: Dish[] = DISHES,
): number {
  const rows = dishes.filter((dish) => hasCategory(dish, base));
  if (rows.length === 0) {
    throw new Error(`averageSv: ${base} を持つ料理が1件も無い（データ破損、または空のスライス）`);
  }
  return rows.reduce((sum, dish) => sum + (dishSv(dish, alongside)), 0) / rows.length;
}

/**
 * 複合料理か（COMPOSITE_MIN_CATEGORIES 以上の区分に SV を持つ）。「この料理は何つ？」の逆引きで
 * 主役になる集合で、単品料理と読み物上の扱いを分ける。消費者: pages/dishes.astro（複合バッジ）。
 */
export function isCompositeDish(dish: Dish): boolean {
  return dishCategories(dish).length >= COMPOSITE_MIN_CATEGORIES;
}

/**
 * ジャンル別の料理（データの並び順＝原典の掲載順を保つ）。
 * 消費者: pages/dishes.astro（ジャンル別の早見表）。
 */
export function dishesByGenre(genre: DishGenre): Dish[] {
  return DISHES.filter((dish) => dish.genre === genre);
}
