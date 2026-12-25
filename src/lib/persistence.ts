import {
  CATEGORIES,
  createEmptyPlan,
  DEFAULT_TIER,
  defaultDayLabel,
  ensureAtLeastOneDay,
  isValidIsoDate,
  MAX_DAYS,
  MEALS,
  normalizePlan,
  PLAN_VERSION,
  TIERS,
} from '../core';
import type { Plan } from '../core';
import { readLocal, removeLocal, writeLocal } from './storage';

// plan の localStorage 保存/復元（#3 で前倒し）。堅牢な version 移行・同期コードは #6 P4 が担当。
const STORAGE_KEY = 'komameshi:plan';
// 同期の取り込み(replacePlan)で上書きする直前の plan を1世代退避する（#6 の「元に戻す」用）。
const BACKUP_KEY = 'komameshi:plan-backup';
// 読めなかった保存データの控え（#56）。生の文字列のまま1つだけ持ち、利用者が消すまで残す。
const UNREADABLE_KEY = 'komameshi:plan-unreadable';

// 保存 plan の形を検証する型ガード。壊れた plan を復元すると描画中に throw し、
// ErrorBoundary → 再読込 → 同じ poison を復元 → 再 throw の復帰不能ループに陥るため、
// 「最初から復元しない（= fresh plan にフォールバック）」で断つ。
// #6 で days/entries/ingredients の形まで検証するようにした（同期の untrusted データにも使うため export）。
// version: 旧版は loadValidPlan / sync が migrateToV3 で v3 へ移行してから検証する。
// v3 より新しい未知版は読まずに fresh plan にフォールバックする（元の文字列は keepUnreadablePlan が控えに残す）。
export function isValidPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null) return false;
  const plan = value as Plan;
  return (
    plan.version === PLAN_VERSION &&
    TIERS.includes(plan.targetTier) &&
    Array.isArray(plan.days) &&
    plan.days.every(isValidDay) &&
    // archive は任意（#13・未定義は可）。あるなら Day の配列で各要素が妥当なこと。
    (plan.archive === undefined || (Array.isArray(plan.archive) && plan.archive.every(isValidDay)))
  );
}

function isValidDay(day: unknown): boolean {
  if (typeof day !== 'object' || day === null) return false;
  const d = day as { id?: unknown; date?: unknown; label?: unknown; entries?: unknown };
  return (
    typeof d.id === 'string' &&
    // label はベースなので必須（文字列。空文字も可）。
    typeof d.label === 'string' &&
    // date は任意（日付なしの日は持たない）。あるなら実在する YYYY-MM-DD であること。
    (d.date === undefined || (typeof d.date === 'string' && isValidIsoDate(d.date))) &&
    Array.isArray(d.entries) &&
    d.entries.every(isValidEntry)
  );
}

// 旧版の plan を現行 v3（label 必須・date 任意）へ移行する。形の妥当性は後段の isValidPlan が最終判定する。
// - v1（label ベース）: 元の label をそのまま活かして「日付なしの日」にする（日付は捏造しない＝元データに忠実）。
// - v2（date ベース・label 無し）: date は保ち、ベース label "N日目" を採番して補う。
// localStorage 経路と sync 経路の両方がこの1本を通す（前方/後方互換の要）。MAX_DAYS 超過は先頭で切る。
export function migrateToV3(parsed: unknown): unknown {
  if (typeof parsed !== 'object' || parsed === null) return parsed;
  const p = parsed as { version?: unknown; days?: unknown };
  if ((p.version !== 1 && p.version !== 2) || !Array.isArray(p.days)) return parsed;
  const days = p.days.slice(0, MAX_DAYS).map((day, index) => {
    const d = (typeof day === 'object' && day !== null ? day : {}) as {
      id?: unknown;
      date?: unknown;
      label?: unknown;
      entries?: unknown;
    };
    const label = typeof d.label === 'string' ? d.label : defaultDayLabel(index + 1);
    const base = { id: d.id, label, entries: d.entries };
    // v2 は date を保つ（v1 は date を持たない＝undated のまま）。
    return p.version === 2 ? { ...base, date: d.date } : base;
  });
  return { ...(parsed as object), version: PLAN_VERSION, days };
}

// 既知フィールドだけを検査する allowlist 方式。未知キーは意図的に許容する（追加専用フィールドを
// 版据え置きで前方互換にする前提＝旧クライアントが新フィールド付き plan を弾かない）。
// 未知キーを reject する strict 化に変えるなら、必ず PLAN_VERSION を上げること。
function isValidEntry(entry: unknown): boolean {
  if (typeof entry !== 'object' || entry === null) return false;
  const e = entry as {
    id?: unknown;
    category?: unknown;
    sv?: unknown;
    dishName?: unknown;
    meal?: unknown;
    ingredients?: unknown;
    recipeUrl?: unknown;
  };
  return (
    typeof e.id === 'string' &&
    typeof e.category === 'string' &&
    (CATEGORIES as readonly string[]).includes(e.category) &&
    typeof e.sv === 'number' &&
    Number.isFinite(e.sv) &&
    typeof e.dishName === 'string' &&
    // meal は任意（未指定は可）。あるなら朝/昼/夜のいずれか。
    (e.meal === undefined || (MEALS as readonly string[]).includes(e.meal as string)) &&
    // ingredients は任意（未定義は可）。あるなら配列で各要素が妥当なこと（NaN合 等の poison を弾く）。
    (e.ingredients === undefined ||
      (Array.isArray(e.ingredients) && e.ingredients.every(isValidIngredient))) &&
    // recipeUrl は任意（未定義は可）。あるなら文字列（表示側で http/https のみリンク化）。
    (e.recipeUrl === undefined || typeof e.recipeUrl === 'string')
  );
}

function isValidIngredient(ingredient: unknown): boolean {
  if (typeof ingredient !== 'object' || ingredient === null) return false;
  const i = ingredient as { name?: unknown; amount?: unknown; unit?: unknown };
  return (
    typeof i.name === 'string' &&
    typeof i.amount === 'number' &&
    Number.isFinite(i.amount) &&
    typeof i.unit === 'string'
  );
}

// archive（読み取り履歴）の壊れた日だけを検証前に落とす。1件の破損でアクティブ日まで巻き添えに
// null 化＝データ喪失にしないための defense-in-depth（アクティブ日の poison は従来どおり isValidPlan が全体を弾く）。
function dropInvalidArchive(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const v = value as { archive?: unknown };
  if (v.archive === undefined) return value;
  // archive フィールドごと壊れて非配列なら、キーごと落とす（本体を巻き添えに null 化しない）。
  if (!Array.isArray(v.archive)) {
    const { archive: _archive, ...rest } = value as Record<string, unknown>;
    return rest;
  }
  return { ...value, archive: v.archive.filter(isValidDay) };
}

// 指定キーから妥当な plan を読む（読めない/壊れ/版違いは null）。loadPlan と loadPlanBackup で共用。
function loadValidPlan(key: string): Plan | null {
  const raw = readLocal(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const migrated = dropInvalidArchive(migrateToV3(parsed)); // v1/v2→v3 移行後、壊れた archive 日を落とす
    // 検証後に正規化（日付順・一意・上限）まで通し、壊れた保存/移行結果をそのまま抱えないようにする。
    return isValidPlan(migrated) ? normalizePlan(migrated) : null;
  } catch {
    // JSON 破損は復元不能として無視。
    return null;
  }
}

/**
 * 保存済み plan を復元する。使えない/壊れている/版違いは、理由を区別せず null。
 * null を受けて別の plan を保存するなら、その前に必ず keepUnreadablePlan を通すこと（元データが失われる・#56）。
 */
export function loadPlan(): Plan | null {
  return loadValidPlan(STORAGE_KEY);
}

/** 読めなかった保存データ。どちらも生の文字列で、無ければ null。 */
export interface UnreadableData {
  /** 端末に残した控え。以前の起動で残したものも含む。 */
  copy: string | null;
  /** 控えにできず、元の保存場所に置いたままのもの。利用者が承諾するまで savePlan で上書きしてはいけない。 */
  original: string | null;
}

/**
 * 保存済み plan が読めなければ、上書きされる前に元の文字列を控えへ写す（#56）。
 * 控えがすでに別のデータで埋まっているときは押し出さず、書けなかったときと同じく original で返す。
 * 何度呼んでも結果は同じ（写し終えた控えと同じ文字列なら、写し済みとみなす）。
 */
export function keepUnreadablePlan(): UnreadableData {
  const raw = readSavedPlanText();
  const copy = readUnreadableCopy();
  if (!raw || raw === copy || loadPlan()) return { copy, original: null };
  // 元データを上書きしてよいかの判断なので、書き込みの戻り値だけで信じず読み直して確かめる。
  if (copy === null && writeLocal(UNREADABLE_KEY, raw) && readUnreadableCopy() === raw) {
    return { copy: raw, original: null };
  }
  return { copy, original: raw };
}

/** 読めなかった保存データの控え（生の文字列）を返す。 */
export function readUnreadableCopy(): string | null {
  return readLocal(UNREADABLE_KEY);
}

/** 読めなかった保存データの控えを消す（利用者の操作でだけ呼ぶ）。 */
export function clearUnreadableCopy(): void {
  removeLocal(UNREADABLE_KEY);
}

/**
 * 起動時の初期 plan を決める（純粋・テスト可能。loadPlan の結果 + 補充日の id/今日 を渡す）。
 * - 保存があり日が1つ以上 → それを復元（既存の日の日付には触らない）。
 * - 保存が無い/空 → まっさらな1日を持つ plan。空でも保存の targetTier・archive は捨てず引き継ぐ
 *   （空保存→リロードで履歴/目標SVが消える事故を防ぐ）。label・日付の既定値は core が決める。
 * today は現在時刻に依存するので呼び出し側が解決して渡す（この関数を純粋に保つため）。
 */
export function resolveInitialPlan(
  saved: Plan | null,
  { freshId, today }: { freshId: string; today?: string },
): Plan {
  const base = saved ?? createEmptyPlan(DEFAULT_TIER);
  return base.days.length > 0 ? base : ensureAtLeastOneDay(base, { id: freshId, today });
}

/**
 * plan を保存する。書けたら true、容量超過・localStorage 無効なら false。
 * 呼び出し側（App）は false を利用者に伝えること。一度容量に当たると以後の保存も失敗し続け、
 * 「画面上は入力できているのにリロードで全部消える」状態が無警告で続くため。
 */
export function savePlan(plan: Plan): boolean {
  return writeLocal(STORAGE_KEY, JSON.stringify(plan));
}

/**
 * 保存されている生の文字列を返す（検証も移行もしない）。
 * 壊れて `loadPlan` が null になる plan でも中身を取り出せるようにする、控え用の抜け道。
 */
export function readSavedPlanText(): string | null {
  return readLocal(STORAGE_KEY);
}

/** 保存データを消す。ErrorBoundary の「保存データを消して開き直す」導線が使う（poison からの脱出）。 */
export function clearPlan(): void {
  removeLocal(STORAGE_KEY);
}

/**
 * 同期取り込みの直前 plan を退避する（1世代・上書き）。
 * archive は載せない: 「元に戻す」は replacePlan で戻すが、reducer は取り込む plan の archive を捨てて
 * ローカルの archive を保持する（planReducer.ts）ので、退避しても原理的に使われない。
 * 保存するだけ localStorage の消費が最大2倍になり、MAX_ARCHIVE で容量を抑えている意味が半減する。
 * 戻り値は退避できたか（false なら「元に戻す」は提供できない）。
 * 失敗したら**古い世代を消す**のが要点: 残したままだと、次に画面を開き直したときに
 * 「1世代前の backup」で『元に戻す』が復活し、押すと2世代前へ巻き戻って取り込み内容が消える。
 */
export function savePlanBackup(plan: Plan): boolean {
  const { archive: _archive, ...withoutArchive } = plan;
  const saved = writeLocal(BACKUP_KEY, JSON.stringify(withoutArchive));
  if (!saved) clearPlanBackup();
  return saved;
}

/** 退避した plan を返す（無効/無しは null）。 */
export function loadPlanBackup(): Plan | null {
  return loadValidPlan(BACKUP_KEY);
}

/** 退避データを消す（「元に戻す」実行後など）。 */
export function clearPlanBackup(): void {
  removeLocal(BACKUP_KEY);
}
