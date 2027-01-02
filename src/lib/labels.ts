import {
  addDaysIso,
  CATEGORIES,
  categoryTotalsOf,
  defaultDayLabel,
  dishCategories,
  dishSv,
  isCompositeDish,
  MAX_ARCHIVE,
  MAX_DAYS,
  parseIso,
  weekdayOf,
} from '../core';
import type {
  BalanceStatus,
  Category,
  Day,
  Dish,
  DishGenre,
  Entry,
  Meal,
  SaleIngredientGroup,
  SvRange,
  TargetTier,
} from '../core';

// UI の日本語文言の正準（表示ラベル＋入力補完候補）。
// src/core はフレームワーク非依存でコード名しか持たないため、日本語文言はここに集約する。
// 区分の並び順は core の CATEGORIES を正準とし、ここでは名前だけを対応づける。

export const CATEGORY_LABELS: Record<Category, string> = {
  shushoku: '主食',
  fukusai: '副菜',
  shusai: '主菜',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

/** 食事の区切りラベル（朝・昼・夜）。未指定は MEAL_UNSET_LABEL。 */
export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: '朝食',
  lunch: '昼食',
  dinner: '夕食',
};
export const MEAL_UNSET_LABEL = 'その他';

/** 文の中で料理を呼ぶ名前（名前が未入力なら「料理」）。 */
export function dishNameOrDefault(entry: Entry): string {
  return entry.dishName || '料理';
}

/** 食事の表示ラベル。未指定（区切りなし）は MEAL_UNSET_LABEL に倒す。見出し・書き出しで共用する。 */
export function mealLabel(meal: Meal | undefined): string {
  return meal ? MEAL_LABELS[meal] : MEAL_UNSET_LABEL;
}

/**
 * 「区分＋SV」の並びを1行のテキストに連結する（例「主食2、副菜1」）。区分内訳を文字にする箇所の唯一の出所。
 *
 * 区切りに「・」を使わないのは、区分名そのものが「牛乳・乳製品」と中黒を含むため
 * （「主菜2・牛乳・乳製品1」が2区分か3区分か読めなくなる）。この罠は実際に踏み直されたので、
 * 連結処理を1本にまとめて区切り文字を選べる場所を1つに減らした（reviewer 指摘 2026-08-03）。
 * 消費者: categorySummary（Entry の集計）／dishSvText（早見表1品の内訳）／dishPageText（料理別ページの文）。
 * unit は数の後ろに付ける単位（文中で使うときは「つ」。表や一覧では省いて詰める）。
 */
function formatCategorySv(totals: Partial<Record<Category, number>>, unit = ''): string {
  return CATEGORIES.filter((category) => (totals[category] ?? 0) > 0)
    .map((category) => `${CATEGORY_LABELS[category]}${totals[category]}${unit}`)
    .join('、');
}

/**
 * 区分ごとの SV 小計テキスト（例「主食2、副菜1」）。0 の区分は出さない。食事見出し・日の要約で共用。
 */
export function categorySummary(entries: Entry[]): string {
  return formatCategorySv(categoryTotalsOf(entries));
}

// ここから早見表(/dishes)まわりの文言。連結規則を共有する formatCategorySv の直下に置く。
/** 早見表の料理ジャンル名（読み物の逆引き表の見出し）。並び順は core の DISH_GENRES を正準とする。 */
export const DISH_GENRE_LABELS: Record<DishGenre, string> = {
  washoku: '和食',
  yoshoku: '洋食',
  chuka: '中華',
};

/**
 * 料理の区分内訳テキスト（例「主食2、副菜2、主菜2」）。SV を持たない区分は出さない。
 * 連結・並び順・0 の除外はすべて formatCategorySv が持つ（categorySummary と規則を共有する）。
 */
export function dishSvText(dish: Pick<Dish, 'sv'>): string {
  return formatCategorySv(dish.sv);
}

/** 「どの区分に入るか」の答え（例「主食です」「主食と主菜の両方に入ります」「主食、副菜、主菜の3区分に入ります」）。 */
function dishCategoryAnswer(dish: Dish): string {
  const labels = dishCategories(dish).map((category) => CATEGORY_LABELS[category]);
  if (labels.length === 1) return `${labels[0]}です`;
  if (labels.length === 2) return `${labels.join('と')}の両方に入ります`;
  // 「3つ」と書くと SV の「つ」と紛れるので「3区分」とする。
  return `${labels.join('、')}の${labels.length}区分に入ります`;
}

/**
 * 料理別ページの題（見出しと共通）・説明文・導入文。検索されている「〇〇は主食？主菜？」に合わせて、
 * 題は区分の問い、説明文と導入文はその答えから始める（#94）。料理ごとに手で書かず、早見表のデータから組み立てる。
 */
export function dishPageText(dish: Dish): { title: string; description: string; lead: string } {
  const question = dishSv(dish, 'shushoku') > 0 ? '主食？主菜？' : '主菜？副菜？';
  const answer = `${dish.name}は、食事バランスガイドの数え方では${dishCategoryAnswer(dish)}（${formatCategorySv(dish.sv, 'つ')}）。`;
  const compositeNote = isCompositeDish(dish)
    ? '複数の区分にまたがる複合料理なので、区分ごとに分けて数えます。'
    : '';
  return {
    title: `${dish.name}は${question}何つかの内訳も`,
    description: `${answer}「つ（SV）」で数えた内訳を、農林水産省の早見表をもとに解説します。1日の目安に対する量と、足りない区分を補う組み合わせの例も。`,
    lead: `${answer}${compositeNote}（本サイトは非公式の解説です）`,
  };
}

/** 料理の品数表示（例「3品」）。単位「品」の唯一の出所（defaultDayLabel の「日目」と同じ方針）。 */
export function dishCountLabel(count: number): string {
  return `${count}品`;
}

/**
 * 1日の要約（例「3品 / 主食2、副菜1」）。料理が無い日は「0品」だけになる。
 * 履歴を一覧で眺める画面の共通表記: アーカイブ一覧とカレンダーの日詳細が共用する
 * （区切り文字を変えるときはここだけ直せば両方に効く）。
 */
export function daySummary(entries: Entry[]): string {
  const summary = categorySummary(entries);
  return summary ? `${dishCountLabel(entries.length)} / ${summary}` : dishCountLabel(entries.length);
}

/** 目標SVの3択ラベル（docs/glossary.md 目標SV）。 */
export const TIER_LABELS: Record<TargetTier, string> = {
  low: '少なめ',
  basic: '基本形',
  high: '多め',
};

/** 過不足の状態ラベル。色だけに頼らずテキストでも状態を伝える（アクセシビリティ）。 */
export const STATUS_LABELS: Record<BalanceStatus, string> = {
  under: '不足',
  ok: '適量',
  over: '過剰',
};

/**
 * 目標SVレンジ（つ）の表示テキストの唯一の出所。単位「つ」は文脈で付け方が違うため呼び出し側で足す。
 * 表記ゆれ（区切り文字・単一値の畳み込み）をここに集約する:
 * - separator: 区切り文字。既定は全角「〜」。ツールの可視ゲージだけ省スペースのため半角「–」を渡す。
 * - collapseSingle: min===max を1値に畳むか（例 2〜2 → 2）。読み物の目標SV表で使う。
 * 消費者: BalanceBars（aria=既定・可視=separator '–'）／guide.astro（collapseSingle）。
 */
export function formatSvRange(
  range: SvRange,
  { separator = '〜', collapseSingle = false }: { separator?: string; collapseSingle?: boolean } = {},
): string {
  if (collapseSingle && range.min === range.max) return `${range.min}`;
  return `${range.min}${separator}${range.max}`;
}

/** 曜日ラベル。添字は core の weekdayOf と同じ 0=日〜6=土（カレンダーの見出し行とも共用する）。 */
export const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

/** ISO 日付（YYYY-MM-DD）を「7/1（火）」形式へ。日の見出し・日選択の表示に使う（#9）。 */
export function formatDayDate(iso: string): string {
  // 曜日は core の weekdayOf に一本化する（表示処理での再パースは無視できるコスト）。
  const [, mo, d] = parseIso(iso);
  return `${mo}/${d}（${WEEKDAY_LABELS[weekdayOf(iso)]}）`;
}

/** date も label も無い日の既定表示（防御的フォールバック。この module 内でのみ使う）。 */
const UNTITLED_DAY_LABEL = '（無題の日）';

// 日の表示名は「どちらの集合の日か」で規約が違うので、2つに分けて対にしてある（types.ts DaySource 参照）:
// - archivedDayLabel … 退避済み（凍結スナップショット）。日付が無ければ**保存 label** を出す
// - activeDayLabel   … 編集中。日付が無ければ**配列位置**の通し番号を出す（保存 label は使わない）

/** 退避済みの日の表示。日付があれば「7/1（火）」、無ければ保存 label（types.ts Day.label 参照）。 */
export function archivedDayLabel(day: Pick<Day, 'date' | 'label'>): string {
  if (day.date) return formatDayDate(day.date);
  return day.label || UNTITLED_DAY_LABEL;
}

/**
 * 編集中の日の表示。日付があれば「7/1（火）」、無ければ**配列位置**の通し番号「N日目」。
 * 消費者: ShoppingList の日選択／CalendarView のコピー先選択／SaleMenuView の日見出しと取り込みの確認。
 */
export function activeDayLabel(day: Pick<Day, 'date'>, index: number): string {
  return day.date ? formatDayDate(day.date) : defaultDayLabel(index + 1);
}

// アーカイブの「消える／同期されない／控えを取る」まわりの文言。同じ事実を複数画面で述べるので、
// 表現をここで1つにする。消費者: ArchiveView（一覧の告知・書き出しの注記）／DayEditor（ボタン脇・確認ダイアログ）／
// App（保存失敗バナー）。
// 「古い記録」と書かないのは、それだと日付が古い記録が消えると読めてしまい、実挙動と食い違うため
// （core/plan.ts の archiveDay は退避順の先頭を落とす）。

/** アーカイブが端末内だけに在ることの注意。保存失敗バナー・書き出しの注記・特売献立の取り込み確認で共有する。 */
export const ARCHIVE_NOT_SYNCED_HINT =
  'アーカイブした過去の記録は別端末と同期されません（この端末にだけあります）。';

/** アーカイブ一覧の上部に出す上限の告知（消える前の控え手段まで案内する）。 */
export const ARCHIVE_LIMIT_NOTICE = `アーカイブは上限（${MAX_ARCHIVE}件）です。これ以上アーカイブすると、先に退避したものから順に消えます。残したい記録は「アーカイブを書き出し」で控えてください。`;

/** 書き出しブロックの注記。2形式の役割の違い（CSV は欠落あり）を明記する。 */
export const ARCHIVE_EXPORT_NOTE = `${ARCHIVE_NOT_SYNCED_HINT}上限を超えると先に退避したものから消えるので、残したい記録は消える前に控えてください。CSV は表計算で開ける形ですが食材メモは含まれません。まるごと控えるなら JSON をお使いください。`;

/** 退避ボタンの脇に出す予告（何が消えるかを名指しする）。 */
export function archiveEvictHint(evictedLabel: string): string {
  return `退避すると「${evictedLabel}」が消えます`;
}

/** 退避の確認ダイアログ本文（不可逆なので、消える記録を名指しして同意を取る）。 */
export function archiveEvictConfirm(evictedLabel: string): string {
  return (
    `アーカイブは上限${MAX_ARCHIVE}件です。この日を退避すると、最も先に退避した「${evictedLabel}」が完全に消えます（元に戻せません）。\n` +
    `控えが必要なら、いったん取りやめて「アーカイブ」タブで書き出してください。続けますか？`
  );
}

// 特売からの1週間献立（#41）の文言。
export const SALE_INGREDIENT_GROUP_LABELS: Record<SaleIngredientGroup, string> = {
  meat: '肉',
  seafood: '魚介',
  eggSoy: '卵・大豆製品',
  vegetable: '野菜・きのこ・いも',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

/** 献立から入れた食材の量が何を含まないか。献立の画面と買い物リストで共有する。 */
export const INGREDIENT_AMOUNT_SCOPE = '皮や芯などの食べない部分と、調味料は含みません。';

/** 取り込みの確認ダイアログ本文（入れ替わる日と、アーカイブから戻すときの制約を伝えて同意を取る）。 */
export function importConfirm({
  archivedLabels,
  startDate,
  fillsArchive,
}: {
  archivedLabels: string[];
  startDate: string;
  /** 取り込むとアーカイブが上限に届くか。届くと、日を退避して空きを作る前に1件消す必要がある。 */
  fillsArchive: boolean;
}): string {
  const period = `${formatDayDate(startDate)}〜${formatDayDate(addDaysIso(startDate, MAX_DAYS - 1))}`;
  return (
    `編集中の献立を、${period} の${MAX_DAYS}日分に入れ替えます。記録済みの ${archivedLabels.join('、')} は「アーカイブ」へ移ります（消えません）。\n` +
    `${ARCHIVE_NOT_SYNCED_HINT}\n` +
    `前の記録はすぐには戻せません。日付が重なる日は、編集中の同じ日付の日を先にアーカイブすると復元できます。重ならない日も、編集中のどれか1日をアーカイブして空きを作る必要があります。` +
    (fillsArchive
      ? `取り込むとアーカイブが上限（${MAX_ARCHIVE}件）になるので、その前に「アーカイブ」タブで不要な記録を1件削除してください。`
      : '') +
    `\n続けますか？`
  );
}

/** 取り込むとアーカイブの古い記録が消えてしまうため、止めているときの案内。 */
export const IMPORT_ARCHIVE_FULL_NOTICE = `アーカイブの上限（${MAX_ARCHIVE}件）を超えて古い記録が消えてしまうため、取り込めません。「アーカイブ」タブで控えを書き出し、不要な記録を削除してからお試しください。`;

// 食材メモ（買い物リストのもと）の UI 文言。目的（買い物用の食材メモ）が伝わるようにする（#10）。
// ここに寄せるのは「意味を説明する見出し・補足文」だけ。フォームの placeholder/aria（"食材"/"単位"等）は
// IngredientListEditor 内にインライン保持する（DayEditor の "この日を削除" 等と同じ、単一箇所の一回きり文言の方針）。
/** 折りたたみを開くトグルの文言。 */
export const INGREDIENT_ADD_LABEL = '＋ 買う食材を追加';
/** 開いた食材パネルの見出し（任意であることも伝える）。 */
export const INGREDIENT_SECTION_LABEL = 'この料理に使う食材（任意）';
/** 食材メモの目的を説明する補足文。 */
export const INGREDIENT_HINT = 'メモすると「買い物リスト」に自動で合算されます。使わなければ空のままでOK。';

/** 食材の単位入力の補完候補（datalist）。自由入力を妨げない目安リスト。 */
export const UNIT_SUGGESTIONS = [
  '個',
  'g',
  'ml',
  '本',
  '枚',
  '合',
  'パック',
  '袋',
  '束',
  'かけ',
  '缶',
  '大さじ',
  '小さじ',
  'カップ',
];
