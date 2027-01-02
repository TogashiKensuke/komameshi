import { addDaysIso, ISO_DATE_MAX, ISO_DATE_MIN, isValidIsoDate } from './date';
import { MEALS } from './types';
import type { Category, Day, DaySource, Entry, Ingredient, Meal, Plan, TargetTier } from './types';

// plan（献立データ全体）の生成・不変更新を行う純粋関数群（docs/spec.md §3 / #3 P1・#4 P2）。
// UI 非依存: React state はこれらを呼ぶだけの薄い reducer に留める（ADR-0002 の状態モデル決定）。
// id の採番は副作用（crypto.randomUUID 等）なので呼び出し側の責務とし、ここでは引数で受ける。

/** 献立の入力日数の上限（docs/spec.md §2「最大7日」）。 */
export const MAX_DAYS = 7;

/**
 * アーカイブに残す最大件数（#13）。超えたら**退避した順**が古いものから溢れさせる
 * （日付が古い順ではない。過去日を後から入力して退避すると、日付の新しい記録が先に溢れる）。
 * アーカイブは端末ローカル専用（同期しない）だが、localStorage 容量・メモリのため上限を設ける。
 * 90「件」＝記録した日数であって期間の保証ではない（毎日記録すれば約3ヶ月ぶん）。
 * カレンダー表示で過去をさかのぼる価値を出しつつ、spec 付録 A-4 の「plan が数百KB を超えたら
 * IndexedDB へ移行」という閾値に余裕を持たせる線（殿判断 2026-07-19。従来は 30）。
 * ただし1日あたりのサイズに上限は無い（料理名・食材名が自由長）ので、件数上限だけでは
 * 容量は有界にならない（保存できなかったことは lib/storage.ts の writeLocal が false で返し、App が表示する）。
 */
export const MAX_ARCHIVE = 90;

/**
 * plan のスキーマ版。破壊的変更時に上げ、保存データの移行で使う。
 * v2 = 日を date ベースに（#9）。v3 = label を必須のベースに戻し date を任意へ（殿判断 2026-07-02: 日付あり/なし両対応）。
 */
export const PLAN_VERSION = 3;

/** SV 入力の刻み（docs/spec.md §5 の料理例は 0.5 刻み）と、1エントリの上限（fat-finger 対策）。 */
export const SV_STEP = 0.5;
export const SV_MAX = 20;

/** 食材量の上限（fat-finger 対策）。単位は合/g/個…と混在するので大きめに取る。 */
export const AMOUNT_MAX = 100000;

/**
 * 入力された SV を 0.5 刻みへ丸め、[SV_STEP, SV_MAX] にクランプする。
 * ユーザーは SV を直接入力する（spec §3）が、非 0.5 値は examplesFor が引けず補完が死ぬため、
 * 送信時にグリッドへ寄せる。NaN（数値化失敗）は下限に倒す。
 */
export function normalizeSv(value: number): number {
  if (!Number.isFinite(value)) return SV_STEP;
  const snapped = Math.round(value * 2) / 2;
  return Math.min(SV_MAX, Math.max(SV_STEP, snapped));
}

/**
 * 食材量を小数3桁へ丸め、[0, AMOUNT_MAX] にクランプする（SV と違い 0.5 グリッドには寄せない）。
 * 0 以下・NaN は 0（呼び出し側が amount>0 を検証して弾く前提）。
 */
export function normalizeAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(AMOUNT_MAX, Math.round(value * 1000) / 1000);
}

export function createEmptyPlan(targetTier: TargetTier): Plan {
  return { version: PLAN_VERSION, targetTier, days: [] };
}

/** 日を作る。label（ベースの識別名）は必須、date は任意（既定値は newDayDefaults・types.ts Day.date 参照）。 */
export function createDay(id: string, init: { label: string; date?: string }): Day {
  const day: Day = { id, label: init.label, entries: [] };
  if (init.date !== undefined) day.date = init.date;
  return day;
}

// 日を並べる: 日付ありを暦順（昇順）で先頭に、日付なしは末尾へ相対順を保って集める（安定ソート前提: ES2019+）。
function sortDays(days: Day[]): Day[] {
  return [...days].sort((a, b) => {
    if (a.date && b.date) return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    if (a.date) return -1;
    if (b.date) return 1;
    return 0;
  });
}

/** days に指定 date を持つ日があるか（exceptId を除く）。日付一意の判定を addDay/setDayDate/UI で共用する。 */
export function hasDayWithDate(days: Day[], date: string, exceptId?: string): boolean {
  return days.some((day) => day.id !== exceptId && day.date === date);
}

/**
 * 編集中とアーカイブを通して、日の id を一意にする（#92）。重なった日は、どれも落とさずに id だけを付け直す。
 * 元の id は先に並ぶ方（編集中が先）に残す。編集中の id は画面が覚えていることがあるため。
 * 付け直す id は乱数でなく元の id から決め、この関数を純粋に保つ。
 */
function withUniqueDayIds(plan: Plan): Plan {
  const reserved = new Set([...plan.days, ...archivedDays(plan)].map((day) => day.id));
  const claimed = new Set<string>();
  const claimId = (day: Day): Day => {
    if (!claimed.has(day.id)) {
      claimed.add(day.id);
      return day;
    }
    let suffix = 2;
    while (reserved.has(`${day.id}-${suffix}`)) suffix++;
    const id = `${day.id}-${suffix}`;
    reserved.add(id);
    return { ...day, id };
  };
  const unique: Plan = { ...plan, days: plan.days.map(claimId) };
  if (plan.archive) unique.archive = plan.archive.map(claimId);
  return unique;
}

/**
 * plan の日を不変条件へ整える。
 * - 編集中: 日付順・日付一意にし、不正な date を持つ日を除く（日付なしの日は残す）。
 * - 編集中とアーカイブ: id を一意にする。
 * 同期取り込み（replacePlan）のように mutation 入口（addDay/setDayDate）を通らない経路で、
 * 未ソート・重複日付・壊れた date を持つ plan を安全化するために使う。重複 date は先勝ちで2件目以降を落とす。
 * ただし id も同じ日は、id の重なりのせいで片方の日付の変更が両方に入った別々の記録なので、日付だけを外して残す（#92）。
 */
export function normalizePlan(plan: Plan): Plan {
  const idByDate = new Map<string, string>();
  const days = plan.days.flatMap((day) => {
    if (day.date === undefined) return [day]; // 日付なしの日はそのまま残す
    if (!isValidIsoDate(day.date)) return []; // 壊れた date を持つ日だけ落とす
    const firstId = idByDate.get(day.date);
    if (firstId === undefined) {
      idByDate.set(day.date, day.id);
      return [day];
    }
    if (firstId !== day.id) return []; // 同一 date の2件目以降を落として一意を保つ
    const { date: _date, ...undated } = day;
    return [undated];
  });
  // days: untrusted な同期データが上限超過を送っても MAX_DAYS で頭打ちにする（不変条件を保つ）。
  // archive: 渡ってくるのは常にこの端末のもの（ローカル専用）だが、壊れた保存データ対策で MAX_ARCHIVE を上限にする。
  const normalized: Plan = { ...plan, days: sortDays(days).slice(0, MAX_DAYS) };
  if (normalized.archive) normalized.archive = normalized.archive.slice(-MAX_ARCHIVE);
  return withUniqueDayIds(normalized);
}

// 任意フィールド（meal/recipeUrl）は createDay に倣い options オブジェクトで受ける
// （positional の undefined 詰め・並べ替え事故を避ける）。undefined は entry にキーを作らない。
export function createEntry(
  id: string,
  {
    category,
    sv,
    dishName,
    meal,
    recipeUrl,
    ingredients,
  }: {
    category: Category;
    sv: number;
    dishName: string;
    meal?: Meal;
    recipeUrl?: string;
    ingredients?: Ingredient[];
  },
): Entry {
  const entry: Entry = { id, category, sv, dishName };
  if (meal) entry.meal = meal;
  if (recipeUrl) entry.recipeUrl = recipeUrl;
  if (ingredients?.length) entry.ingredients = ingredients;
  return entry;
}

/** グルーピングの順序: 朝・昼・夜・その他(undefined)。MEALS から派生。 */
export const MEAL_ORDER: readonly (Meal | undefined)[] = [...MEALS, undefined];

// エントリを食事（朝・昼・夜・その他）ごとに分ける表示用の純粋関数。
// 全エントリをちょうど1グループに割り当て、空グループも含めて MEAL_ORDER の順で返す。
export function groupEntriesByMeal(
  entries: Entry[],
): { meal: Meal | undefined; entries: Entry[] }[] {
  return MEAL_ORDER.map((meal) => ({
    meal,
    entries: entries.filter((entry) => entry.meal === meal),
  }));
}

export function createIngredient(name: string, amount: number, unit: string): Ingredient {
  return { name, amount, unit };
}

/** 料理が1件でも入っている日があるか。「失うものがあるか」「書き出す中身があるか」の共通述語。 */
export function hasAnyEntries(days: Day[]): boolean {
  return days.some((day) => day.entries.length > 0);
}

/** これ以上日を追加できるか（UI のボタン活性判定と addDay の不変条件で共用）。 */
export function canAddDay(plan: Plan): boolean {
  return plan.days.length < MAX_DAYS;
}

// --- 内部ヘルパー: 対象の日/エントリだけを差し替える不変更新（全操作で共用）。 ---
function mapDay(plan: Plan, dayId: string, fn: (day: Day) => Day): Plan {
  return { ...plan, days: plan.days.map((day) => (day.id === dayId ? fn(day) : day)) };
}

function mapEntry(
  plan: Plan,
  dayId: string,
  entryId: string,
  fn: (entry: Entry) => Entry,
): Plan {
  return mapDay(plan, dayId, (day) => ({
    ...day,
    entries: day.entries.map((entry) => (entry.id === entryId ? fn(entry) : entry)),
  }));
}

export function setTargetTier(plan: Plan, targetTier: TargetTier): Plan {
  return { ...plan, targetTier };
}

/**
 * 日を追加する（日付あり・なしの両方）。plan を変更しない条件: 上限（MAX_DAYS）到達／
 * date を持つのに不正（保存データ汚染を防ぐ）／同じ日付の日が既にある。追加後は日付順へ並べ替える。
 * date を持たない日（日付なし）は重複チェックせず、末尾に集める。
 * 契約: 拒否したときは**引数 plan を同一参照で返す**（restoreDay がこの同一性で成否を判定する）。
 */
export function addDay(plan: Plan, day: Day): Plan {
  if (!canAddDay(plan)) return plan;
  if (day.date !== undefined && !isValidIsoDate(day.date)) return plan;
  if (day.date && hasDayWithDate(plan.days, day.date)) return plan;
  return { ...plan, days: sortDays([...plan.days, day]) };
}

// 空 plan（days: []）はドメイン上は正当な状態（createEmptyPlan も空を返す）。
// 「常に1日以上」は UX ルールで、reducer の archiveDay が空になったら ensureAtLeastOneDay で補充し、
// 起動時は resolveInitialPlan が空保存を fresh に載せ替えて担保する（UI は空日のアーカイブを disabled で禁じる）。
// ここ core に下限ガードを置かないのは、#6 の同期復元などが空 plan を作れる自由を残すため。
// #13 以降、UI からは archiveDay 経由でのみ呼ばれる内部ヘルパー（アクティブの日は消さず退避する方針）。
export function removeDay(plan: Plan, dayId: string): Plan {
  return { ...plan, days: plan.days.filter((day) => day.id !== dayId) };
}

// --- アーカイブ（#13）。アクティブな日を「消さずに退避」し、履歴として見返す/戻す/完全削除する。 ---
// 用語: archive=退避（移動・非破壊）／restore=戻す／delete=完全消去（不可逆）。remove* は days 内の移動に使う内部語。

/** 退避済みの日（archive が無い plan も空配列で扱えるようにする単一の入口）。 */
export function archivedDays(plan: Plan): Day[] {
  return plan.archive ?? [];
}

/**
 * plan に記録が1件でもあるか（編集中の日とアーカイブの両方を見る）。「初めての人か」「失うものがあるか」の判定に使う。
 * 片方だけ見ると、最後の日をアーカイブして編集中が空になった人を初回扱いしてしまう。
 */
export function planHasAnyEntries(plan: Plan): boolean {
  return hasAnyEntries(plan.days) || hasAnyEntries(archivedDays(plan));
}

/**
 * 退避済みの日を新しい順で返す（plan.archive は末尾が新しい）。
 * 「末尾が新しい」という配列規約を知るのはここだけにして、表示・書き出し・カレンダーが各自 reverse しないようにする。
 */
export function archivedDaysNewestFirst(plan: Plan): Day[] {
  return [...archivedDays(plan)].reverse();
}

/**
 * アーカイブだけを取り出した **plan 形式**のスナップショット（書き出し用）。
 * plan と同じ形にするのが要点で、将来これを取り込むとき persistence の検証・移行
 * （isValidPlan / migrateToV3 / normalizePlan）をそのまま通せる。
 * 表（CSV）と違い食材・id・目標SVまで保つので、控えとして無損失。
 */
export function archiveSnapshot(plan: Plan): Plan {
  // archive は複製して返す（呼び出し側が並べ替え・間引きをしても plan 本体を壊さない）。
  return { version: plan.version, targetTier: plan.targetTier, days: [], archive: [...archivedDays(plan)] };
}

/**
 * 次に退避したら押し出されて消える日（無ければ undefined）。
 * archiveDay の `slice(-MAX_ARCHIVE)` が落とすのは**先頭＝最も先に退避した日**であって、
 * 日付が最も古い日ではない。UI が「何が消えるか」を正しく言えるよう、実体をここから返す
 * （閾値の判定と溢れる対象を archiveDay と同じ1箇所に置き、UI 側で `>= MAX_ARCHIVE` を再実装させない）。
 */
export function nextEvictedArchiveDay(plan: Plan): Day | undefined {
  const archive = archivedDays(plan);
  return archive.length >= MAX_ARCHIVE ? archive[0] : undefined;
}

/** アーカイブが上限に達しているか（これ以上の退避は必ず1件を押し出す）。閾値は nextEvictedArchiveDay に一本化。 */
export function isArchiveFull(plan: Plan): boolean {
  return nextEvictedArchiveDay(plan) !== undefined;
}

/** アクティブな日をアーカイブへ退避する（末尾に足し、MAX_ARCHIVE 超過は先に退避した方から溢れさせる）。 */
export function archiveDay(plan: Plan, dayId: string): Plan {
  const day = plan.days.find((d) => d.id === dayId);
  if (!day) return plan;
  const archive = [...archivedDays(plan), day].slice(-MAX_ARCHIVE);
  return { ...removeDay(plan, dayId), archive };
}

/**
 * アーカイブの日をアクティブへ戻す。addDay の不変条件（MAX_DAYS 上限・日付一意）を満たせない場合は
 * plan を変更しない（アーカイブに残す）。戻せたらアーカイブから取り除く。
 */
export function restoreDay(plan: Plan, dayId: string): Plan {
  const day = archivedDays(plan).find((d) => d.id === dayId);
  if (!day) return plan;
  const withAdded = addDay(plan, day);
  if (withAdded === plan) return plan; // 上限到達 or 日付衝突で拒否 → アーカイブに残す
  return { ...withAdded, archive: archivedDays(plan).filter((d) => d.id !== dayId) };
}

/** アーカイブの日を完全に削除する（履歴からも消す・不可逆）。 */
export function deleteArchivedDay(plan: Plan, dayId: string): Plan {
  return { ...plan, archive: archivedDays(plan).filter((day) => day.id !== dayId) };
}

/**
 * 日の日付を設定/変更/クリアする。空文字は日付をクリアして「日付なしの日」にする（末尾へ）。
 * plan を変更しない条件: 不正な date（空文字以外）／他の日と重複する日付。変更後は日付順へ並べ替える。
 */
export function setDayDate(plan: Plan, dayId: string, date: string): Plan {
  if (date !== '' && !isValidIsoDate(date)) return plan;
  if (date && hasDayWithDate(plan.days, date, dayId)) return plan;
  const updated = mapDay(plan, dayId, (day) => {
    const next: Day = { ...day };
    if (date) next.date = date;
    else delete next.date;
    return next;
  });
  return { ...updated, days: sortDays(updated.days) };
}

export function addEntry(plan: Plan, dayId: string, entry: Entry): Plan {
  return mapDay(plan, dayId, (day) => ({ ...day, entries: [...day.entries, entry] }));
}

export function removeEntry(plan: Plan, dayId: string, entryId: string): Plan {
  return mapDay(plan, dayId, (day) => ({
    ...day,
    entries: day.entries.filter((entry) => entry.id !== entryId),
  }));
}

/**
 * removeEntry で消した料理を、同じ日・同じ食事の元の位置へそのまま戻す。
 * mealIndex は同じ食事の料理だけを数えた位置（ほかの食事の増減に影響されない）。その位置に料理が無ければ末尾に足す。
 * 同じ id の料理が既にその日にあれば何もしない（二度押しや、同期の取り込みで先に戻っていたときに二重にしない）。
 */
export function restoreEntry(plan: Plan, dayId: string, entry: Entry, mealIndex: number): Plan {
  return mapDay(plan, dayId, (day) => {
    if (day.entries.some((e) => e.id === entry.id)) return day;
    const next = day.entries.filter((e) => e.meal === entry.meal)[mealIndex];
    const at = next ? day.entries.indexOf(next) : day.entries.length;
    return { ...day, entries: [...day.entries.slice(0, at), entry, ...day.entries.slice(at)] };
  });
}

// --- コピー（複製して追記・#19）。copyDayEntries=別の日へ複製（元は残す・日を増やさない）で、
//     restoreDay=アーカイブから戻す（元は消える・日が増える）とは別物。 ---

/**
 * エントリを新しい id で複製する。食材も要素ごとコピーしてコピー元と参照を共有しない
 * （将来 食材に行内編集が入っても、コピー元/先が互いに影響しないようにする）。
 * 生成経路を createEntry に一本化することで、任意フィールドのキー有無の扱いを揃える。
 * 既知フィールドだけを組み直すので、新しい版のクライアントが付けた**未知フィールドは複製されない**
 * （persistence.ts が保存データで許容している前方互換の追加フィールドは、コピー先には載らない）。
 */
function duplicateEntry(entry: Entry, id: string): Entry {
  return createEntry(id, {
    category: entry.category,
    sv: entry.sv,
    dishName: entry.dishName,
    meal: entry.meal,
    recipeUrl: entry.recipeUrl,
    ingredients: entry.ingredients?.map((ingredient) => ({ ...ingredient })),
  });
}

/**
 * ある日の献立を丸ごと別の日へ複製して**追記**する（カレンダーの「この日をコピー」）。
 * コピー元はアクティブ・アーカイブのどちらでもよい（過去の献立を今日へ持ってくるのが主用途）。
 * コピー先を既存のアクティブな日に限るのが要点で、日を増やさないため MAX_DAYS 上限にも
 * 日付一意にも触れない（＝上限到達や日付衝突で失敗する経路を作らない）。
 * ids は複製後の entry id（採番は副作用なので呼び出し側の責務）。
 * 引数が上の前提を満たさないときは plan を同一参照で返す（下のガード参照。部分コピーや id 重複は作らない）。
 */
export function copyDayEntries(
  plan: Plan,
  from: { id: string; source: DaySource },
  toDayId: string,
  ids: string[],
): Plan {
  if (from.source === 'active' && from.id === toDayId) return plan;
  if (new Set(ids).size !== ids.length) return plan;
  const pool = from.source === 'active' ? plan.days : archivedDays(plan);
  const source = pool.find((day) => day.id === from.id);
  if (!source || source.entries.length === 0 || source.entries.length !== ids.length) return plan;
  if (!plan.days.some((day) => day.id === toDayId)) return plan;
  const copies = source.entries.map((entry, index) => duplicateEntry(entry, ids[index]));
  return mapDay(plan, toDayId, (day) => ({ ...day, entries: [...day.entries, ...copies] }));
}

/** updateEntry で差し替え可能なフィールド（id・ingredients は対象外）。reducer/UI と型を共用する。 */
export type EntryPatch = Partial<Pick<Entry, 'category' | 'sv' | 'dishName' | 'meal' | 'recipeUrl'>>;

/** エントリの EntryPatch のフィールド（category/sv/dishName/meal/recipeUrl）を差し替える。id と ingredients は保持する。 */
export function updateEntry(plan: Plan, dayId: string, entryId: string, patch: EntryPatch): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({ ...entry, ...patch }));
}

export function addIngredient(
  plan: Plan,
  dayId: string,
  entryId: string,
  ingredient: Ingredient,
): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({
    ...entry,
    ingredients: [...(entry.ingredients ?? []), ingredient],
  }));
}

/** エントリの ingredients から index 番目を除去する（Ingredient は id を持たないため位置指定）。 */
export function removeIngredient(
  plan: Plan,
  dayId: string,
  entryId: string,
  index: number,
): Plan {
  return mapEntry(plan, dayId, entryId, (entry) => ({
    ...entry,
    ingredients: (entry.ingredients ?? []).filter((_, i) => i !== index),
  }));
}

const DAY_LABEL_SUFFIX = '日目';
const DAY_LABEL_PATTERN = new RegExp(`^(\\d+)${DAY_LABEL_SUFFIX}$`);

/**
 * 序数 N から "N日目" を生成する（"日目" 表記の唯一の出所）。共用先:
 * nextDayLabel の採番 / migrateToV3 の label 補完 / 編集中の位置表示（DayEditor の aria・
 * ShoppingList ピッカー・exporters の未日付日）。表記や語尾を変えるときはここだけ直せば全経路に効く。
 */
export function defaultDayLabel(n: number): string {
  return `${n}${DAY_LABEL_SUFFIX}`;
}

/**
 * 渡した配列の label を走査し、既存の "N日目" の最大 N + 1 で採番する。
 * 途中の日を削除→再追加でも番号が重複しないよう、日数ではなく既存ラベルの番号から決める。
 * アクティブ＋アーカイブ横断で一意にしたいときは nextDayLabelForPlan を使う。
 */
export function nextDayLabel(days: Day[]): string {
  let max = 0;
  for (const day of days) {
    const matched = DAY_LABEL_PATTERN.exec(day.label);
    if (matched) max = Math.max(max, Number(matched[1]));
  }
  return defaultDayLabel(max + 1);
}

/**
 * plan に日を追加するときの既定ラベル。アクティブ＋アーカイブ横断で採番し、アーカイブ済みの
 * 未日付日と label が衝突しないようにする（未日付アーカイブ日は date が無く label が唯一の識別子のため）。
 */
export function nextDayLabelForPlan(plan: Plan): string {
  return nextDayLabel([...plan.days, ...archivedDays(plan)]);
}

// --- 新しい日の既定値（label と date）。日を作る経路はここを通す
//     （例外: 特売からの1週間献立は、利用者が選んだ開始日から決める。weekly-menu.ts の weeklyMenuDays）。 ---

// 既定の日付。today から未来へ1日ずつ進み、アクティブにもアーカイブにも使われていない最初の日を返す。
// archive まで避けるのは、同じ日付の日がアクティブにあるとその履歴を**復元できなくなる**ため
// （ArchiveView の dateClash）。自動で入る値が黙って復元を塞ぐことがないようにする。
// 見つからない／表示・保存の範囲（date.ts の ISO_DATE_MIN..MAX）を出るときは undefined を返し、
// 「日付なしの日」に倒す（日付は捏造しない）。走査幅はアクティブ＋アーカイブが埋め得る最大日数。
function nextFreeDate(plan: Plan, today: string): string | undefined {
  if (!isValidIsoDate(today)) return undefined;
  const archived = archivedDays(plan);
  for (let offset = 0; offset <= MAX_DAYS + MAX_ARCHIVE; offset++) {
    const candidate = addDaysIso(today, offset);
    // ISO 日付は辞書順＝暦順なので、範囲判定は文字列比較で足りる。
    if (candidate < ISO_DATE_MIN || candidate > ISO_DATE_MAX) return undefined;
    if (!hasDayWithDate(plan.days, candidate) && !hasDayWithDate(archived, candidate)) return candidate;
  }
  return undefined;
}

/**
 * 新しい日に入れる既定値。label と date を対で返す唯一の出所で、日を1つずつ足す経路は全部これを使う
 * （PlanView の「＋日を追加」／ensureAtLeastOneDay の補充）。
 * today は現在時刻に依存するので呼び出し側が解決して渡す（この関数は純粋なまま）。
 * 方針の背景は docs/decisions/0004（日付を必須にしない理由）。
 */
export function newDayDefaults(plan: Plan, today: string): { label: string; date?: string } {
  return { label: nextDayLabelForPlan(plan), date: nextFreeDate(plan, today) };
}

/**
 * plan に日が1つも無ければ、まっさらな1日を補充して返す（1日以上あればそのまま）。
 * id は採番副作用、today は現在時刻なので引数で受ける（today 省略時は日付なしの日になる）。
 * 「常に1日以上」を保つ単一の出所: reducer の archiveDay 補充と、起動時の resolveInitialPlan が共用する。
 */
export function ensureAtLeastOneDay(plan: Plan, { id, today }: { id: string; today?: string }): Plan {
  if (plan.days.length > 0) return plan;
  const label = nextDayLabelForPlan(plan);
  const date = today ? nextFreeDate(plan, today) : undefined;
  const added = addDay(plan, createDay(id, { label, date }));
  // 日付付きが拒否されても「常に1日以上」は死守する（端末時計が異常でも日が消えないように）。
  return added === plan ? addDay(plan, createDay(id, { label })) : added;
}
